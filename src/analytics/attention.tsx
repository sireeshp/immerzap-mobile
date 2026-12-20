/**
 * How long a video, panel or advert was on screen, for the server's attention totals.
 * A phone has no eye tracking: "looked at" means at least half of it was showing.
 * Sent only with analytics consent, and not at all once the server says it is off.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ComponentRef, type ReactNode } from 'react';
import { AppState, Dimensions, View } from 'react-native';
import { api } from '@/api/http';
import { getAnalyticsChoice } from '@/state/consent';
import { getSession } from '@/state/session';
import { halfVisible } from './ads';

export interface Sample { surface: 'content' | 'panel' | 'ad'; id: string; contentId?: string; title?: string; dwellMs: number; onScreenMs: number }

const CHECK_MS = 500;
const MAX_MS = 600_000;
let off = false;

const allowed = () => !off && getAnalyticsChoice() === true && !!getSession().user;

export function sendAttention(samples: Sample[]): void {
  if (!samples.length || !allowed()) return;
  api<{ mode?: string }>('/attention/samples', { body: { samples } })
    .then(r => { if (r?.mode === 'off') off = true; })
    .catch(() => undefined);
}

/** Watches what it wraps while its screen is open. Without an `id` nothing is counted. */
export function Watched({ surface, id, contentId = '', title = '', children }: {
  surface: Sample['surface']; id?: string; contentId?: string; title?: string; children: ReactNode;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useFocusEffect(useCallback(() => {
    if (!id) return;
    let onScreenMs = 0;
    let dwellMs = 0;
    const flush = () => {
      if (onScreenMs >= 1000) {
        sendAttention([{ surface, id: id.slice(0, 120), contentId, title: title.slice(0, 120), dwellMs, onScreenMs }]);
      }
      onScreenMs = dwellMs = 0;
    };
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active' || !allowed()) return;
      ref.current?.measureInWindow?.((x: number, y: number, width: number, height: number) => {
        const screen = Dimensions.get('window');
        if (x >= screen.width || y >= screen.height || x + width <= 0 || y + height <= 0 || !width || !height) return;
        onScreenMs += CHECK_MS;
        if (halfVisible(x, y, width, height, screen)) dwellMs += CHECK_MS;
        if (onScreenMs >= MAX_MS) flush();
      });
    }, CHECK_MS);
    // Leaving the app ends the sample: it may not come back.
    const away = AppState.addEventListener('change', s => { if (s !== 'active') flush(); });
    return () => {
      clearInterval(timer);
      away.remove();
      flush();
    };
  }, [surface, id, contentId]));
  return <View ref={ref} collapsable={false}>{children}</View>;
}
