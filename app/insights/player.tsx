/** Look up a player by name. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Field, Problem, Screen, SignedIn } from '@/components/ui';
import { PlayerCard, type Player } from '@/play/PlayerCard';

function Search() {
  const [name, setName] = useState('');
  const find = useMutation({ mutationFn: () => api<Player>(`/players?name=${encodeURIComponent(name.trim())}`) });
  return (
    <>
      <Field label="Player name" value={name} onChangeText={setName} maxLength={80} />
      <Button label="FIND" busy={find.isPending} disabled={name.trim().length < 2} onPress={() => find.mutate()} />
      <Problem error={find.error} />
      {find.data ? <PlayerCard player={find.data} /> : null}
    </>
  );
}

export default function PlayerScreen() {
  return (
    <Screen title="Player cards">
      <SignedIn why="Sign in to look up players."><Search /></SignedIn>
    </Screen>
  );
}
