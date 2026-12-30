/** Who is ahead, among friends or everyone, today, this week or all time. */
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useBoard } from '@/predict/api';
import { LeaderRow, SignedIn } from '@/predict/parts';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { colors, sizes } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const Gap = () => <View style={{ height: 8 }} />;

export default function Leaderboard() {
  const { gutter } = useRoomy();
  const [scope, setScope] = useState<'friends' | 'global'>('friends');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'all'>('weekly');
  const q = useBoard(scope, period);
  const me = q.data?.me;
  const { signedIn } = useSession();
  return (
    <Screen title={q.data?.title ?? 'Leaderboard'} fill wide={720 + gutter * 2}>
      <FlatList contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        data={signedIn ? q.data?.items ?? [] : []}
        keyExtractor={l => l.userId}
        renderItem={({ item }) => <LeaderRow l={item} />}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={<SignedIn what="the leaderboard"><View style={{ gap: 12 }}>
          <Wrap>
            <Chip label={tr('Friends')} on={scope === 'friends'} onPress={() => setScope('friends')} />
            <Chip label={tr('Everyone')} on={scope === 'global'} onPress={() => setScope('global')} />
          </Wrap>
          <Wrap>
            {(['daily', 'weekly', 'all'] as const).map(p => <Chip key={p} label={p === 'all' ? 'All time' : p === 'daily' ? 'Today' : 'This week'} on={period === p} onPress={() => setPeriod(p)} />)}
          </Wrap>
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.items.length ? <Empty>{tr('No one has points yet in this list.')}</Empty> : null}
        </View></SignedIn>}
        ListFooterComponent={<>{signedIn && me && !q.data?.items.some(l => l.userId === me.userId) ? <><Text style={{ color: colors.textMuted, fontSize: sizes.xs }}>{tr('YOU')}</Text><LeaderRow l={me} /></> : null}</>}
      />
    </Screen>
  );
}
