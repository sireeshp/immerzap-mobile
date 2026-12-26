/** What you have played in game shows. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Empty, Loading, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { label } from '@/shows/api';
import { tr } from '@/i18n/tr';

interface Stats { played: number; won: number; points: number; games: { gameId: string; title?: string; played?: number; won?: number; points?: number }[] }

function Mine() {
  const stats = useQuery({ queryKey: ['my-show-stats'], queryFn: () => api<Stats>('/game-shows/me/stats') });
  const s = stats.data;
  return (
    <>
      {stats.isLoading ? <Loading /> : null}
      <Problem error={stats.error} />
      {s ? <Card title={`${s.points} points`} detail={`${s.played} played · ${s.won} won`} /> : null}
      {s && !s.games.length ? <Empty>{tr('Play a game and it shows here.')}</Empty> : null}
      {s ? <Windowed items={s.games} noun="games" render={g => <Card key={g.gameId} title={g.title ?? label(g.gameId)} detail={`${g.played ?? 0} played · ${g.won ?? 0} won · ${g.points ?? 0} points`} />} /> : null}
    </>
  );
}

export default function ShowStatsScreen() {
  return (
    <Screen title={tr('My game stats')}>
      <SignedIn why={tr('Sign in to see your scores.')}><Mine /></SignedIn>
    </Screen>
  );
}
