/**
 * One rule for every button, card, menu item and screen that belongs to a feature:
 * if the server switched the feature off, it is not there. The server says so in two
 * places, `features` in the layout and `show` in `/app/access`; either one is enough.
 * A feature the server does not mention is not off.
 */
import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { useAccess, type FeatureAccess } from './access';
import { useFeatures } from './client';
import { leave } from '@/components/ui';

export function isOn(features: Record<string, boolean>, access: Record<string, FeatureAccess>, name?: string | null): boolean {
  if (!name) return true;
  return features[name] !== false && access[name]?.show !== false;
}

/** `gate('betting')` is false when betting is off. No name means nothing to check. */
export function useGate(): (name?: string | null) => boolean {
  const features = useFeatures();
  const access = useAccess();
  return name => isOn(features, access, name);
}

export const useFeatureOn = (name?: string | null): boolean => useGate()(name);

/** The feature each screen belongs to. The longest matching start of the path wins. */
export const SCREEN_FEATURE: Record<string, string> = {
  '/betting': 'betting',
  '/approvals': 'betting',
  '/predict': 'betting',
  '/match': 'betting',
  '/casino': 'casino',
  '/fantasy': 'fantasy',
  '/arena': 'arena',
  '/arena/tournaments': 'tournaments',
  '/games': 'user_games',
  '/paid': 'paid_games',
  '/shows': 'game_shows',
  '/shows/create': 'game_builder',
  '/host': 'match_host',
  '/studio': 'ai_studio',
  '/talent': 'talent_hire',
  '/talent/creator': 'creator',
  '/rooms': 'watch_rooms',
  '/collectables': 'nft',
  '/shop': 'shop',
  '/shop/auctions': 'auctions',
  '/tv': 'channels',
  '/voice': 'voice_assistant',
  '/wardrobe': 'wardrobe',
  '/passes': 'passes',
  '/social': 'social',
  '/social/friends': 'friends',
  '/account/plans': 'subscriptions',
  '/account/handoff': 'handoff',
  '/people/wallet': 'wallet',
  '/insights': 'match_data',
  '/points': 'rewards',
  '/badges': 'rewards',
};

export function featureForPath(path: string): string | undefined {
  const hit = Object.keys(SCREEN_FEATURE)
    .filter(p => path === p || path.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];
  return hit ? SCREEN_FEATURE[hit] : undefined;
}

/** A screen whose feature has been switched off, reached by a saved link or an old tab, closes itself. */
export function RouteGate() {
  const path = usePathname();
  const on = useFeatureOn(featureForPath(path));
  useEffect(() => { if (!on) leave(); }, [on]);
  return null;
}
