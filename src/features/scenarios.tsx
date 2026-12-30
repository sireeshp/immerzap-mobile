/** What-if and Alternate Reality: a real past match in the same spot, you answer what happened next, then reveal. Points only. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import type { Challenge, Scenarios } from '@/match/Games';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { opensWhenLive, usePhase } from './matchStatus';
import { Chip, Wrap } from '@/components/ui';

function Challenge_({ c, title, matchId }: { c: Challenge; title: string; matchId: string }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const after = () => { client.invalidateQueries({ queryKey: ['scenarios', matchId] }); client.invalidateQueries({ queryKey: ['points'] }); };
  const answer = useMutation({ mutationFn: (option: string) => api(`/scenarios/${enc(c.challengeId)}/answer`, { body: { option } }), onSuccess: after });
  const reveal = useMutation({ mutationFn: () => api(`/scenarios/${enc(c.challengeId)}/reveal`, { method: 'POST', body: {} }), onSuccess: after });
  const revealed = c.status === 'revealed';
  const mine = c.you?.option ?? null;
  const result = revealed
    ? [c.you?.answered ? (c.you.correct ? `${tr('You were right')}${c.you.points ? ` +${c.you.points} ${tr('points')}` : ''}` : tr('Not this time')) : null, c.reveal?.correctPct != null ? `${c.reveal.correctPct}% ${tr('got it')}` : null].filter(Boolean).join(' · ')
    : '';
  return (
    <Card title={c.question ?? title} detail={[title, c.open && c.secondsLeft != null ? (c.secondsLeft >= 60 ? `${Math.ceil(c.secondsLeft / 60)} ${tr('min left')}` : `${c.secondsLeft}s ${tr('left')}`) : null].filter(Boolean).join(' · ')}>
      {c.story ? <Muted>{c.story}</Muted> : null}
      <Wrap>
        {(c.options ?? []).map(o => {
          const n = c.reveal?.optionCounts?.[o.id];
          const right = revealed && c.reveal?.answer === o.id;
          return <Chip key={o.id} label={`${o.label}${right ? '  ✓' : ''}${n != null ? `  (${n})` : ''}`} on={mine === o.id || right} disabled={!c.open || !!mine || answer.isPending} onPress={() => { if (requireSignIn(signedIn)) answer.mutate(o.id); }} />;
        })}
      </Wrap>
      {mine && !revealed ? (
        <>
          <Muted>{tr('Your answer is in. Reveal the real outcome when the window has closed.')}</Muted>
          <Button secondary label={tr('REVEAL THE REAL OUTCOME')} busy={reveal.isPending} onPress={() => reveal.mutate()} />
        </>
      ) : null}
      {result ? <Muted>{result}</Muted> : null}
      <Problem error={answer.error ?? reveal.error} />
    </Card>
  );
}

export default function ScenariosFeature({ matchId }: FeatureProps) {
  const phase = usePhase(matchId);
  const q = useQuery({ queryKey: ['scenarios', matchId], enabled: !!matchId, retry: false, refetchInterval: 12_000, queryFn: () => api<Scenarios & { depth?: { upgrade?: { message?: string } } }>(`/scenarios/match/${enc(matchId!)}`) });
  if (!matchId) return <Muted>{tr('Open a match to see its what-if moments.')}</Muted>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const now: { c: Challenge; title: string }[] = [];
  if (d?.whatIf?.current) now.push({ c: d.whatIf.current, title: tr('What if…') });
  if (d?.current) now.push({ c: d.current, title: tr('Alternate Reality') });
  const past = [...(d?.whatIf?.recent ?? []).map(c => ({ c, title: tr('What if…') })), ...(d?.recent ?? []).map(c => ({ c, title: tr('Alternate Reality') }))];
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('At an innings break or a turning point (a dropped catch, a review) you are asked what happened next in a real past match in the same spot. Answer, then see the real result. Free, Play Points only.')}</Muted>
      <Problem error={q.error} />
      {now.map(i => <Challenge_ key={i.c.challengeId} {...i} matchId={matchId} />)}
      {!now.length ? <Muted>{phase === 'live' ? tr('Nothing is open right now. It appears here at the next break or turning point.') : tr(opensWhenLive(phase) || 'Nothing is open right now.')}</Muted> : null}
      {past.length ? <Heading>{tr('Already played')}</Heading> : null}
      {past.map(i => <Challenge_ key={i.c.challengeId} {...i} matchId={matchId} />)}
      {d?.depth?.upgrade ? <Muted>{d.depth.upgrade.message ?? tr('Earlier answers open at a higher analysis depth.')}</Muted> : null}
      <Muted>{tr('Simulated scenarios are not real results.')}</Muted>
    </View>
  );
}
