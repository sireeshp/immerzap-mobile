/** Questions people made about a match. Answer one, see how many chose each side once you have. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Chip, Empty, go, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useCommunity } from '@/predict/api';
import { CommunityCard, SignedIn } from '@/predict/parts';
import { useRoomy } from '@/theme/roomy';

export default function CommunityScreen() {
  const { matchId } = useLocalSearchParams<{ matchId?: string }>();
  const { gutter } = useRoomy();
  const [scope, setScope] = useState<'community' | 'mine'>('community');
  const q = useCommunity(scope, matchId);
  return (
    <Screen title="Community predictions" fill>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="community predictions">
          <Wrap>
            <Chip label="Everyone" on={scope === 'community'} onPress={() => setScope('community')} />
            <Chip label="Mine" on={scope === 'mine'} onPress={() => setScope('mine')} />
          </Wrap>
          {matchId ? <Button label="CREATE A PREDICTION" onPress={() => go(`/predict/create?matchId=${encodeURIComponent(matchId)}`)} /> : null}
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.length ? <Empty>{scope === 'mine' ? 'You have not made one yet.' : 'Nothing here yet.'}</Empty> : null}
          {q.data?.map(p => <CommunityCard key={p.predictionId} p={p} />)}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}
