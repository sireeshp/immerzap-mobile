/**
 * The account menu is the server's (`menu` in `/app/layout`): its sections, labels, icons
 * and where each item goes. A server screen opens the app's own screen when there is one,
 * and otherwise the generic screen drawn from `/screens`. An item the app cannot do, such
 * as a dark-mode switch, is left out rather than drawn dead.
 */
import { useLayout } from './client';
import { useGate, featureForPath } from './gate';
import { useScreens, type ServerScreen } from './screens';
import { useSession } from '@/state/session';

export interface MenuItem {
  itemId: string; label: string; iconName?: string;
  action: 'OpenScreen' | 'OpenUrl' | 'ShowValue' | 'Toggle' | string;
  screenId?: string; url?: string; value?: string; settingKey?: string; badgeText?: string;
}
export interface MenuSection { sectionId: string; title: string; items: MenuItem[] }

/** The app's own screen for a server screen. */
export const SCREEN_ROUTES: Record<string, string> = {
  screen_profile: '/people/me', screen_subscriptions: '/billing', screen_login: '/sign-in',
  screen_explore: '/explore', screen_capsules: '/capsules', container_predict: '/bet', container_shop: '/shop',
  screen_creator_earnings: '/creator/earnings', screen_game_shows: '/shows', screen_game_builder: '/games/create', screen_match_host: '/host', screen_cowatch: '/watch',
  screen_favorites: '/people/history', screen_history: '/people/history', screen_collectables: '/collectables',
  screen_friends: '/social/friends', screen_circles: '/social/communities', screen_people: '/social/feed',
  screen_rooms: '/rooms', screen_challenges: '/games', screen_my_games: '/games', screen_game_history: '/games',
  screen_avatars: '/account/avatar', screen_tokens: '/people/wallet', screen_wallet: '/people/wallet',
  screen_orders: '/shop/orders', screen_payments: '/billing', screen_earnings: '/account/earnings',
  screen_winnings: '/account/earnings', screen_notifications: '/account/alerts', screen_casino: '/casino',
  screen_fantasy: '/fantasy', screen_talent: '/talent', screen_channels: '/tv', screen_ai_studio: '/studio',
  screen_arena: '/arena', screen_player_search: '/insights/player', screen_devices: '/account/devices',
  screen_kyc: '/account/verify', screen_xi_planner: '/fantasy/xi', screen_hit_or_miss: '/hitormiss', screen_voice: '/voice', screen_handoff: '/account/handoff',
};

/** Where a server screen opens: the app's own screen, or the generic one. */
export const pathForScreen = (screenId: string) => SCREEN_ROUTES[screenId] ?? `/screen/${encodeURIComponent(screenId)}`;

/** The generic screen can show lists. It cannot do what a form asks, so a form with no screen of its own is not offered. */
export function canOpen(screenId: string, screen?: ServerScreen): boolean {
  if (SCREEN_ROUTES[screenId]) return true;
  return !!screen && screen.layout !== 'form' && screen.layout !== 'dialog' && screen.modules.some(m => !!m.dataUrl);
}

export function useMenu(): MenuSection[] {
  const { data } = useLayout();
  const gate = useGate();
  const { signedIn } = useSession();
  const screens = useScreens();
  const byId = new Map((screens.data ?? []).map(s => [s.screenId, s]));
  const sections = ((data as { menu?: { sections?: MenuSection[] } } | undefined)?.menu?.sections ?? []);
  return sections
    .map(section => ({
      ...section,
      items: section.items.filter(item => {
        if (item.action === 'OpenUrl') return !!item.url;
        if (item.action === 'ShowValue') return !!item.value;
        if (item.action !== 'OpenScreen' || !item.screenId) return false;
        // Already signed in: no sign-in entry.
        if (item.screenId === 'screen_login') return !signedIn;
        const screen = byId.get(item.screenId);
        if (screen && (screen.enabled === false || !gate(screen.feature))) return false;
        if (!gate(featureForPath(SCREEN_ROUTES[item.screenId] ?? ''))) return false;
        return canOpen(item.screenId, screen);
      }),
    }))
    .filter(section => section.items.length > 0);
}
