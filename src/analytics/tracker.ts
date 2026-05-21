/**
 * Analytics tracker — mirrors Unity AnalyticsTracker behaviour:
 *  - batch every FLUSH_INTERVAL_SEC or BATCH_SIZE events, whichever first
 *  - retry with exponential backoff
 *  - offline queue persisted to AsyncStorage
 *  - session lifecycle (begin / end with revenue summary)
 *
 * Drop in once at app root; call `track(event)` from anywhere.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/api/client';
import { getSessionSync } from '@/state/session';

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
  type: EventType;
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
    // Drain anything left over from a crashed previous session
    await this.loadOffline();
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

  track(partial: Omit<MonetizationEvent, 'tsMs' | 'sessionId'>): void {
    const evt: MonetizationEvent = {
      ...partial,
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
    const tier = getSessionSync().tier;
    const enriched = batch.map(e => ({ ...e, meta: { ...(e.meta ?? {}), tier } }));
    let attempt = 0;
    while (attempt <= MAX_RETRIES) {
      try {
        await api.postEvents(enriched);
        // Try to drain any persisted offline events next
        await this.flushOffline();
        this.flushing = false;
        return;
      } catch {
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
      await api.postEvents(stale);
      await AsyncStorage.removeItem(KEY_OFFLINE);
    } catch {
      // leave it for next flush
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

const tracker = new Tracker();

export function track(partial: Omit<MonetizationEvent, 'tsMs' | 'sessionId'>): void {
  tracker.track(partial);
}
export function beginSession(): Promise<void> {
  return tracker.begin();
}
export function endSession(): Promise<void> {
  return tracker.end();
}
