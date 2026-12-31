/** This season's scores: all games, Game Night only, and the best rooms. */
import { useQuery } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { flatCatalog, type Catalog } from '@/shows/api';
import { tr } from '@/i18n/tr';

interface Row { rank: number; userId?: string; name?: string; points?: number; games?: number; roomId?: string; region?: string; score?: number }

const BOARDS = { all: '/game-shows/leaderboard?board=all', night: '/game-shows/leaderboard?board=night', rooms: '/game-shows/room-battle' };

export default function ShowLeaderboardScreen() {
  const { user } = useSession();
  const { gameId } = useRouteParams<{ gameId?: string }>();
  const [board, setBoard] = useState<keyof typeof BOARDS | 'touch' | 'vr' | 'game'>(gameId ? 'touch' : 'all');
  // Skill and 360 games are not equal on a phone and in a headset, so each is ranked apart.
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  const ranked = catalog.data?.items.filter(g => g.crossPlay === 'ranked_by_input') ?? [];
  const [chosen, setGame] = useState(gameId ?? '');
  const rooms = catalog.data?.items.filter(g => g.playAt === '/game-shows/rooms') ?? [];
  const byInput = board === 'touch' || board === 'vr';
  const picks = board === 'game' ? rooms : ranked;
  const game = picks.some(g => g.gameId === chosen) ? chosen : picks[0]?.gameId || '';
  const list = useQuery({
    queryKey: ['show-board', board, byInput || board === 'game' ? game : ''],
    queryFn: () => api<{ season?: string; items: Row[] }>(
      board === 'touch' || board === 'vr' ? `/game-shows/leaderboard?board=${board}&gameId=${encodeURIComponent(game)}`
        : board === 'game' ? `/game-shows/leaderboard?gameId=${encodeURIComponent(game)}` : BOARDS[board]),
    enabled: !(byInput || board === 'game') || !!game,
  });
  return (
    <Screen title={tr('Season leaderboard')} list={{
      data: list.data?.items ?? [], key: (r, i) => String(r.userId ?? r.roomId ?? i),
      render: r => (
        <Card
          title={`${r.rank}. ${board === 'rooms' ? `Room from ${r.region}` : r.name ?? 'Player'}${r.userId && r.userId === user?.userId ? ' (you)' : ''}`}
          detail={board === 'rooms' ? `${r.score} points` : `${r.points} points · ${r.games} games`} />
      ),
    }}>
      <Wrap>
        <Chip label={tr('All games')} on={board === 'all'} onPress={() => setBoard('all')} />
        <Chip label={tr('Game Night')} on={board === 'night'} onPress={() => setBoard('night')} />
        <Chip label={tr('One game')} on={board === 'game'} onPress={() => setBoard('game')} />
        <Chip label={tr('Room battle')} on={board === 'rooms'} onPress={() => setBoard('rooms')} />
        {ranked.length ? <Chip label={tr('On phones')} on={board === 'touch'} onPress={() => setBoard('touch')} /> : null}
        {ranked.length ? <Chip label={tr('In headsets')} on={board === 'vr'} onPress={() => setBoard('vr')} /> : null}
      </Wrap>
      {byInput || board === 'game' ? <Wrap>{picks.map(g => <Chip key={g.gameId} label={g.title} on={game === g.gameId} onPress={() => setGame(g.gameId)} />)}</Wrap> : null}
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Empty>{tr('No scores yet.')}</Empty> : null}
    </Screen>
  );
}
