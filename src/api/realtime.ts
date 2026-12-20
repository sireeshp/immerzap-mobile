/** The server's one live socket (`/realtime/ws`), shared by everything that wants updates. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getSession, useSession } from '@/state/session';
import { apiBase } from './config';

export interface Frame { channel: string; type?: string; payload?: any }
type Handler = (frame: Frame) => void;

const channels = new Map<string, Set<Handler>>();
const watchers = new Set<() => void>();
let socket: WebSocket | null = null;
let open = false;
let tries = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let ping: ReturnType<typeof setInterval> | undefined;

function setOpen(next: boolean) {
  open = next;
  watchers.forEach(w => w());
}

const send = (frame: object) => {
  if (socket && open) socket.send(JSON.stringify(frame));
};

let activity: object | null = null;

/** What this person is doing, shown to friends while the socket is up. */
export function sendPresence(next: object | null) {
  activity = next;
  send({ op: 'presence', activity });
}

function connect() {
  clearTimeout(retry);
  const { token, deviceId } = getSession();
  if (socket || !token || !channels.size) return;
  const ws = new WebSocket(`${apiBase().replace(/^http/, 'ws')}/realtime/ws`);
  socket = ws;
  ws.onopen = () => {
    ws.send(JSON.stringify({ op: 'auth', token, device_id: deviceId }));
    setOpen(true);
    channels.forEach((_, channel) => send({ op: 'subscribe', channel }));
    if (activity) send({ op: 'presence', activity });
    ping = setInterval(() => send({ op: 'ping' }), 25_000);
  };
  ws.onmessage = event => {
    tries = 0;
    let frame: Frame;
    try {
      frame = JSON.parse(String(event.data));
    } catch {
      return;
    }
    channels.get(frame.channel)?.forEach(h => h(frame));
  };
  ws.onclose = event => {
    if (socket !== ws) return;
    socket = null;
    clearInterval(ping);
    setOpen(false);
    // 4401: the token was refused, and asking again will not change that.
    if (channels.size && event.code !== 4401) retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** tries++));
  };
}

function subscribe(channel: string, handler: Handler) {
  const set = channels.get(channel) ?? new Set<Handler>();
  const first = !set.size;
  set.add(handler);
  channels.set(channel, set);
  if (first) send({ op: 'subscribe', channel });
  connect();
  return () => {
    set.delete(handler);
    if (set.size) return;
    channels.delete(channel);
    send({ op: 'unsubscribe', channel });
    if (!channels.size) {
      clearTimeout(retry);
      const ws = socket;
      socket = null;
      clearInterval(ping);
      ws?.close();
      setOpen(false);
    }
  };
}

const watch = (w: () => void) => {
  watchers.add(w);
  return () => { watchers.delete(w); };
};

/** Calls `onFrame` for each message on the channel. True while the socket is up, so callers can poll less. */
export function useChannel(channel: string | undefined, onFrame: Handler): boolean {
  const { token } = useSession();
  const latest = useRef(onFrame);
  latest.current = onFrame;
  const [listening, setListening] = useState(false);
  const up = useSyncExternalStore(watch, () => open, () => open);
  useEffect(() => {
    if (!channel || !token) return;
    setListening(true);
    const stop = subscribe(channel, frame => latest.current(frame));
    return () => {
      setListening(false);
      stop();
    };
  }, [channel, token]);
  return listening && up;
}
