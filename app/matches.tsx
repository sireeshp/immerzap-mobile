/** The full list behind a "View all" on Home: the server's own /sports/matches address, drawn as match cards. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { api } from '@/api/http';
import { BettingCard } from '@/components/BettingCard';
import { Empty, Loading, Problem, Screen } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';

export default function Matches() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  // Only the server's own match list is ever asked for.
  const route = path && path.startsWith('/sports/matches') ? path : '/sports/matches';
  const q = useQuery({
    queryKey: ['matches', route],
    queryFn: () => api<{ items?: ContentItem[] }>(route),
    refetchInterval: 180_000,
  });
  const items = (q.data?.items ?? []).filter(i => i.contentType === 'betting.event');
  return (
    <Screen title={tr('Matches')}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !items.length ? <Empty>{tr('No matches here right now.')}</Empty> : null}
      <View style={{ gap: spacing.m }}>
        {items.map((i, n) => <BettingCard key={`${i.contentId}-${n}`} item={i} />)}
      </View>
    </Screen>
  );
}
