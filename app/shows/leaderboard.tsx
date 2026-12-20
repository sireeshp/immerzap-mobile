/** This season's scores: all games, Game Night only, and the best rooms. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';

interface Row { rank: number; userId?: string; name?: string; points?: number; games?: number; roomId?: string; region?: string; score?: number }

const BOARDS = { all: '/game-shows/leaderboard?board=all', night: '/game-shows/leaderboard?board=night', rooms: '/game-shows/room-battle' };

export default function ShowLeaderboardScreen() {
  const { user } = useSession();
  const [board, setBoard] = useState<keyof typeof BOARDS>('all');
  const list = useQuery({ queryKey: ['show-board', board], queryFn: () => api<{ season?: string; items: Row[] }>(BOARDS[board]) });
  return (
    <Screen title="Season leaderboard">
      <Wrap>
        <Chip label="All games" on={board === 'all'} onPress={() => setBoard('all')} />
        <Chip label="Game Night" on={board === 'night'} onPress={() => setBoard('night')} />
        <Chip label="Room battle" on={board === 'rooms'} onPress={() => setBoard('rooms')} />
      </Wrap>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Empty>No scores yet.</Empty> : null}
      {list.data?.items.map(r => (
        <Card key={r.userId ?? r.roomId}
          title={`${r.rank}. ${board === 'rooms' ? `Room from ${r.region}` : r.name ?? 'Player'}${r.userId && r.userId === user?.userId ? ' (you)' : ''}`}
          detail={board === 'rooms' ? `${r.score} points` : `${r.points} points · ${r.games} games`} />
      ))}
    </Screen>
  );
}
