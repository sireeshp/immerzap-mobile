/** The games you have made. */
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Empty, go, Loading, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { api } from '@/api/http';
import { enc } from '@/social/api';
import type { UserGame } from '@/shows/builder';
import { tr } from '@/i18n/tr';

function Mine() {
  const games = useQuery({ queryKey: ['my-games'], queryFn: () => api<{ items: UserGame[] }>('/game-shows/my-games') });
  return (
    <>
      <Button label={tr('MAKE A GAME')} onPress={() => go('/shows/create')} />
      {games.isLoading ? <Loading /> : null}
      <Problem error={games.error} />
      {games.data && !games.data.items.length ? <Empty>{tr('You have not made a game yet.')}</Empty> : null}
      {games.data ? <Windowed items={games.data.items} noun="games" render={g => (
        <Card key={g.gameId} title={g.title} onPress={() => go(`/shows/create?gameId=${enc(g.gameId)}`)}
          detail={[`${g.itemCount} items`, `${g.plays} plays`, g.visibility === 'public' ? (g.listed === false ? 'Waiting for a check' : 'Public') : 'Private'].join(' · ')} />
      )} /> : null}
    </>
  );
}

export default function MyGamesScreen() {
  return (
    <Screen title={tr('My games')}>
      <SignedIn why={tr('Sign in to see the games you made.')}><Mine /></SignedIn>
    </Screen>
  );
}
