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
  // A game card says where it opens in `playAt` (or `action.route`): a room game (`/play?game=ID`), Hit or Miss for a match, Last Fan Standing, or the AI game maker.
  if (type === 'game.play') {
    const route = item.playAt ?? item.action?.route;
    if (route && route !== '/game-shows/rooms' && !route.startsWith('/casino/') && route !== '/betting/matches' && route !== '/fantasy/matches') {
      const room = route.match(/[?&]game=([^&]+)/)?.[1];
      if (room) { router.push(`/shows/${room}` as Href); return; }
      router.push(appRoute(route) as Href);
      return;
    }
    if (item.gameId) {
      const at = item.playAt ?? '/game-shows/rooms';
      // A room game has its own page, with how to play and the button that opens a room.
      router.push((at === '/game-shows/rooms' ? `/shows/${encodeURIComponent(item.gameId)}` : pathFor(item.gameId, at)) as Href);
      return;
    }
  }
  // A fan room is a text chat (with an AI host): its own screen, never the video page.
  if (type === 'room.fan') {
    const id = item.action?.route?.match(/\/fanrooms?\/([^/?]+)/)?.[1] ?? item.contentId;
    if (id) { router.push(`/fanroom/${encodeURIComponent(id)}` as Href); return; }
  }
  // A partner perk is not a video: it has its own page with the cost, terms and the unlock button.
  if (type === 'partner.perk' && item.contentId) {
    router.push(`/partner/${encodeURIComponent(item.contentId)}` as Href);
    return;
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
