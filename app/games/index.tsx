/** Games friends make for each other. Play chips only. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Loading, Problem, Screen, SignedIn, Windowed, useLeaveIfDisabled, Empty } from '@/components/ui';
import { tr } from '@/i18n/tr';

export interface Game {
  challengeId: string; title: string; type: 'prediction' | 'quiz' | 'draw'; status: string;
  players: number; pot: number; closes_at: string; entry_chips: number; inviteCode?: string;
}

export const gameLine = (g: Game) =>
  `${g.type} · ${g.status === 'open' && new Date(g.closes_at) < new Date() ? 'closed' : g.status} · ${g.players} playing`;

function Games() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const mine = useQuery({ queryKey: ['games'], queryFn: () => api<{ items: Game[] }>('/games/mine') });
  useLeaveIfDisabled(mine.error, error);

  async function join() {
    setBusy(true);
    setError(undefined);
    try {
      const game = await api<Game>(`/games/code/${encodeURIComponent(code.trim())}`);
      go(`/games/${encodeURIComponent(game.challengeId)}?code=${encodeURIComponent(code.trim())}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button label={tr('CREATE A GAME')} onPress={() => go('/games/create')} />
      <Field label={tr('Join with an invite code')} value={code} onChangeText={setCode} autoCapitalize="none" />
      <Button secondary label={tr('FIND GAME')} busy={busy} disabled={!code.trim()} onPress={join} />
      <Problem error={error ?? mine.error} />
      <Heading>{tr('My games')}</Heading>
      {mine.isLoading ? <Loading /> : null}
      {mine.data && !mine.data.items.length ? <Empty screenId="screen_my_games">{tr('Nothing yet.')}</Empty> : null}
      {mine.data ? <Windowed items={mine.data.items} noun="games" render={g => (
        <Card key={g.challengeId} title={g.title} detail={gameLine(g)} onPress={() => go(`/games/${encodeURIComponent(g.challengeId)}`)} />
      )} /> : null}
    </>
  );
}

export default function GamesScreen() {
  return (
    <Screen title={tr('Friends\' games')} chips>
      <SignedIn why={tr('Sign in to create and join games.')}><Games /></SignedIn>
    </Screen>
  );
}
