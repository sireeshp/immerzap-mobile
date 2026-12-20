/** Titles, descriptions and empty messages the server writes for screens (`GET /screens`). */
import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { api } from './http';

export interface ScreenText {
  screenId: string;
  title?: string;
  description?: string;
  emptyMessage?: string;
}

/** The app screens that match a server screen. Sign-in is left out: its server text is written for headsets. */
export const SCREEN_PATHS: Record<string, string> = {
  '/people/me': 'screen_profile',
  '/billing': 'screen_subscriptions',
  '/people/wallet': 'screen_wallet',
  '/collectables': 'screen_collectables',
  '/social/feed': 'screen_people',
  '/social/communities': 'screen_circles',
  '/rooms': 'screen_rooms',
  '/games': 'screen_challenges',
  '/casino': 'screen_casino',
  '/fantasy': 'screen_fantasy',
  '/talent': 'screen_talent',
  '/tv': 'screen_channels',
  '/studio': 'screen_ai_studio',
  '/insights/player': 'screen_player_search',
  '/account/devices': 'screen_devices',
  '/account/verify': 'screen_kyc',
  '/account/alerts': 'screen_notifications',
  '/voice': 'screen_voice',
};

/** Text for `screenId`, or for the screen being shown. Undefined until the server has answered. */
export function useScreenText(screenId?: string): ScreenText | undefined {
  const id = screenId ?? SCREEN_PATHS[usePathname()];
  // A server without this route simply leaves the app's own words in place.
  const screens = useQuery({
    queryKey: ['screens'],
    queryFn: () => api<{ screens?: ScreenText[]; items?: ScreenText[] }>('/screens'),
    staleTime: 5 * 60 * 1000,
  });
  return (screens.data?.screens ?? screens.data?.items)?.find(s => s.screenId === id);
}
