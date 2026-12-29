import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { BettingCard } from '@/components/BettingCard';
import { Empty, Loading, Muted, Problem, Screen } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';

/** Hit or Miss is played on a match: pick one, and its card opens the game. */
export default function HitOrMissPick() {
  const q = useQuery({ queryKey: ['matches', 'hitormiss'], queryFn: () => api<{ items?: ContentItem[] }>('/sports/matches'), refetchInterval: 120_000 });
  const items = (q.data?.items ?? []).filter(i => i.contentType === 'betting.event').sort((a, b) => Number(b.info?.betting?.status === 'live') - Number(a.info?.betting?.status === 'live'));
  return (
    <Screen title={tr('Hit or Miss')}>
      <Muted>{tr('Pick a match, then open Hit or Miss from it. Sixty seconds of player trivia.')}</Muted>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !items.length ? <Empty>{tr('No matches right now.')}</Empty> : null}
      <View style={{ gap: spacing.m }}>{items.map((i, n) => <BettingCard key={`${i.contentId}-${n}`} item={i} />)}</View>
    </Screen>
  );
}
