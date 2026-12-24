/** Who is ahead, among friends or everyone, today, this week or all time. */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useBoard } from '@/predict/api';
import { LeaderRow, SignedIn } from '@/predict/parts';
import { useRoomy } from '@/theme/roomy';
import { colors, sizes } from '@/theme/tokens';

export default function Leaderboard() {
  const { gutter } = useRoomy();
  const [scope, setScope] = useState<'friends' | 'global'>('friends');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'all'>('weekly');
  const q = useBoard(scope, period);
  const me = q.data?.me;
  return (
    <Screen title={q.data?.title ?? 'Leaderboard'} fill>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="the leaderboard">
          <Wrap>
            <Chip label="Friends" on={scope === 'friends'} onPress={() => setScope('friends')} />
            <Chip label="Everyone" on={scope === 'global'} onPress={() => setScope('global')} />
          </Wrap>
          <Wrap>
            {(['daily', 'weekly', 'all'] as const).map(p => <Chip key={p} label={p === 'all' ? 'All time' : p === 'daily' ? 'Today' : 'This week'} on={period === p} onPress={() => setPeriod(p)} />)}
          </Wrap>
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.items.length ? <Empty>No one has points yet in this list.</Empty> : null}
          <View style={{ gap: 8 }}>{q.data?.items.map(l => <LeaderRow key={l.userId} l={l} />)}</View>
          {me && !q.data?.items.some(l => l.userId === me.userId) ? <><Text style={{ color: colors.textMuted, fontSize: sizes.xs }}>YOU</Text><LeaderRow l={me} /></> : null}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}
