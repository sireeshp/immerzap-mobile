/** Hit or Miss: five quick statements about the match, a few seconds each; say hit or miss. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Heading, Loading, Muted, Problem, requireSignIn, Screen, SignedIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

type Question = { questionId: string; number: number; of: number; text: string; seconds: number; servedAt?: string };
type Round = { roundId: string; status?: string; correct?: number; points?: number; question?: Question | null };
type Overview = { available?: boolean; roundsLeftToday?: number; roundsLeftOnThisMatch?: number; roundSize?: number; secondsEach?: number; pointsEach?: number; open?: Round | null; leaderboard?: { rank: number; userId: string; displayName?: string; points: number }[] };
type Answer = { right?: boolean; late?: boolean; answer?: string; gained?: number; streak?: number; finished?: boolean; correct?: number; points?: number; question?: Question | null };

export default function HitOrMiss() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  const id = decodeURIComponent(matchId ?? '');
  const { signedIn } = useSession();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['hitormiss', id, signedIn], enabled: !!id && signedIn, queryFn: () => api<Overview>(`/hitormiss/matches/${encodeURIComponent(id)}`) });
  const [round, setRound] = useState<{ id: string; question: Question | null } | null>(null);
  const [last, setLast] = useState<Answer | null>(null);
  const [done, setDone] = useState<Answer | null>(null);
  const [left, setLeft] = useState(0);
  const seeded = useRef(false);
  useEffect(() => {
    // A round already open when the screen opens carries on where it was.
    if (q.data?.open?.question && !seeded.current) { seeded.current = true; setRound({ id: q.data.open.roundId, question: q.data.open.question }); }
  }, [q.data]);
  const question = round?.question ?? null;
  useEffect(() => {
    if (!question) return;
    const end = (question.servedAt ? Date.parse(question.servedAt) : Date.now()) + question.seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [question]);

  const start = useMutation({
    mutationFn: () => api<Round>(`/hitormiss/matches/${encodeURIComponent(id)}/start`, { body: {} }),
    onSuccess: r => { setDone(null); setLast(null); setRound({ id: r.roundId, question: r.question ?? null }); },
  });
  const answer = useMutation({
    mutationFn: (choice: 'hit' | 'miss' | 'skip') => api<Answer>(`/hitormiss/rounds/${encodeURIComponent(round!.id)}/answer`, { body: { questionId: question!.questionId, choice } }),
    onSuccess: a => {
      setLast(a);
      if (a.finished) { setDone(a); setRound(null); client.invalidateQueries({ queryKey: ['hitormiss', id] }); } else setRound(r => (r ? { ...r, question: a.question ?? null } : r));
    },
  });
  const o = q.data;
  const noneLeft = o && ((o.roundsLeftToday ?? 1) <= 0 || (o.roundsLeftOnThisMatch ?? 1) <= 0);
  const feedback = last && !last.finished ? (last.late ? 'Too late.' : last.right ? `Right! +${last.gained ?? 0}${last.streak && last.streak >= 3 ? ` · streak ${last.streak}` : ''}` : `Not this time. It was a ${last.answer}.`) : null;

  return (
    <Screen title={tr('Hit or Miss')} backTo={`/match/${encodeURIComponent(id)}`}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {o && o.available === false ? <Muted>{tr('Hit or Miss is not available for this match.')}</Muted> : null}
      <SignedIn why={tr('Sign in to play Hit or Miss.')}>
        {question ? (
          <Card title={`Statement ${question.number} of ${question.of}`} detail={`${left}s left`}>
            <Heading>{question.text}</Heading>
            {feedback ? <Muted>{feedback}</Muted> : null}
            <Button label={tr('HIT')} busy={answer.isPending} onPress={() => answer.mutate('hit')} />
            <Button secondary label={tr('MISS')} busy={answer.isPending} onPress={() => answer.mutate('miss')} />
            <Button secondary label={tr('SKIP')} disabled={answer.isPending} onPress={() => answer.mutate('skip')} />
            <Problem error={answer.error} />
          </Card>
        ) : (
          <>
            {done ? <Card title={tr('Round finished')} detail={`${done.correct ?? 0} of ${o?.roundSize ?? 5} right · ${done.points ?? 0} points`}>{feedback === null && last ? <Muted>{last.late ? 'The last one was too late.' : last.right ? 'The last one was right.' : `The last one was a ${last.answer}.`}</Muted> : null}</Card> : null}
            {o?.available !== false ? (
              <>
                <Body>{o?.roundSize ?? 5} {tr('statements,')} {o?.secondsEach ?? 15} {tr('seconds each. Each right answer is')} {o?.pointsEach ?? 20} {tr('points; three in a row earns a bonus.')}</Body>
                {o ? <Muted>{`Rounds left: ${o.roundsLeftToday ?? '–'} today, ${o.roundsLeftOnThisMatch ?? '–'} on this match.`}</Muted> : null}
                <Button label={done ? 'PLAY AGAIN' : 'START A ROUND'} disabled={!!noneLeft} busy={start.isPending} onPress={() => (requireSignIn(signedIn) ? start.mutate() : undefined)} />
                <Problem error={start.error} />
              </>
            ) : null}
          </>
        )}
      </SignedIn>
      {(o?.leaderboard ?? []).length ? <Heading>{tr('Leaderboard')}</Heading> : null}
      {(o?.leaderboard ?? []).map(r => <Card key={r.userId} title={`${r.rank}. ${r.displayName ?? 'Player'}`} detail={`${r.points} points`} />)}
    </Screen>
  );
}
