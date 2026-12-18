/** Where tapping a card goes. Decided by `contentType`: rooms and contests have no video to play. */
import { router, type Href } from 'expo-router';
import type { ContentItem } from '@/types/content';

const SCREENS: Record<string, string> = {
  'social.watch_room': '/rooms',
  'social.audio_room': '/rooms',
  'fantasy.contest': '/fantasy',
  'predict.question': '/games',
};

export function openItem(item: ContentItem): void {
  const type = item.contentType ?? '';
  const path =
    SCREENS[type] ??
    (type === 'ProductGrid'
      ? `/shop/${encodeURIComponent(item.contentId ?? '')}`
      : `/detail/${encodeURIComponent(item.moduleId ?? '')}/${encodeURIComponent(item.contentId ?? '')}`);
  router.push(path as Href);
}
