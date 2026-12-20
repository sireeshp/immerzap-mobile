import { useQuery } from '@tanstack/react-query';
import { AccessNotice } from '@/api/access';
import { api } from '@/api/http';
import type { Layout } from '@/play/Paytable';
import { PlaySafe } from '@/play/PlaySafe';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';

export interface CasinoGame extends Layout { gameId: string; name: string; category: string; params: Record<string, string>; type: 'instant' | 'stateful'; minStake: number; maxStake: number }
export const useCasinoGames = () =>
  useQuery({ queryKey: ['casino'], queryFn: () => api<{ items: CasinoGame[]; simulated?: boolean }>('/casino/games') });

export default function CasinoScreen() {
  const games = useCasinoGames();
  useLeaveIfDisabled(games.error);
  return (
    <Screen title="Casino" chips={games.data?.simulated}>
      {games.data ? (
        <Muted>{games.data.simulated ? 'No real money.' : 'Real money, run by a licensed operator.'} You need to be a verified adult to play.</Muted>
      ) : null}
      <AccessNotice feature="casino" />
      <PlaySafe />
      <Card icon="groups" title="Live tables" detail="One round, everyone at the table. Includes crash." onPress={() => go('/casino/live')} />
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
