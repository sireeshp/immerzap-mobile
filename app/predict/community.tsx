/** Questions people made about a match. Answer one, see how many chose each side once you have. */
import { useRouteParams } from '@/components/sheetContext';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { Button, Chip, Empty, go, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useCommunity } from '@/predict/api';
import { CommunityCard, SignedIn } from '@/predict/parts';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { tr } from '@/i18n/tr';

const Gap = () => <View style={{ height: 12 }} />;

export default function CommunityScreen() {
  const { matchId } = useRouteParams<{ matchId?: string }>();
  const { gutter } = useRoomy();
  const [scope, setScope] = useState<'community' | 'mine'>('community');
  const q = useCommunity(scope, matchId);
  const { signedIn } = useSession();
  return (
    <Screen title={tr('Community predictions')} fill wide={720 + gutter * 2}>
      <FlatList contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        data={signedIn ? q.data ?? [] : []}
        keyExtractor={p => p.predictionId}
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => <CommunityCard p={item} />}
        ListHeaderComponent={<SignedIn what="community predictions"><View style={{ gap: 12 }}>
          <Wrap>
            <Chip label={tr('Everyone')} on={scope === 'community'} onPress={() => setScope('community')} />
            <Chip label={tr('Mine')} on={scope === 'mine'} onPress={() => setScope('mine')} />
          </Wrap>
          {matchId ? <Button label={tr('CREATE A CHALLENGE')} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(matchId)}`)} /> : null}
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.length ? <Empty>{scope === 'mine' ? 'You have not made one yet.' : 'Nothing here yet.'}</Empty> : null}
        </View></SignedIn>}
      />
    </Screen>
  );
}
