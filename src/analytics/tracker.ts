/**
 * Analytics tracker — mirrors Unity AnalyticsTracker behaviour, posting the
 * server's wire shape to /events/batch:
 *  - batch every FLUSH_INTERVAL_SEC or BATCH_SIZE events, whichever first
 *  - retry with exponential backoff
 *  - offline queue persisted to AsyncStorage
 *  - session lifecycle (begin / end with revenue summary)
 *
 * Drop in once at app root; call `track(event)` from anywhere.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { api, ApiError, type AnalyticsEvent } from '@/api/client';
import { getAnalyticsChoice, onAnalyticsRefused } from '@/state/consent';
import { getSession } from '@/state/session';

const KEY_OFFLINE = 'immerzap_event_queue_v1';
const FLUSH_INTERVAL_SEC = 10;
const BATCH_SIZE = 20;
const MAX_RETRIES = 3;

export type EventType =
  | 'session_start' | 'session_end'
  | 'screen_view'
  | 'content_impression' | 'content_click'
  | 'video_start' | 'video_quartile' | 'video_complete' | 'video_abandon'
  | 'ad_impression' | 'ad_click' | 'ad_skip' | 'ad_complete' | 'ad_abandon'
  | 'companion_view' | 'companion_click'
  | 'purchase_intent' | 'purchase_complete'
  | 'odds_click' | 'odds_impression'
  | 'upsell_impression' | 'upsell_click' | 'upsell_dismiss'
  | 'panel_open' | 'panel_close'
  | 'share' | 'favorite' | 'unfavorite'
  | 'immersive_enter' | 'immersive_exit'
  | 'ar_enter' | 'ar_exit';

export interface MonetizationEvent {
  /** Stays the same across resends, so the server counts an event once. */
  id: string;
  type: EventType;
  /** The server's own name for it, where that differs from the type. */
  name?: string;
  tsMs: number;
  sessionId: string;
  contentId?: string;
  moduleId?: string;
  panelId?: string;
  trackingId?: string;
  revenueUsd?: number;
  /** Free-form metadata; keys flattened server-side. */
  meta?: Record<string, any>;
}

type NewEvent = Omit<MonetizationEvent, 'id' | 'tsMs' | 'sessionId'>;

class Tracker {
  private sessionId = '';
  private sessionStartedAt = 0;
  private pending: MonetizationEvent[] = [];
  private flushing = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private revenueUsd = 0;

  async begin(): Promise<void> {
    this.sessionId = `s_${Date.now()}_${Math.floor(Math.random() * 1e6).toString(36)}`;
    this.sessionStartedAt = Date.now();
    this.revenueUsd = 0;
    // Drain anything left over from a crashed previous session, unless consent is not given
    if (getAnalyticsChoice() === true) await this.loadOffline();
    else await this.discard();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.flush(), FLUSH_INTERVAL_SEC * 1000);
    this.track({ type: 'session_start' });
  }

  async end(): Promise<void> {
    const watchedSec = Math.round((Date.now() - this.sessionStartedAt) / 1000);
    this.track({
      type: 'session_end',
      meta: { watchedSec, revenueUsd: this.revenueUsd },
    });
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.flush(true);
  }

  /** The person said no: nothing already collected is sent either. */
  async discard(): Promise<void> {
    this.pending = [];
    await AsyncStorage.removeItem(KEY_OFFLINE).catch(() => undefined);
  }

  track(partial: NewEvent): void {
    // Every event here is behavioural or advertising, so none is kept without a yes.
    if (getAnalyticsChoice() !== true) return;
    const evt: MonetizationEvent = {
      ...partial,
      id: Crypto.randomUUID(),
      tsMs: Date.now(),
      sessionId: this.sessionId || 'no_session',
    };
    if (evt.revenueUsd) this.revenueUsd += evt.revenueUsd;
    this.pending.push(evt);
    if (this.pending.length >= BATCH_SIZE) {
      // Fire and forget
      this.flush().catch(() => undefined);
    }
  }

  async flush(force = false): Promise<void> {
    if (this.flushing) return;
    if (!force && this.pending.length === 0) return;
    this.flushing = true;
    const batch = this.pending.splice(0, BATCH_SIZE);
    const tier = getSession().user?.tier ?? 'free';
    const enriched = batch.map(e => ({ ...e, meta: { ...(e.meta ?? {}), tier } }));
    let attempt = 0;
    while (attempt <= MAX_RETRIES) {
      try {
        await send(enriched);
        // Try to drain any persisted offline events next
        await this.flushOffline();
        this.flushing = false;
        return;
      } catch (e) {
        // The server will never accept a malformed batch: drop it.
        if (refused(e)) {
          this.flushing = false;
          return;
        }
        attempt += 1;
        if (attempt > MAX_RETRIES) break;
        await sleep(1000 * Math.pow(2, attempt - 1));
      }
    }
    // Failed — push back to offline queue
    await this.persistOffline(enriched);
    this.flushing = false;
  }

  private async loadOffline(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(KEY_OFFLINE);
      if (raw) {
        const stale = JSON.parse(raw) as MonetizationEvent[];
        if (Array.isArray(stale) && stale.length > 0) {
          this.pending.unshift(...stale);
          await AsyncStorage.removeItem(KEY_OFFLINE);
        }
      }
    } catch {
      // ignore
    }
  }

  private async persistOffline(batch: MonetizationEvent[]): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(KEY_OFFLINE);
      const existing = raw ? (JSON.parse(raw) as MonetizationEvent[]) : [];
      // Cap to avoid unbounded growth (keep newest 500)
      const merged = existing.concat(batch).slice(-500);
      await AsyncStorage.setItem(KEY_OFFLINE, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }

  private async flushOffline(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(KEY_OFFLINE);
      if (!raw) return;
      const stale = JSON.parse(raw) as MonetizationEvent[];
      if (!Array.isArray(stale) || stale.length === 0) return;
      try {
        // The server takes at most 100 events a call.
        for (let i = 0; i < stale.length; i += 100) await send(stale.slice(i, i + 100));
      } catch (e) {
        if (!refused(e)) throw e;
      }
      await AsyncStorage.removeItem(KEY_OFFLINE);
    } catch {
      // leave it for next flush
    }
  }
}

function toWire(e: MonetizationEvent): AnalyticsEvent {
  const { deviceId } = getSession();
  return {
    // Events queued by an older build have no id.
    event_id: e.id ?? `${e.sessionId}_${e.tsMs}_${e.type}`,
    // The server names events "video.start", "session.start" and so on.
    event_name: e.name ?? e.type.replace('_', '.'),
    session_id: e.sessionId,
    occurred_at: e.tsMs,
    device_id: deviceId,
    platform: Platform.OS,
    surface: 'mobile',
    content_context: e.contentId,
    category: /^(ad|companion|upsell|odds)_/.test(e.type) ? 'brand' : 'behavioural',
    props: {
      ...e.meta,
      moduleId: e.moduleId,
      panelId: e.panelId,
      trackingId: e.trackingId,
      revenueUsd: e.revenueUsd,
    },
  };
}

const send = (events: MonetizationEvent[]) => api.postEvents(events.map(toWire));

const refused = (e: unknown) => e instanceof ApiError && (e.status === 400 || e.status === 413 || e.status === 422);

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

const tracker = new Tracker();
onAnalyticsRefused(() => { tracker.discard(); });

export function track(partial: NewEvent): void {
  tracker.track(partial);
}
export function beginSession(): Promise<void> {
  return tracker.begin();
}
export function endSession(): Promise<void> {
  return tracker.end();
}
