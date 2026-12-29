/** Where tapping a card goes. Decided by `contentType`: rooms and contests have no video to play. */
import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { trackAd } from '@/analytics/ads';
import { appRoute } from '@/api/navigation';
import { pathFor } from '@/shows/api';
import type { ContentItem } from '@/types/content';

const SCREENS: Record<string, string> = {
  'social.watch_room': '/rooms',
  'social.audio_room': '/rooms',
  'fantasy.contest': '/fantasy',
  'predict.question': '/games',
};

export function openItem(item: ContentItem, { play }: { play?: boolean } = {}): void {
  if (item.ad) {
    trackAd(item, 'companion_click');
    if (item.ad.ctaUrl) WebBrowser.openBrowserAsync(item.ad.ctaUrl).catch(() => undefined);
    return;
  }
  const type = item.contentType ?? '';
  // The card says where it opens in `action.route`: a room game (`/play?game=ID`), Hit or Miss, Last Fan Standing, or the AI game maker.
  if (type === 'game.play' && !item.gameId && item.action?.route) {
    const route = item.action.route;
    const room = route.match(/[?&]game=([^&]+)/)?.[1];
    if (room) { router.push(`/shows/${room}` as Href); return; }
    router.push(appRoute(route) as Href);
    return;
  }
  if (type === 'game.play' && item.gameId) {
    const at = item.playAt ?? '/game-shows/rooms';
    // A room game has its own page, with how to play and the button that opens a room.
    const to = at === '/game-shows/rooms' ? `/shows/${encodeURIComponent(item.gameId)}` : pathFor(item.gameId, at);
    router.push(to as Href);
    return;
  }
  // A fan room is a text chat (with an AI host): its own screen, never the video page.
  if (type === 'room.fan') {
    const id = item.action?.route?.match(/\/fanrooms?\/([^/?]+)/)?.[1] ?? item.contentId;
    if (id) { router.push(`/fanroom/${encodeURIComponent(id)}` as Href); return; }
  }
  // A match to bet on or predict opens its match centre.
  if (type === 'betting.event' && item.info?.betting?.matchId) {
    router.push(`/match/${encodeURIComponent(item.info.betting.matchId)}` as Href);
    return;
  }
  const query = [item.progressSec ? `resume=${Math.floor(item.progressSec)}` : '', play ? 'play=1' : ''].filter(Boolean).join('&');
  const path =
    SCREENS[type] ??
    (type === 'ProductGrid'
      ? `/shop/${encodeURIComponent(item.contentId ?? '')}`
      : `/detail/${encodeURIComponent(item.moduleId ?? '')}/${encodeURIComponent(item.contentId ?? '')}${query ? `?${query}` : ''}`);
  router.push(path as Href);
}
