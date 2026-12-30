/** Beat the Pro: make the tactical call, then see what the Ghost coach chose. Free, Points only. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { useRouteParams } from '@/components/sheetContext';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Option { id?: string; optionId?: string; label?: string; name?: string; detail?: string }
interface Challenge { challengeId: string; title: string; prompt: string; context?: unknown; options: Option[]; status: string; answered: boolean; myAnswer?: { optionId: string; correct: boolean; close?: boolean; points: number; ghostOptionId: string } | null; points?: { correct: number; close: number } }
interface Reveal { ghost: { optionId: string; summary: string; basis?: string }; myAnswer?: { optionId: string; correct: boolean; close?: boolean; points: number } | null; pointsAwarded?: number; caveats?: string[] }
const oid = (o: Option) => String(o.optionId ?? o.id ?? '');
const olabel = (o: Option) => o.label ?? o.name ?? oid(o);

function Body({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['tactics', matchId], queryFn: () => api<{ challenge: Challenge | null; reason?: string | null }>(`/tactics/matches/${enc(matchId)}/challenge`), retry: false });
  const c = q.data?.challenge;
  const reveal = useQuery({ queryKey: ['tactics', 'reveal', c?.challengeId], enabled: !!c?.answered, queryFn: () => api<Reveal>(`/tactics/challenges/${enc(c!.challengeId)}/reveal`) });
  const answer = useMutation({ mutationFn: (optionId: string) => api<Reveal>(`/tactics/challenges/${enc(c!.challengeId)}/answer`, { body: { optionId } }), onSuccess: () => { client.invalidateQueries({ queryKey: ['tactics'] }); client.invalidateQueries({ queryKey: ['points'] }); } });
  const streak = useQuery({ queryKey: ['tactics', 'streak'], retry: false, queryFn: () => api<{ streak?: number; best?: number; answered?: number; correct?: number; points?: number }>('/tactics/me/streak') });
  if (q.isLoading) return <Loading />;
  if (!c) return <><Problem error={q.error} /><Muted>{q.data?.reason ?? tr('No challenge on this match right now. One appears at breaks in live cricket.')}</Muted></>;
  const shown = answer.data ?? reveal.data;
  const label = (id?: string) => olabel(c.options.find(o => oid(o) === id) ?? { optionId: id });
  return (
    <>
      <Muted>{tr('Make the tactical call, then see what the Ghost coach chose.')}</Muted>
      {streak.data ? <Muted>{`${tr('Your streak')}: ${streak.data.streak ?? 0} · ${tr('best')} ${streak.data.best ?? 0}`}</Muted> : null}
      <Heading>{c.title}</Heading>
      <Text style={{ color: colors.text, fontSize: sizes.m }}>{c.prompt}</Text>
      {!c.answered && !answer.data ? (
        <View style={{ gap: spacing.s }}>
          {c.status !== 'open' ? <Muted>{tr('This challenge has closed.')}</Muted> : null}
          {c.options.map(o => <Button key={oid(o)} secondary label={olabel(o)} disabled={c.status !== 'open'} busy={answer.isPending && answer.variables === oid(o)} onPress={() => answer.mutate(oid(o))} />)}
          {c.points ? <Muted>{`${tr('A right call earns')} ${c.points.correct} ${tr('points')}${c.points.close ? `, ${tr('a close one')} ${c.points.close}` : ''}.`}</Muted> : null}
          <Problem error={answer.error} />
        </View>
      ) : (
        <Card title={shown?.myAnswer ? (shown.myAnswer.correct ? tr('You matched the Ghost') : shown.myAnswer.close ? tr('Close') : tr('Not this time')) : tr('Your answer is in')}
          detail={`${tr('You chose')} ${label(shown?.myAnswer?.optionId ?? c.myAnswer?.optionId)}${shown?.myAnswer ? ` · +${shown.myAnswer.points} ${tr('points')}` : ''}`}>
          {shown ? <><Muted>{`${tr('The Ghost chose')} ${label(shown.ghost.optionId)}`}</Muted><Muted>{shown.ghost.summary}</Muted></> : <Loading />}
          {(shown?.caveats ?? []).map(x => <Muted key={x}>{x}</Muted>)}
        </Card>
      )}
    </>
  );
}

export default function Tactics() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return <Screen title={tr('Beat the Pro')}><SignedIn why={tr('Sign in to take the challenge.')}><Body matchId={decodeURIComponent(matchId ?? '')} /></SignedIn></Screen>;
}
