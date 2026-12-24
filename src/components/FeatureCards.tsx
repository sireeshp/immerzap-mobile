/** Ways into the play and create screens, shown at the top of the matching tab. */
import { useRoomy } from '@/theme/roomy';
import { useQuery } from '@tanstack/react-query';
import { MaterialIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGate } from '@/api/gate';
import { SCREEN_ROUTES } from '@/api/menu';
import { useScreens } from '@/api/screens';
import { api } from '@/api/http';
import { spacing } from '@/theme/tokens';
import { Card, go } from './ui';

type Icon = ComponentProps<typeof MaterialIcons>['name'];

/** Which tab shows a server screen. The server does not say yet; ask it to send a placement. */
const PLACE: Record<string, { in: string; icon: Icon }> = {
  screen_ai_studio: { in: 'container_home', icon: 'auto-awesome' },
  screen_channels: { in: 'container_live', icon: 'live-tv' },
  screen_people: { in: 'container_social', icon: 'dynamic-feed' },
  screen_rooms: { in: 'container_social', icon: 'groups' },
  screen_talent: { in: 'container_social', icon: 'record-voice-over' },
  screen_arena: { in: 'container_play', icon: 'military-tech' },
};

/** Entries the server has no screen for. Remove each once it sends one. */
const LOCAL: { in: string; feature: string; icon: Icon; title: string; detail: string; path: string }[] = [
  { in: 'container_live', feature: 'match_host', icon: 'sports', title: 'Match host', detail: 'Predictions and quizzes with friends through the match', path: '/host' },
  { in: 'container_live', feature: 'match_data', icon: 'insights', title: 'Match insights', detail: 'Ask AI, coach, players and moments', path: '/insights' },
  { in: 'container_play', feature: 'game_shows', icon: 'sports-esports', title: 'Game shows', detail: 'Room games and Game Night', path: '/shows' },
  { in: 'container_play', feature: 'game_builder', icon: 'add-circle', title: 'Make a game', detail: 'Your own quiz or bingo, written with AI if you like', path: '/shows/create' },
  { in: 'container_play', feature: 'paid_games', icon: 'payments', title: 'Paid games', detail: 'Predict a match for a prize', path: '/paid' },
  { in: 'container_shop', feature: 'shop', icon: 'storefront', title: 'Merchandise', detail: 'Shop, cart and orders', path: '/shop/products' },
  { in: 'container_shop', feature: 'passes', icon: 'confirmation-number', title: 'Event passes', detail: '', path: '/passes' },
];

export function FeatureCards({ containerId }: { containerId: string }) {
  const gate = useGate();
  const { large, gutter } = useRoomy();
  const passes = useQuery({
    queryKey: ['passes'],
    queryFn: () => api<{ items: unknown[] }>('/passes'),
    enabled: containerId === 'container_shop',
  });

  const channels = useQuery({
    queryKey: ['fast-channels'],
    queryFn: () => api<{ items: unknown[] }>('/fast/channels'),
    enabled: containerId === 'container_live',
  });

  // What the server names: its screens, with its own title and words, shown when it has them on.
  const screens = useScreens().data ?? [];
  const named = Object.entries(PLACE)
    .filter(([, place]) => place.in === containerId)
    .flatMap(([screenId, place]) => {
      const screen = screens.find(s => s.screenId === screenId);
      const path = SCREEN_ROUTES[screenId];
      if (!screen || !path || screen.enabled === false || !gate(screen.feature)) return [];
      if (screenId === 'screen_channels' && !channels.data?.items.length) return [];
      return [{ icon: place.icon, title: screen.title ?? screenId, detail: screen.description ?? null, path }];
    });
  // Screens the server does not list yet. Each still follows its feature's on/off.
  const own = LOCAL.filter(c => c.in === containerId && gate(c.feature) && (c.path !== '/passes' || !!passes.data?.items.length))
    .map(c => ({ icon: c.icon, title: c.title, detail: c.detail, path: c.path }));
  const here = [...named, ...own];
  if (!here.length) return null;

  return (
    <View style={[styles.list, { paddingHorizontal: gutter }, large && styles.pairs]}>
      {here.map(c => (
        // Two to a line on a large screen; an only card still fills it.
        <View key={c.path} style={large ? (here.length > 1 ? styles.half : styles.whole) : undefined}>
          <Card icon={c.icon} title={c.title} detail={c.detail} onPress={() => go(c.path)} />
        </View>
      ))}
      {/* Keeps an odd last card the same width as the others. */}
      {large && here.length > 1 && here.length % 2 ? <View style={styles.half} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.m, gap: spacing.s },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l },
  half: { flexBasis: '45%', flexGrow: 1 },
  whole: { width: '100%' },
});
