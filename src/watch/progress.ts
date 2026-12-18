/** Saves how far a signed-in person got, for "continue watching". */
import { useEffect, useRef } from 'react';
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { getSession } from '@/state/session';

const EVERY_SEC = 10;

export function useProgressSaver(contentId: string | undefined, enabled: boolean) {
  const latest = useRef({ at: 0, duration: 0 });
  const sent = useRef(0);

  function send() {
    const { at, duration } = latest.current;
    if (!enabled || !contentId || !getSession().token || at < 1) return;
    sent.current = at;
    api('/me/playback-progress', {
      body: { content_id: contentId, progress_sec: Math.floor(at), duration_sec: Math.floor(duration) },
    })
      .then(() => queryClient.invalidateQueries({ queryKey: ['continue-watching'] }))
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
