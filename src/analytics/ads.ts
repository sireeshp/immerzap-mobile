/** Views and taps of the advert card: what an advertiser is billed for. Sent only with consent. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ComponentRef, type RefObject } from 'react';
import { AppState, Dimensions, type View } from 'react-native';
import type { ContentItem } from '@/types/content';
import { track } from './tracker';

const CHECK_MS = 500;
/** Seen for this long, at least half of it, before it counts. */
const SEEN_MS = 1000;
const TAB_BAR = 80;

export function halfVisible(x: number, y: number, width: number, height: number, screen: { width: number; height: number }): boolean {
  const across = Math.min(x + width, screen.width) - Math.max(x, 0);
  const down = Math.min(y + height, screen.height - TAB_BAR) - Math.max(y, 0);
  return width > 0 && height > 0 && across > 0 && down > 0 && across * down >= (width * height) / 2;
}

/** The names the server counts by, with the fields it reads. */
export function trackAd(item: ContentItem, name: 'impression' | 'companion_click', placement = 'shelf'): void {
  if (!item.ad?.trackingId) return;
  track({
    type: name === 'impression' ? 'ad_impression' : 'ad_click',
    name,
    contentId: item.contentId,
    trackingId: item.ad.trackingId,
    meta: { tracking_id: item.ad.trackingId, placement: placement, brand: item.ad.advertiserName },
  });
}

/** One impression each time the card is put on a screen and actually looked at. */
export function useAdView(ref: RefObject<ComponentRef<typeof View> | null>, item: ContentItem, placement = 'shelf'): void {
  const counted = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!item.ad) return;
    let since = 0;
    const timer = setInterval(() => {
      if (counted.current || AppState.currentState === 'background') return;
      ref.current?.measureInWindow?.((x, y, width, height) => {
        if (counted.current || !halfVisible(x, y, width, height, Dimensions.get('window'))) { since = 0; return; }
        since ||= Date.now();
        if (Date.now() - since >= SEEN_MS) {
          counted.current = true;
          trackAd(item, 'impression', placement);
        }
      });
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [item.contentId]));
}
