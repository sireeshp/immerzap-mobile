/**
 * Server-sent events with our auth headers (a browser's EventSource cannot send them, and React Native has none).
 * Reconnects by itself with the server's `retry:` wait, resumes with Last-Event-ID, and gives up only when the server refuses us.
 */
import { fetch as streamFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { apiBase } from './config';
import { clientHeaders } from './http';

export interface SseEvent { id?: string; event: string; data: string }
export type SseState = 'connecting' | 'live' | 'retrying' | 'stopped';
export interface SseOptions {
  onEvent: (e: SseEvent) => void;
  onState?: (s: SseState) => void;
  /** Where to resume from, when the caller already has it. */
  lastEventId?: string;
  /** Quiet for this long (the server sends a heartbeat well inside it) means the line is dead. */
  silenceMs?: number;
}

/** One frame of text → an event; comments and empty frames are nothing. */
export function parseFrame(frame: string): { event?: SseEvent; retry?: number } {
  let event = 'message';
  let id: string | undefined;
  let retry: number | undefined;
  const data: string[] = [];
  for (const raw of frame.split(/\r?\n/)) {
    if (!raw || raw.startsWith(':')) continue;
    const i = raw.indexOf(':');
    const field = i < 0 ? raw : raw.slice(0, i);
    const value = i < 0 ? '' : raw.slice(i + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    else if (field === 'id') id = value;
    else if (field === 'retry' && /^\d+$/.test(value)) retry = Number(value);
  }
  return { event: data.length ? { id, event, data: data.join('\n') } : undefined, retry };
}

/** Starts the stream; the returned function stops it. */
export function openStream(path: string, opts: SseOptions): () => void {
  const ctl = { stopped: false, abort: undefined as AbortController | undefined, timer: undefined as ReturnType<typeof setTimeout> | undefined };
  let lastId = opts.lastEventId;
  let wait = 3000;
  let misses = 0;
  const state = (s: SseState) => opts.onState?.(s);

  const run = async () => {
    if (ctl.stopped) return;
    const abort = new AbortController();
    ctl.abort = abort;
    state(misses ? 'retrying' : 'connecting');
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(() => abort.abort(), opts.silenceMs ?? 45_000); };
    try {
      const url = path.startsWith('http') ? path : `${apiBase()}${path}`;
      const doFetch = Platform.OS === 'web' ? (fetch as unknown as typeof streamFetch) : streamFetch;
      arm();
      const res = await doFetch(url, { signal: abort.signal, headers: { ...clientHeaders(), Accept: 'text/event-stream', ...(lastId ? { 'Last-Event-ID': lastId } : {}) } });
      // Refused (signed out, blocked, no such stream): asking again changes nothing.
      if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 451) { state('stopped'); ctl.stopped = true; return; }
      if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
      misses = 0;
      state('live');
      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        arm();
        buffer += decoder.decode(value, { stream: true });
        let cut: number;
        while ((cut = buffer.search(/\r?\n\r?\n/)) >= 0) {
          const frame = buffer.slice(0, cut);
          buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, '');
          const { event, retry } = parseFrame(frame);
          if (retry) wait = retry;
          if (event) { if (event.id) lastId = event.id; opts.onEvent(event); }
        }
      }
    } catch {
      // fall through to the retry
    } finally {
      clearTimeout(watchdog);
    }
    if (ctl.stopped) return;
    misses++;
    state('retrying');
    ctl.timer = setTimeout(run, Math.min(30_000, wait * Math.min(8, 2 ** (misses - 1))));
  };
  void run();
  return () => { ctl.stopped = true; clearTimeout(ctl.timer); ctl.abort?.abort(); state('stopped'); };
}
