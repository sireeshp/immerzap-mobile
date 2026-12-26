/** Rooms anyone may join, and games other people made. */
import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Heading, Loading, Problem, requireSignIn, Screen, Windowed, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Report } from '@/social/Report';
import type { Room } from '@/shows/api';
import { useBuilder, type UserGame } from '@/shows/builder';
import { tr } from '@/i18n/tr';

interface OpenRoom { roomId: string; code: string; title: string; host: string | { name?: string }; status: string; playerCount: number; maxPlayers: number }

export default function CommunityScreen() {
  const { signedIn } = useSession();
  const [format, setFormat] = useState('');
  const rooms = useQuery({ queryKey: ['public-rooms'], queryFn: () => api<{ items: OpenRoom[] }>('/game-shows/rooms'), refetchInterval: 10_000 });
  const games = useQuery({ queryKey: ['community-games'], queryFn: () => api<{ items: UserGame[] }>('/game-shows/community'), enabled: signedIn, retry: false });
  const act = useAct('public-rooms');
  const builder = useBuilder();
  const open = (path: string, body: object) => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>(path, { body });
    router.push(`/shows/room/${enc(room.roomId)}` as Href);
  });
  const formats = [...new Set(games.data?.items.map(g => g.templateId))];
  const shown = games.data?.items.filter(g => !format || g.templateId === format);

  return (
    <Screen title={tr('Play with others')} list={{
      data: shown ?? [], key: g => g.gameId,
      render: g => (
        <Card title={g.title} detail={`${g.description ? `${g.description}\n` : ''}by ${g.creator.name} · ${g.itemCount} items · ${g.plays} plays`}>
          <Button label={`HOST ${g.title}`} busy={act.isPending} onPress={() => open('/game-shows/rooms', { gameId: g.gameId, public: false, bots: 0 })} />
          {!g.mine ? <Report path={`/game-shows/community/${enc(g.gameId)}/report`} what="game" reasons={builder.data?.reportReasons} /> : null}
        </Card>
      ),
    }}>
      <Problem error={act.error} />
      <Heading>{tr('Open rooms')}</Heading>
      {rooms.isLoading ? <Loading /> : null}
      <Problem error={rooms.error} />
      {rooms.data && !rooms.data.items.length ? <Empty>{tr('No public rooms right now.')}</Empty> : null}
      {rooms.data ? <Windowed items={rooms.data.items} noun="rooms" render={r => (
        <Card key={r.roomId} title={r.title} detail={`${typeof r.host === 'string' ? r.host : r.host?.name ?? 'Player'} · ${r.playerCount}/${r.maxPlayers} · ${r.status}`}>
          {r.status === 'lobby' && r.playerCount < r.maxPlayers
            ? <Button label={`JOIN ${r.title}`} busy={act.isPending} onPress={() => open(`/game-shows/rooms/${enc(r.roomId)}/join`, {})} />
            : null}
          <Button secondary label={`WATCH ${r.title}`} busy={act.isPending} onPress={() => open(`/game-shows/rooms/${enc(r.roomId)}/join`, { spectate: true })} />
        </Card>
      )} /> : null}

      <Heading>{tr('Games people made')}</Heading>
      {formats.length > 1 ? (
        <Wrap>
          <Chip label={tr('All')} on={!format} onPress={() => setFormat('')} />
          {formats.map(f => <Chip key={f} label={f.replace(/_/g, ' ')} on={format === f} onPress={() => setFormat(f)} />)}
        </Wrap>
      ) : null}
      {!signedIn ? <Button secondary label={tr('SIGN IN TO SEE THEM')} onPress={() => requireSignIn(false)} /> : null}
      <Problem error={games.error} />
      {shown && !shown.length ? <Empty>{tr('No games shared yet.')}</Empty> : null}
    </Screen>
  );
}
