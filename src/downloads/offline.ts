/**
 * Offline copies of VOD videos.
 * Paths are rebuilt from Paths.document on every call because the iOS app
 * container path can change between installs.
 * Downloads run while the app is open; they are not background transfers.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import { useSyncExternalStore } from 'react';

// The 360° player needs this locally to work with no network.
const AFRAME = 'https://aframe.io/releases/1.5.0/aframe.min.js';

export type DownloadState =
  | { status: 'none' }
  | { status: 'downloading'; progress: number }
  | { status: 'done'; uri: string; bytes: number }
  | { status: 'error' };

export function downloadsDir(): Directory {
  const dir = new Directory(Paths.document, 'downloads');
  dir.create({ idempotent: true, intermediates: true });
  return dir;
}

// The video host truncates large single-request downloads, so fetch in pieces.
const CHUNK = 8 * 1024 * 1024;

async function fetchRange(url: string, from: number, signal: AbortSignal) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        signal,
        headers: { Range: `bytes=${from}-${from + CHUNK - 1}` },
      });
      // e.g. "bytes 0-8388607/50385474"
      const total = Number(res.headers.get('content-range')?.split('/')[1]);
      if (res.status !== 206 || !total) throw new Error(`Range request failed: ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length !== Math.min(CHUNK, total - from)) throw new Error('Short response');
      return { bytes, total };
    } catch (e) {
      if (signal.aborted || attempt >= 4) throw e;
      await new Promise(r => setTimeout(r, attempt * 1000));
    }
  }
}

const videoFile = (id: string) => new File(downloadsDir(), `${encodeURIComponent(id)}.mp4`);

const states = new Map<string, DownloadState>();
const aborts = new Map<string, AbortController>();
const listeners = new Set<() => void>();

function set(id: string, s: DownloadState) {
  states.set(id, s);
  listeners.forEach(l => l());
}

function read(id: string): DownloadState {
  let s = states.get(id);
  if (!s) {
    const f = videoFile(id);
    s = f.exists ? { status: 'done', uri: f.uri, bytes: f.size ?? 0 } : { status: 'none' };
    states.set(id, s);
  }
  return s;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useDownloadState(id: string): DownloadState {
  return useSyncExternalStore(subscribe, () => read(id));
}

/** Local file URI if downloaded. Stays stable while a download is in progress. */
export function useLocalUri(id: string): string | undefined {
  return useSyncExternalStore(subscribe, () => {
    const s = read(id);
    return s.status === 'done' ? s.uri : undefined;
  });
}

export async function startDownload(id: string, url: string) {
  if (read(id).status === 'downloading') return;
  const abort = new AbortController();
  aborts.set(id, abort);
  set(id, { status: 'downloading', progress: 0 });
  // Download under a temporary name so a partial file never counts as complete.
  const part = new File(downloadsDir(), `${encodeURIComponent(id)}.part`);
  try {
    const lib = new File(downloadsDir(), 'aframe.min.js');
    if (!lib.exists) await File.downloadFileAsync(AFRAME, lib, { idempotent: true });
    // A .part left by a failed attempt is resumed from where it stopped.
    if (!part.exists) part.create();
    let done = part.size ?? 0;
    let total = Infinity;
    while (done < total) {
      const chunk = await fetchRange(url, done, abort.signal);
      await part.write(chunk.bytes, { append: true });
      done += chunk.bytes.length;
      total = chunk.total;
      set(id, { status: 'downloading', progress: Math.floor((done / total) * 100) });
    }
    const final = videoFile(id);
    await part.move(final);
    set(id, { status: 'done', uri: videoFile(id).uri, bytes: videoFile(id).size ?? 0 });
  } catch {
    // Keep the partial file after a failure so retry resumes; drop it on cancel.
    if (abort.signal.aborted && part.exists) part.delete();
    set(id, { status: abort.signal.aborted ? 'none' : 'error' });
  } finally {
    aborts.delete(id);
  }
}

export function cancelDownload(id: string) {
  aborts.get(id)?.abort();
}

export function removeDownload(id: string) {
  const f = videoFile(id);
  if (f.exists) f.delete();
  set(id, { status: 'none' });
}
