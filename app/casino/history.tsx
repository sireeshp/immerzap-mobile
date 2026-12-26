/** The last rounds played. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { useCasinoGames } from './index';
import { tr } from '@/i18n/tr';

interface Past { roundId: string; gameId: string; status: string; stakeMinorUnits: number; returnMinorUnits: number; placedAt?: string; fair?: { nonce: number } }

function History() {
  const games = useCasinoGames();
  const rounds = useQuery({ queryKey: ['casino', 'rounds'], queryFn: () => api<{ items: Past[] }>('/casino/rounds'), gcTime: 0 });
  useLeaveIfDisabled(rounds.error);
  const unit = games.data?.simulated ? 'chips' : '';
  return (
    <>
      {rounds.isLoading ? <Loading /> : null}
      <Problem error={rounds.error} />
      {rounds.data && !rounds.data.items.length ? <Muted>{tr('No rounds yet.')}</Muted> : null}
      {rounds.data ? <Windowed items={rounds.data.items} noun="rounds" render={r => (
        <Card
          key={r.roundId}
          title={games.data?.items.find(g => g.gameId === r.gameId)?.name ?? r.gameId}
          detail={[
            `Stake ${money(r.stakeMinorUnits, unit)}`,
            r.status === 'open' ? 'unfinished' : `returned ${money(r.returnMinorUnits, unit)}`,
            r.placedAt ? new Date(r.placedAt).toLocaleString() : null,
            r.fair ? `nonce ${r.fair.nonce}` : null,
          ].filter(Boolean).join(' · ')}
        />
      )} /> : null}
    </>
  );
}

export default function HistoryScreen() {
  return (
    <Screen title={tr('My rounds')}>
      <SignedIn why={tr('Sign in to see your rounds.')}><History /></SignedIn>
    </Screen>
  );
}
