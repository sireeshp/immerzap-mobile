/** Challenges from friends: pick your answer and accept, or decline. */
import { ScrollView } from 'react-native';
import { Empty, Loading, Problem, Screen } from '@/components/ui';
import { useChallenges } from '@/predict/api';
import { ChallengeCard, SignedIn } from '@/predict/parts';
import { useRoomy } from '@/theme/roomy';

export default function Challenges() {
  const { gutter } = useRoomy();
  const q = useChallenges();
  return (
    <Screen title="Friend challenges" fill>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="your challenges">
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.length ? <Empty>No challenges right now. Invite a friend from a match.</Empty> : null}
          {q.data?.map(c => <ChallengeCard key={c.challengeId} c={c} />)}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}
