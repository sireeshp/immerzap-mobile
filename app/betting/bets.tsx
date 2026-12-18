/** My bets, with cash out. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import type { Bet } from '@/play/betting';

function Bets() {
  const client = useQueryClient();
  const bets = useQuery({
    queryKey: ['betting', 'bets'],
    queryFn: () => api<{ items: Bet[] }>('/betting/bets'),
    refetchInterval: 10_000,
  });
  const cashOut = useMutation({
    mutationFn: (id: string) => api(`/betting/bets/${encodeURIComponent(id)}/cashout`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['betting'] }),
  });
  useLeaveIfDisabled(bets.error, cashOut.error);

  // The offer moves with the odds; the server pays the value at the moment it accepts.
  const ask = (b: Bet) => Alert.alert('Cash out?', `About ${money(b.cashOutMinorUnits!, b.currency)}. The final amount can differ.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Cash out', onPress: () => cashOut.mutate(b.betId) },
  ]);

  return (
    <>
      {bets.isLoading ? <Loading /> : null}
      <Problem error={bets.error ?? cashOut.error} />
      {bets.data && !bets.data.items.length ? <Muted>No bets yet.</Muted> : null}
      {bets.data?.items.map(b => (
        <Card key={b.betId} title={`${b.status.replace('_', ' ').toUpperCase()} · ${money(b.stakeMinorUnits, b.currency)} @ ${b.odds}`}>
          {b.selections.map(s => <Body key={s.selectionId}>{s.match}: {s.label} ({s.market}, {s.status})</Body>)}
          <Muted>
            {b.status === 'open'
              ? `Potential return ${money(b.potentialReturnMinorUnits, b.currency)}`
              : `Returned ${money(b.returnMinorUnits, b.currency)}`}
          </Muted>
          {b.cashOutMinorUnits ? (
            <Button secondary label={`CASH OUT ${money(b.cashOutMinorUnits, b.currency)}`} busy={cashOut.isPending} onPress={() => ask(b)} />
          ) : null}
        </Card>
      ))}
    </>
  );
}

export default function BetsScreen() {
  return (
    <Screen title="My bets">
      <SignedIn why="Sign in to see your bets."><Bets /></SignedIn>
    </Screen>
  );
}
