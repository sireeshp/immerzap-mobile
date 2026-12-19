import { useQuery } from '@tanstack/react-query';
import { AccessNotice } from '@/api/access';
import { api } from '@/api/http';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';

export interface CasinoGame { gameId: string; name: string; category: string; params: Record<string, string>; type: 'instant' | 'stateful'; minStake: number; maxStake: number }
export const useCasinoGames = () =>
  useQuery({ queryKey: ['casino'], queryFn: () => api<{ items: CasinoGame[]; simulated?: boolean }>('/casino/games') });

export default function CasinoScreen() {
  const games = useCasinoGames();
  useLeaveIfDisabled(games.error);
  return (
    <Screen title="Casino" demo={games.data?.simulated}>
      {games.data ? (
        <Muted>{games.data.simulated ? 'Demo chips only.' : 'Real money, run by a licensed operator.'} You need to be a verified adult to play.</Muted>
      ) : null}
      <AccessNotice feature="casino" />
      <Card icon="history" title="My rounds" onPress={() => go('/casino/history')} />
      <Card icon="verified-user" title="Fair play" detail="Check how results are made" onPress={() => go('/casino/fair')} />
      <Card icon="health-and-safety" title="Safer play" detail="Take a break or get support" onPress={() => go('/wellbeing')} />
      {games.isLoading ? <Loading /> : null}
      <Problem error={games.error} />
      {games.data?.items.map(g => (
        <Card key={g.gameId} title={g.name} detail={g.category} onPress={() => go(`/casino/${encodeURIComponent(g.gameId)}`)} />
      ))}
    </Screen>
  );
}
