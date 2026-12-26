/** Community knockout tournaments. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export interface Bracket { matchId: string; round: number; a: string | null; b: string | null; winner: string | null }
export interface Tournament {
  id: string; creatorId: string; title: string; game: string; status: 'open' | 'active' | 'complete';
  maxEntrants: number; entrants: string[]; bracket: Bracket[]; champion: string | null;
}

export default function TournamentsScreen() {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const [title, setTitle] = useState('');
  const [size, setSize] = useState(8);
  const list = useQuery({ queryKey: ['tournaments'], queryFn: () => api<{ items: Tournament[] }>('/tournaments') });
  const create = useMutation({
    mutationFn: () => api<Tournament>('/tournaments', { body: { title: title.trim(), maxEntrants: size } }),
    onSuccess: t => {
      setTitle('');
      client.invalidateQueries({ queryKey: ['tournaments'] });
      go(`/arena/tournaments/${encodeURIComponent(t.id)}`);
    },
  });

  return (
    <Screen title={tr('Tournaments')} list={{
      data: list.data?.items ?? [], key: t => t.id,
      render: t => <Card title={t.title} detail={`${t.status} · ${t.entrants.length}/${t.maxEntrants} players`} onPress={() => go(`/arena/tournaments/${encodeURIComponent(t.id)}`)} />,
    }}>
      <Muted>{tr('Free to join.')}</Muted>
      <Field label={tr('Start your own')} placeholder={tr('Tournament name')} value={title} onChangeText={setTitle} maxLength={80} />
      <Wrap>{[4, 8, 16, 32].map(n => <Chip key={n} label={`${n} players`} on={size === n} onPress={() => setSize(n)} />)}</Wrap>
      <Problem error={create.error} />
      <Button label={tr('CREATE TOURNAMENT')} busy={create.isPending} disabled={!title.trim()} onPress={() => requireSignIn(signedIn) && create.mutate()} />
      <Heading>{tr('All tournaments')}</Heading>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Muted>{tr('None yet.')}</Muted> : null}
    </Screen>
  );
}
