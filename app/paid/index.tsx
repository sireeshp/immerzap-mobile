/** Paid-entry games: real money from the wallet. The server decides who sees them. */
import { useQuery } from '@tanstack/react-query';
import { AccessNotice, useAccess } from '@/api/access';
import { api } from '@/api/http';
import { Card, go, Heading, Loading, money, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';
import type { Question } from '@/play/Questions';
import { tr } from '@/i18n/tr';

export interface PaidGame {
  gameId: string; title: string; matchId?: string | null; questions: Question[];
  entryFeeMinorUnits: number; currency: string; prizeMinorUnits: number; platformFeePercent: number;
  players: number; maxPlayers: number; minPlayers: number; closesAt: string; status: string;
  myAnswers?: Record<string, string | number>; score?: number; wonMinorUnits?: number; refunded?: boolean;
}

export const useMyPaidGames = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['paid-games', 'mine'], queryFn: () => api<{ items: PaidGame[] }>('/me/paid-games'), enabled: signedIn });
};

const open = (g: PaidGame) => go(`/paid/${enc(g.gameId)}`);
const line = (g: PaidGame) => `Entry ${money(g.entryFeeMinorUnits, g.currency)} · prize ${money(g.prizeMinorUnits, g.currency)} · ${g.players} playing`;

export default function PaidGamesScreen() {
  // Hidden where not offered, but entries already made stay visible.
  const show = useAccess().paid_games?.show;
  const games = useQuery({ queryKey: ['paid-games'], queryFn: () => api<{ items: PaidGame[] }>('/paid-games'), enabled: show === true });
  const mine = useMyPaidGames();
  useLeaveIfDisabled(games.error);

  return (
    <Screen title={tr('Paid games')}>
      <AccessNotice feature="paid_games" />
      {show ? (
        <>
          {games.isLoading ? <Loading /> : null}
          <Problem error={games.error} />
          {games.data && !games.data.items.length ? <Muted>{tr('No games open right now.')}</Muted> : null}
          {games.data?.items.map(g => <Card key={g.gameId} title={g.title} detail={line(g)} onPress={() => open(g)} />)}
        </>
      ) : null}
      {mine.data?.items.length ? <Heading>{tr('My entries')}</Heading> : null}
      <Problem error={mine.error} />
      {mine.data?.items.map(g => (
        <Card key={g.gameId} title={g.title} onPress={() => open(g)}
          detail={g.refunded ? 'Refunded' : g.wonMinorUnits ? `You won ${money(g.wonMinorUnits, g.currency)}` : `${g.status} · ${g.score ?? 0} points`} />
      ))}
    </Screen>
  );
}
