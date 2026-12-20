/** Saves how far someone got, for "continue watching": to their account, or to this phone for a guest. */
import { useEffect, useRef } from 'react';
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { getSession } from '@/state/session';
import type { ContentItem } from '@/types/content';
import { saveGuestWatched } from '@/watch/local';

const EVERY_SEC = 10;

export function useProgressSaver(item: ContentItem, enabled: boolean) {
  const latest = useRef({ at: 0, duration: 0 });
  const sent = useRef(0);

  function send() {
    const { at, duration } = latest.current;
    const { contentId, moduleId, info } = item;
    if (!enabled || !contentId || at < 1) return;
    sent.current = at;
    const saved = getSession().token
      ? api('/me/playback-progress', {
          body: { content_id: contentId, progress_sec: Math.floor(at), duration_sec: Math.floor(duration) },
        })
      : moduleId
        ? saveGuestWatched({
            contentId, moduleId, title: info?.title, image: info?.thumbnailUrl || info?.posterUrl,
            at: Math.floor(at), duration: Math.floor(duration), updatedAt: new Date().toISOString(),
          })
        : null;
    saved
      ?.then(() => queryClient.invalidateQueries({ queryKey: ['continue-watching'] }))
      .catch(() => undefined); // the next save covers a lost one
  }

  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => () => sendRef.current(), []); // last position, on leaving

  return (at: number, duration: number) => {
    latest.current = { at, duration };
    if (Math.abs(at - sent.current) >= EVERY_SEC) send();
  };
}
