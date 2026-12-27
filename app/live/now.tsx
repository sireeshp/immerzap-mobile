/** Who is live now, most watched first, narrowed by sport or game. Also what Home's "Live now · View all" opens. */
import { useLocalSearchParams, router } from 'expo-router';
import { View } from 'react-native';
import { ModuleRow } from '@/components/ModuleRow';
import { Button, Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useLiveNow } from '@/live/api';
import { LiveActions } from '@/live/LiveActions';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';

export default function LiveNowScreen() {
  const { sport, game } = useLocalSearchParams<{ sport?: string; game?: string }>();
  const q = useLiveNow(sport, game);
  const set = (k: 'sport' | 'game', v?: string) => router.setParams({ sport: k === 'sport' ? v : sport, game: k === 'game' ? v : game });
  const items = q.data?.items ?? [];
  return (
    <Screen title={tr('Live now')}>
      <LiveActions sport={sport} game={game} />
      <Wrap>
        {(q.data?.sports ?? []).map(s => <Chip key={s.id} label={`${s.id} · ${s.live}`} on={sport === s.id} onPress={() => set('sport', sport === s.id ? undefined : s.id)} />)}
        {(q.data?.games ?? []).map(g => <Chip key={g.id} label={`${g.id} · ${g.live}`} on={game === g.id} onPress={() => set('game', game === g.id ? undefined : g.id)} />)}
      </Wrap>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !items.length ? <Empty>{tr('Nobody is live right now.')}</Empty> : null}
      {items.length ? <View style={{ gap: spacing.m }}><ModuleRow module={{ moduleId: 'live_now', moduleType: 'RoomGrid', items }} /></View> : null}
    </Screen>
  );
}
