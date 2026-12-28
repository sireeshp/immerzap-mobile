/** Game shows: Game Night, joining a room, every room game, and the games with their own screens. */
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';
import { useBuilder } from '@/shows/builder';
import { flat, flatCatalog, label, pathFor, type Catalog, type Night, type Room } from '@/shows/api';
import { ResumeGame } from '@/shows/resume';
import { tr } from '@/i18n/tr';

const STATE = { upcoming: 'Upcoming', playing: 'On now', break: 'Break', finished: 'Over', cancelled: 'Cancelled' };

export default function ShowsScreen() {
  const { signedIn } = useSession();
  const [code, setCode] = useState('');
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  const nights = useQuery({ queryKey: ['nights'], queryFn: () => api<{ items: Night[] }>('/game-shows/nights'), refetchInterval: 30_000 });
  const act = useAct();
  const builder = useBuilder();
  const playing = useQuery({ queryKey: ['show-stats'], queryFn: () => api<{ players: number; games: Record<string, { players: number }> }>('/game-shows/stats'), refetchInterval: 30_000, retry: false });
  const now = (gameId: string) => { const n = playing.data?.games?.[gameId]?.players; return n ? ` · ${n} playing now` : ''; };
  useLeaveIfDisabled(catalog.error);

  const enter = (path: string, body: object = {}, night?: string) => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>(path, { body });
    router.push(`/shows/room/${enc(room.roomId)}${night ? `?night=${enc(night)}` : ''}` as never);
  });
  const games = (catalog.data?.items ?? []).filter(g => g.available && g.playAt === '/game-shows/rooms');
  const families = [...new Set(games.map(g => g.family))];
  // Casino, betting, friends' games and fantasy have their own screens.
  const elsewhere = (catalog.data?.items ?? []).filter(g => g.available && g.playAt !== '/game-shows/rooms');

  // Headings and cards in one flat list so only the rows near the viewport are drawn.
  const rows: { key: string; node: ReactNode }[] = [
    ...families.flatMap(f => [
      { key: `h-${f}`, node: <Heading>{games.find(g => g.family === f)?.familyLabel ?? label(f)}</Heading> },
      ...games.filter(g => g.family === f).map(g => ({
        key: g.gameId,
        node: (
          <Card title={g.title} onPress={() => go(`/shows/${enc(g.gameId)}`)}
            detail={g.tagline && !g.touchEdition && g.minimumAge < 18 ? `${g.tagline.split(' · ').slice(-1)[0]} · ${g.durationMinutes} ${tr('min')}${now(g.gameId)}` : `${g.touchEdition ? 'Touch Edition · ' : ''}${g.minPlayers}-${g.maxPlayers} players · about ${g.durationMinutes} min${g.minimumAge >= 18 ? ' · 18+' : ''}${now(g.gameId)}`} />
        ),
      })),
    ]),
    ...(elsewhere.length ? [{ key: 'h-more', node: <Heading>{tr('More games')}</Heading> }] : []),
    ...elsewhere.map(g => ({ key: `e-${g.gameId}`, node: <Card title={g.title} detail={label(g.family)} onPress={() => go(pathFor(g.gameId, g.playAt))} /> })),
  ];

  return (
    <Screen title={tr('Game shows')} list={{ data: rows, key: r => r.key, render: r => r.node }}>
      <Problem error={act.error} />
      {signedIn ? <ResumeGame /> : null}
      {signedIn ? <Card icon="emoji-events" title={tr('My games')} detail={tr('Ranks, leagues, results, collection and the daily challenge')} onPress={() => go('/shows/results')} /> : null}
      {nights.data?.items.map(n => (
        <Card key={n.nightId} icon="nightlife" title={n.title}
          detail={`${STATE[n.state]} · ${when(n.startsAt)} · with ${n.host.name}${n.sponsor.name ? ` · ${n.sponsor.name}` : ''}\n${n.segments.map(s => flat(s).title).join(' → ')}`}>
          <Button label={tr('JOIN THE SHOW')} busy={act.isPending} onPress={() => enter(`/game-shows/nights/${enc(n.nightId)}/join`, {}, n.nightId)} />
        </Card>
      ))}
      {nights.data?.items.length ? <Muted>{tr('Doors open ten minutes before a show.')}</Muted> : null}
      <Field label={tr('Join a room with its code')} value={code} onChangeText={t => setCode(t.toUpperCase())} autoCapitalize="characters" maxLength={6} />
      <Button secondary label={tr('JOIN')} disabled={code.trim().length !== 6} busy={act.isPending} onPress={() => enter(`/game-shows/rooms/${enc(code.trim())}/join`)} />
      {builder.data ? <Button label={tr('MAKE YOUR OWN GAME')} onPress={() => go('/shows/create')} /> : null}
      {builder.data ? <Button secondary label={tr('MY GAMES')} onPress={() => go('/shows/mine')} /> : null}
      <Button secondary label={tr('OPEN ROOMS AND SHARED GAMES')} onPress={() => go('/shows/community')} />
      {signedIn ? <Button secondary label={tr('MY STATS')} onPress={() => go('/shows/stats')} /> : null}
      {playing.data?.players ? <Muted>{`${playing.data.players} playing now`}</Muted> : null}
      <Button secondary label={tr('SEASON LEADERBOARD')} onPress={() => go('/shows/leaderboard')} />
      {catalog.isLoading ? <Loading /> : null}
      <Problem error={catalog.error} />
    </Screen>
  );
}
