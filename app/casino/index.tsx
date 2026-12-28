import { useQuery } from '@tanstack/react-query';
import { AccessNotice } from '@/api/access';
import { api } from '@/api/http';
import type { Layout } from '@/play/Paytable';
import { PlaySafe } from '@/play/PlaySafe';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useKyc } from '@/kyc/status';
import { tr } from '@/i18n/tr';

export interface CasinoGame extends Layout { gameId: string; name: string; category: string; params: Record<string, string>; type: 'instant' | 'stateful'; minStake: number; maxStake: number }
export const useCasinoGames = () =>
  useQuery({ queryKey: ['casino'], queryFn: () => api<{ items: CasinoGame[]; simulated?: boolean; access?: { requiresAdult?: boolean; youMayPlay?: boolean; reason?: string | null } }>('/casino/games') });

export default function CasinoScreen() {
  const games = useCasinoGames();
  const kyc = useKyc();
  useLeaveIfDisabled(games.error);
  return (
    <Screen title={tr('Casino')} chips={games.data?.simulated} list={{
      data: games.data?.items ?? [], key: g => g.gameId,
      render: g => <Card title={g.name} detail={g.category} onPress={() => go(`/casino/${encodeURIComponent(g.gameId)}`)} />,
    }}>
      {games.data ? (
        <Muted>{games.data.simulated ? 'No real money.' : 'Real money, run by a licensed operator.'} {kyc.inProgress ? tr('Your verification is in progress. We will tell you when it is done.') : games.data.access ? (games.data.access.reason ?? '') : tr('You need to be a verified adult to play.')}</Muted>
      ) : null}
      <AccessNotice feature="casino" />
      <PlaySafe />
      <Card icon="groups" title={tr('Live tables')} detail={tr('One round, everyone at the table. Includes crash.')} onPress={() => go('/casino/live')} />
      <Card icon="history" title={tr('My rounds')} onPress={() => go('/casino/history')} />
      <Card icon="verified-user" title={tr('Fair play')} detail={tr('Check how results are made')} onPress={() => go('/casino/fair')} />
      <Card icon="health-and-safety" title={tr('Safer play')} detail={tr('Take a break or get support')} onPress={() => go('/wellbeing')} />
      {games.isLoading ? <Loading /> : null}
      <Problem error={games.error} />
    </Screen>
  );
}
