/** This season's scores: all games, Game Night only, and the best rooms. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, Loading, Problem, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { flatCatalog, type Catalog } from '@/shows/api';

interface Row { rank: number; userId?: string; name?: string; points?: number; games?: number; roomId?: string; region?: string; score?: number }

const BOARDS = { all: '/game-shows/leaderboard?board=all', night: '/game-shows/leaderboard?board=night', rooms: '/game-shows/room-battle' };

export default function ShowLeaderboardScreen() {
  const { user } = useSession();
  const { gameId } = useLocalSearchParams<{ gameId?: string }>();
  const [board, setBoard] = useState<keyof typeof BOARDS | 'touch' | 'vr'>(gameId ? 'touch' : 'all');
  // Skill and 360 games are not equal on a phone and in a headset, so each is ranked apart.
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  const ranked = catalog.data?.items.filter(g => g.crossPlay === 'ranked_by_input') ?? [];
  const [chosen, setGame] = useState(gameId ?? '');
  const game = chosen || ranked[0]?.gameId || '';
  const byInput = board === 'touch' || board === 'vr';
  const list = useQuery({
    queryKey: ['show-board', board, byInput ? game : ''],
    queryFn: () => api<{ season?: string; items: Row[] }>(board === 'touch' || board === 'vr' ? `/game-shows/leaderboard?board=${board}&gameId=${encodeURIComponent(game)}` : BOARDS[board]),
    enabled: !byInput || !!game,
  });
  return (
    <Screen title="Season leaderboard">
      <Wrap>
        <Chip label="All games" on={board === 'all'} onPress={() => setBoard('all')} />
        <Chip label="Game Night" on={board === 'night'} onPress={() => setBoard('night')} />
        <Chip label="Room battle" on={board === 'rooms'} onPress={() => setBoard('rooms')} />
        {ranked.length ? <Chip label="On phones" on={board === 'touch'} onPress={() => setBoard('touch')} /> : null}
        {ranked.length ? <Chip label="In headsets" on={board === 'vr'} onPress={() => setBoard('vr')} /> : null}
      </Wrap>
      {byInput ? <Wrap>{ranked.map(g => <Chip key={g.gameId} label={g.title} on={game === g.gameId} onPress={() => setGame(g.gameId)} />)}</Wrap> : null}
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
