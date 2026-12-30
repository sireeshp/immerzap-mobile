/** Challenges from friends: pick your answer and accept, or decline. */
import { FlatList, View } from 'react-native';
import { Empty, Loading, Problem, Screen } from '@/components/ui';
import { useChallenges } from '@/predict/api';
import { ChallengeCard, SignedIn } from '@/predict/parts';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { tr } from '@/i18n/tr';

const Gap = () => <View style={{ height: 12 }} />;

export default function Challenges() {
  const { gutter } = useRoomy();
  const q = useChallenges();
  const { signedIn } = useSession();
  return (
    <Screen title={tr('Friend challenges')} fill wide={720 + gutter * 2}>
      <FlatList contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        data={signedIn ? q.data ?? [] : []}
        keyExtractor={c => c.challengeId}
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => <ChallengeCard c={item} />}
        ListHeaderComponent={<SignedIn what="your challenges"><View style={{ gap: 12 }}>
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {q.data && !q.data.length ? <Empty>{tr('No challenges right now. Invite a friend from a match.')}</Empty> : null}
        </View></SignedIn>}
      />
    </Screen>
  );
}
