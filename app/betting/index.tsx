/** Matches to bet on, the balance, and the bet slip. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Button, Card, go, Heading, Loading, money, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { scoreLine, type Account, type Match } from '@/play/betting';
import { BetSlip } from '@/play/BetSlip';
import { useSession } from '@/state/session';

function Balance() {
  const client = useQueryClient();
  const account = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<Account>('/betting/account') });
  const topUp = useMutation({
    mutationFn: () => api('/betting/account/top-up', { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['betting', 'account'] }),
  });
  useLeaveIfDisabled(account.error);
  const data = account.data;
  return (
    <>
      <Problem error={account.error ?? topUp.error} />
      {account.error?.message === 'Age verification required' ? <Button secondary label="VERIFY MY AGE" onPress={() => go('/account/verify')} /> : null}
      {data ? <Body>Balance {money(data.balanceMinorUnits, data.currency)}</Body> : null}
      {data?.simulated ? <Button secondary label="REFILL DEMO CHIPS" busy={topUp.isPending} onPress={() => topUp.mutate()} /> : null}
      <Card icon="receipt-long" title="My bets" onPress={() => go('/betting/bets')} />
    </>
  );
}

export default function BettingScreen() {
  const { signedIn } = useSession();
  const matches = useQuery({
    queryKey: ['betting', 'matches'],
    queryFn: () => api<{ simulated?: boolean; mode: string; items: Match[] }>('/betting/matches'),
    refetchInterval: 10_000,
  });
  useLeaveIfDisabled(matches.error);
  const data = matches.data;

  return (
    <Screen title="Betting" demo={data?.simulated}>
      {data ? (
        <Muted>{data.mode === 'simulation' ? 'Demo chips and simulated play. No real money.' : 'Real money, run by a licensed operator. 18+ only.'}</Muted>
      ) : null}
      <Card icon="health-and-safety" title="Safer play" detail="Take a break or get support" onPress={() => go('/wellbeing')} />
      {signedIn ? <Balance /> : <Button secondary label="SIGN IN TO BET" onPress={() => go('/sign-in')} />}
      <BetSlip simulated={data?.simulated} />
      <Heading>Matches</Heading>
      {matches.isLoading ? <Loading /> : null}
      <Problem error={matches.error} />
      {data?.items.map(m => (
        <Card key={m.matchId} title={`${m.home} v ${m.away}`} detail={`${m.league} · ${scoreLine(m)}`} onPress={() => go(`/betting/${encodeURIComponent(m.matchId)}`)} />
      ))}
    </Screen>
  );
}
