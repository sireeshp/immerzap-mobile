/** Ways into the play and create screens, shown at the top of the matching tab. */
import { useRoomy } from '@/theme/roomy';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { useFeatures } from '@/api/client';
import { useAccess } from '@/api/access';
import { api } from '@/api/http';
import { spacing } from '@/theme/tokens';
import { Card, go } from './ui';

export function FeatureCards({ containerId }: { containerId: string }) {
  const features = useFeatures();
  const access = useAccess();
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

  const cards = [
    { in: 'container_live', on: !!channels.data?.items.length, icon: 'live-tv', title: 'TV channels', detail: 'Free channels and programme guide', path: '/tv' },
    { in: 'container_home', on: features.ai_studio, feature: 'ai_studio', icon: 'auto-awesome', title: 'AI Studio', detail: 'Make images, video and audio', path: '/studio' },
    { in: 'container_live', on: features.match_host, feature: 'match_host', icon: 'sports', title: 'Match host', detail: 'Predictions and quizzes with friends through the match', path: '/host' },
    { in: 'container_live', on: true, icon: 'insights', title: 'Match insights', detail: 'Ask AI, coach, players and moments', path: '/insights' },
    { in: 'container_social', on: features.social, feature: 'social', icon: 'dynamic-feed', title: 'Feed', detail: 'Posts, communities and messages', path: '/social/feed' },
    { in: 'container_social', on: features.watch_rooms, feature: 'watch_rooms', icon: 'groups', title: 'Live rooms', detail: 'Hangouts, star sessions and concerts', path: '/rooms' },
    { in: 'container_social', on: features.talent_hire, feature: 'talent_hire', icon: 'record-voice-over', title: 'Hire talent', detail: 'Commentators and stars', path: '/talent' },
    { in: 'container_play', on: true, icon: 'military-tech', title: 'Arena', detail: 'Contests, tournaments and daily games', path: '/arena' },
    { in: 'container_play', on: features.game_shows, feature: 'game_shows', icon: 'sports-esports', title: 'Game shows', detail: 'Room games and Game Night', path: '/shows' },
    { in: 'container_play', on: features.game_builder, feature: 'game_builder', icon: 'add-circle', title: 'Make a game', detail: 'Your own quiz or bingo, written with AI if you like', path: '/shows/create' },
    { in: 'container_play', on: features.fantasy, feature: 'fantasy', icon: 'emoji-events', title: 'Fantasy', detail: 'Pick your eleven, free to play', path: '/fantasy' },
    { in: 'container_play', on: features.user_games, feature: 'user_games', icon: 'groups', title: "Friends' games", detail: 'Predictions, quizzes and draws', path: '/games' },
    { in: 'container_play', on: access.paid_games?.show, feature: 'paid_games', icon: 'payments', title: 'Paid games', detail: 'Predict a match for a prize', path: '/paid' },
    { in: 'container_bet', on: features.betting, feature: 'betting', icon: 'sports-soccer', title: 'Betting', detail: 'Matches, bet slip and my bets', path: '/betting' },
    { in: 'container_bet', on: features.casino, feature: 'casino', icon: 'casino', title: 'Casino', detail: 'Table games, cards and slots', path: '/casino' },
    { in: 'container_shop', on: features.shop, feature: 'shop', icon: 'storefront', title: 'Merchandise', detail: 'Shop, cart and orders', path: '/shop/products' },
    { in: 'container_shop', on: features.nft, feature: 'nft', icon: 'diamond', title: 'Collectables', detail: 'Yours, listings and auctions', path: '/collectables' },
    { in: 'container_shop', on: !!passes.data?.items.length, icon: 'confirmation-number', title: 'Event passes', detail: null, path: '/passes' },
  ] as const;
  // `show` also goes false for someone who has excluded themselves.
  const here = cards.filter(c => c.in === containerId && c.on && !('feature' in c && access[c.feature]?.show === false));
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
