/** One game: join it, post the result, and see who won. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { PlayerName } from '@/components/PlayerName';
import { gameLine, type Game } from './index';

interface Question { id: string; label: string; type: 'select' | 'number'; options?: string[] }
interface Detail extends Game {
  questions: Question[]; creatorId: string; joined: boolean; myAnswers: Record<string, string | number> | null;
  game?: string; seedHash?: string; serverSeed?: string;
  results?: { userId: string; name?: string; you: boolean; score: number; won: number }[];
}

function GameView({ id, code }: { id: string; code?: string }) {
  const path = `/challenges/${encodeURIComponent(id)}`;
  const game = useQuery({
    queryKey: ['game', id],
    queryFn: () => api<Detail>(`${path}${code ? `?inviteCode=${encodeURIComponent(code)}` : ''}`),
    refetchInterval: 10_000,
  });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(game.error);

  const g = game.data;
  if (!g) return game.error ? <Problem error={game.error} /> : <Loading />;

  const closed = new Date(g.closes_at) < new Date();
  const isCreator = !!g.inviteCode; // the server only shows the code to the creator
  const entering = g.status === 'open' && !closed;
  const posting = g.type === 'prediction' && isCreator && g.status === 'open' && closed;
  const value = (q: Question) => answers[q.id] ?? String(g.myAnswers?.[q.id] ?? '');
  const filled = g.questions.every(q => value(q) !== '');
  const typed = () => Object.fromEntries(g.questions.map(q => [q.id, q.type === 'number' ? Number(value(q)) : value(q)]));

  async function act(action: string, body: object = {}) {
    setBusy(true);
    setError(undefined);
    try {
      await api(`${path}/${action}`, { body });
      await game.refetch();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Body>{g.title}</Body>
      <Muted>{gameLine(g)} · pot {g.pot} chips · entry {g.entry_chips}{'\n'}Closes {new Date(g.closes_at).toLocaleString()}</Muted>
      {g.inviteCode ? (
        <Button secondary label={`SHARE INVITE CODE ${g.inviteCode}`} onPress={() => Share.share({ message: `Join my Immerzap game "${g.title}" with code ${g.inviteCode}` })} />
      ) : null}

      {entering || posting ? (
        <>
          {posting ? <Heading>Post the real result</Heading> : null}
          {g.questions.map(q => (
            <Card key={q.id} title={q.label}>
              {q.type === 'number' ? (
                <Field value={value(q)} onChangeText={t => setAnswers(a => ({ ...a, [q.id]: t }))} keyboardType="numeric" />
              ) : (
                <Wrap>{q.options?.map(o => <Chip key={o} label={o} on={value(q) === o} onPress={() => setAnswers(a => ({ ...a, [q.id]: o }))} />)}</Wrap>
              )}
            </Card>
          ))}
          {posting ? (
            <Button label="POST RESULT" busy={busy} disabled={!filled} onPress={() => act('resolve', { outcome: typed() })} />
          ) : (
            <Button label={g.joined ? 'UPDATE MY ENTRY' : 'JOIN'} busy={busy} disabled={!filled} onPress={() => act('enter', { answers: typed(), inviteCode: code ?? g.inviteCode })} />
          )}
        </>
      ) : g.joined ? (
        <Muted>You are in this game.</Muted>
      ) : null}

      {g.status === 'resolved' ? (
        <>
          <Muted>The result is posted. Winnings are paid after a 10 minute dispute window.</Muted>
          {g.joined ? <Button secondary label="DISPUTE RESULT" busy={busy} onPress={() => act('dispute')} /> : null}
          <Button label="PAY OUT" busy={busy} onPress={() => act('finalize')} />
        </>
      ) : null}
      <Problem error={error} />

      {g.results?.length ? <Heading>Results</Heading> : null}
      {g.results?.map(r => <PlayerName key={r.userId} userId={r.userId} name={r.name ?? 'Player'} after={`: ${r.score} points, won ${r.won} chips`} />)}
      {g.seedHash ? <Muted>Fair draw. Seed hash: {g.seedHash}{g.serverSeed ? `\nServer seed: ${g.serverSeed}` : ''}</Muted> : null}
    </>
  );
}

export default function GameScreen() {
  const { id, code } = useLocalSearchParams<{ id: string; code?: string }>();
  return (
    <Screen title="Game" demo>
      <SignedIn why="Sign in to play."><GameView id={id} code={code} /></SignedIn>
    </Screen>
  );
}
