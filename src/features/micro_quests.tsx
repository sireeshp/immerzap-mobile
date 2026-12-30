/** Micro-quests: a side quest in a slow moment ("Spot it on camera"). Tap Spotted or Not seen; the crowd decides when the window closes. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { opensWhenLive, usePhase } from './matchStatus';

interface Quest {
  questId: string; text: string; status: 'open' | 'confirmed' | 'rejected' | 'expired' | string; open: boolean; secondsLeft?: number; voters?: number; minVoters?: number; rewardPoints?: number;
  result?: { seen: number; notSeen: number; seenPct: number; reason?: string }; you?: { voted: boolean; seen?: boolean; points?: number };
}
interface View_ { enabled: boolean; current: Quest | null; recent: Quest[] }
const outcome = (s: string) => (s === 'confirmed' ? 'Crowd said: spotted' : s === 'rejected' ? 'Crowd said: not seen' : 'No result');

function QuestCard({ q, matchId }: { q: Quest; matchId: string }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const vote = useMutation({ mutationFn: (seen: boolean) => api(`/quests/${enc(q.questId)}/spotted`, { body: { seen } }), onSuccess: () => { client.invalidateQueries({ queryKey: ['quests', matchId] }); client.invalidateQueries({ queryKey: ['points'] }); } });
  const done = q.status !== 'open';
  return (
    <Card title={q.text} detail={[q.open && q.secondsLeft != null ? `${q.secondsLeft}s ${tr('left')}` : tr(outcome(q.status)), q.rewardPoints ? `${q.rewardPoints} ${tr('points')}` : null, q.voters != null ? `${q.voters} ${tr('answered')}` : null].filter(Boolean).join(' · ')}>
      {!done ? (
        q.you?.voted ? <Muted>{`${tr('You said')}: ${q.you.seen ? tr('Spotted') : tr('Not seen')}. ${tr('The crowd decides when the window closes.')}`}</Muted> : (
          <View style={{ flexDirection: 'row', gap: spacing.s }}>
            <View style={{ flex: 1 }}><Button label={tr('SPOTTED!')} busy={vote.isPending && vote.variables === true} onPress={() => { if (requireSignIn(signedIn)) vote.mutate(true); }} /></View>
            <View style={{ flex: 1 }}><Button secondary label={tr('NOT SEEN')} busy={vote.isPending && vote.variables === false} onPress={() => { if (requireSignIn(signedIn)) vote.mutate(false); }} /></View>
          </View>
        )
      ) : (
        <Muted>{[q.result ? `${q.result.seenPct}% ${tr('said spotted')}` : null, q.you?.voted ? (q.you.points ? `${tr('You earned')} ${q.you.points} ${tr('points')}` : tr('No points this time')) : tr('You did not answer')].filter(Boolean).join(' · ')}</Muted>
      )}
      <Problem error={vote.error} />
    </Card>
  );
}

export default function MicroQuestsFeature({ matchId }: FeatureProps) {
  const phase = usePhase(matchId);
  const q = useQuery({ queryKey: ['quests', matchId, useSession().signedIn], enabled: !!matchId, retry: false, refetchInterval: 10_000, queryFn: () => api<View_>(`/quests/match/${enc(matchId!)}`) });
  if (!matchId) return <Muted>{tr('Open a match to see its quests.')}</Muted>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('In slow moments a quest appears: spot something on camera. Tap Spotted or Not seen, and the crowd confirms the answer. Free, Play Points only.')}</Muted>
      <Problem error={q.error} />
      {d && !d.enabled ? <Muted>{tr('Micro-quests are not switched on right now.')}</Muted> : null}
      {d?.current ? <QuestCard q={d.current} matchId={matchId} /> : d?.enabled !== false ? <Muted>{phase === 'live' ? tr('No quest is open. The next one drops in a slow moment of the match.') : tr(opensWhenLive(phase) || 'No quest is open.')}</Muted> : null}
      {d?.recent?.length ? <Heading>{tr('Earlier quests')}</Heading> : null}
      {(d?.recent ?? []).map(r => <QuestCard key={r.questId} q={r} matchId={matchId} />)}
    </View>
  );
}
