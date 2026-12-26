/** Ask AI, the coach, player cards and match insights. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { useGate } from '@/api/gate';
import { Body, Button, Card, Field, go, Heading, Muted, Problem, requireSignIn, Screen, Windowed } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Source { contentId: string; moduleId: string; info?: { title?: string } }
interface MatchRow { matchId: string; home: string | { name: string }; away: string | { name: string }; league: string }
/** Fantasy sends each side as an object, betting as a name. */
const nm = (s: string | { name: string }) => (typeof s === 'string' ? s : s.name);
const sides = (m: MatchRow) => `${nm(m.home)} v ${nm(m.away)}`;

const PlansLink = ({ error }: { error: Error | null }) =>
  error?.message === 'Not enough AI credits' ? <Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /> : null;

function Ask() {
  const { signedIn } = useSession();
  const [question, setQuestion] = useState('');
  const ask = useMutation({ mutationFn: () => api<{ answer: string; sources: Source[] }>('/ai/ask', { body: { question: question.trim() } }) });
  return (
    <>
      <Heading>{tr('Ask AI')}</Heading>
      <Field label={tr('What do you want to watch or know? Uses 1 AI credit.')} value={question} onChangeText={setQuestion} maxLength={500} multiline />
      <Button label={tr('ASK')} busy={ask.isPending} disabled={question.trim().length < 2} onPress={() => requireSignIn(signedIn) && ask.mutate()} />
      <Problem error={ask.error} />
      <PlansLink error={ask.error} />
      {ask.data ? <Body>{ask.data.answer}</Body> : null}
      {ask.data?.sources.map(s => (
        <Card key={s.contentId} title={s.info?.title ?? s.contentId} onPress={() => go(`/detail/${encodeURIComponent(s.moduleId)}/${encodeURIComponent(s.contentId)}`)} />
      ))}
    </>
  );
}

function Coach() {
  const { signedIn } = useSession();
  const [sport, setSport] = useState('');
  const [play, setPlay] = useState('');
  const explain = useMutation({
    mutationFn: () => api<{ explanation: string }>('/ai/coach/explain', { body: { sport: sport.trim(), play: play.trim() } }),
  });
  return (
    <>
      <Heading>{tr('AI coach')}</Heading>
      <Field label={tr('Sport')} value={sport} onChangeText={setSport} maxLength={40} />
      <Field label={tr('Describe the play. Uses 1 AI credit.')} value={play} onChangeText={setPlay} maxLength={1500} multiline />
      <Button label={tr('EXPLAIN IT')} busy={explain.isPending} disabled={sport.trim().length < 2 || play.trim().length < 5} onPress={() => requireSignIn(signedIn) && explain.mutate()} />
      <Problem error={explain.error} />
      <PlansLink error={explain.error} />
      {explain.data ? <Body>{explain.data.explanation}</Body> : null}
    </>
  );
}

/** Matches the server already lists for fantasy and betting; each only when switched on. */
function Matches() {
  const gate = useGate();
  const fantasy = useQuery({ queryKey: ['fantasy'], queryFn: () => api<{ items: MatchRow[] }>('/fantasy/matches'), enabled: gate('fantasy') });
  const betting = useQuery({ queryKey: ['betting', 'matches'], queryFn: () => api<{ items: MatchRow[] }>('/betting/matches'), enabled: gate('betting') });
  const rows = [...(fantasy.data?.items ?? []), ...(betting.data?.items ?? [])];
  const unique = [...new Map(rows.map(m => [m.matchId, m])).values()];
  return (
    <>
      <Heading>{tr('Match insights')}</Heading>
      <Problem error={(gate('fantasy') ? fantasy.error : null) ?? (gate('betting') ? betting.error : null)} />
      {unique.length ? null : <Muted>{tr('No matches right now.')}</Muted>}
      <Windowed items={unique} noun="matches" render={m => (
        <Card key={m.matchId} title={sides(m)} detail={m.league} onPress={() => go(`/insights/match/${encodeURIComponent(m.matchId)}`)} />
      )} />
    </>
  );
}

export default function InsightsScreen() {
  return (
    <Screen title={tr('Match insights')}>
      <Card icon="person-search" title={tr('Player cards')} detail={tr('Look up a player')} onPress={() => go('/insights/player')} />
      <Ask />
      <Coach />
      <Matches />
    </Screen>
  );
}
