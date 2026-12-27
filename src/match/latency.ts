/**
 * Where the time goes on a live ball: the server stamps each stream frame (`serverSentAt`), we note when it arrived and when the
 * screen showed it, and report both so the server can split the delay into its legs. Nothing here may slow or break the screen.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '@/api/http';

const BALL = new Set(['ball.completed', 'score.updated', 'wicket', 'wicket.fallen', 'over.completed']);
const STALE_MS = 5000;
/** On in development; set `extra.debugLatency` to read the lines in a release build. */
const debug = () => __DEV__ || !!(Constants.expoConfig?.extra as { debugLatency?: boolean } | undefined)?.debugLatency;

interface Sample { matchId: string; eventId: string; serverSentAt: number; receivedAt: number; renderedAt: number; clockOffsetMs: number; platform: string; transport: string; appVersion: string }
interface Waiting { eventId: string; serverSentAt: number; receivedAt: number; clockOffsetMs: number; stale?: ReturnType<typeof setTimeout> }

const queue: Sample[] = [];
let flusher: ReturnType<typeof setInterval> | undefined;
let users = 0;

function flush() {
  while (queue.length) {
    const samples = queue.splice(0, 50);
    api('/sports/latency/report', { body: { samples } }).catch(() => { /* a lost report is only a missing sample */ });
  }
}

/** The shortest of a few round trips tells how far this clock is from the server's. */
export async function clockOffset(): Promise<number> {
  let best: { rtt: number; offset: number } | undefined;
  for (let i = 0; i < 4; i++) {
    try {
      const t0 = Date.now();
      const r = await api<{ serverTime?: number | string }>('/sports/time');
      const t1 = Date.now();
      const st = typeof r.serverTime === 'string' ? Date.parse(r.serverTime) / 1000 : Number(r.serverTime);
      if (!st) continue;
      const rtt = t1 - t0;
      if (!best || rtt < best.rtt) best = { rtt, offset: st * 1000 - (t0 + t1) / 2 };
    } catch { /* try again */ }
  }
  return best?.offset ?? 0;
}

/** One named step between a frame arriving and the screen showing it, under the same tag. */
export function step(eventId: string, what: string, ms: number) {
  if (debug()) console.log('[latency]', eventId, `step: ${what}`, { ms: Math.round(ms) });
}

/** Notes frames for one open match screen. `received` takes a frame; `rendered` says the screen now shows what arrived. */
export function latencyProbe(matchId: string, transport = 'sse') {
  users++;
  flusher ??= setInterval(flush, 10_000);
  let offset = 0;
  clockOffset().then(o => { offset = o; });
  let waiting: Waiting[] = [];
  const platform = Platform.OS;
  const appVersion = Constants.expoConfig?.version ?? '0.1.0';
  const sent = (w: { serverSentAt: number; clockOffsetMs: number }) => w.serverSentAt * 1000 - w.clockOffsetMs;

  return {
    received(type: string, data: string) {
      let f: { eventId?: string; eventType?: string; serverSentAt?: number };
      try { f = JSON.parse(data); } catch { return; }
      if (!BALL.has(type) && !BALL.has(f.eventType ?? '')) return;
      if (!f.eventId || typeof f.serverSentAt !== 'number') return;
      const w: Waiting = { eventId: f.eventId, serverSentAt: f.serverSentAt, receivedAt: Date.now(), clockOffsetMs: offset };
      w.stale = setTimeout(() => {
        if (debug()) console.log('[latency]', w.eventId, 'stale render: frame is still not on screen', { waitedMs: Date.now() - w.receivedAt });
      }, STALE_MS);
      waiting.push(w);
    },
    /** Call after the screen's data changed. */
    rendered() {
      if (!waiting.length) return;
      const done = waiting;
      waiting = [];
      const stamp = () => {
        const renderedAt = Date.now();
        for (const w of done) {
          clearTimeout(w.stale);
          const s = sent(w);
          if (debug()) console.log('[latency]', w.eventId, { sentToReceivedMs: Math.round(w.receivedAt - s), renderMs: renderedAt - w.receivedAt, totalFromSentMs: Math.round(renderedAt - s) });
          queue.push({ matchId, eventId: w.eventId, serverSentAt: w.serverSentAt, receivedAt: w.receivedAt, renderedAt, clockOffsetMs: Math.round(w.clockOffsetMs), platform, transport, appVersion });
        }
        if (queue.length >= 50) flush();
      };
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: () => void) => setTimeout(f, 0))(stamp);
    },
    stop() {
      waiting.forEach(w => clearTimeout(w.stale));
      if (--users <= 0) { clearInterval(flusher); flusher = undefined; users = 0; flush(); }
    },
  };
}
