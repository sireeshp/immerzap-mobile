/** Wallet balance and history. Money is not added in the app. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Button, Card, Heading, Loading, money, Muted, Problem, Screen, SignedIn, Empty } from '@/components/ui';
import { usePages, when } from '@/social/api';

interface Entry { id: string; kind: string; asset?: string; amount_minor_units: number; currency?: string; description?: string; created_at: string }

function Wallet() {
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: () => api<{ balance_minor_units: number; ai_credits: number; currency: string }>('/wallet'), refetchOnMount: 'always' });
  const history = usePages<Entry>(['wallet-history'], '/wallet/transactions');

  return (
    <>
      {wallet.isLoading ? <Loading /> : null}
      <Problem error={wallet.error ?? history.error} />
      {wallet.data ? (
        <>
          <Body>Balance: {money(wallet.data.balance_minor_units, wallet.data.currency)}</Body>
          <Body>AI credits: {wallet.data.ai_credits}</Body>
          <Muted>Adding money is not sold in the app yet.</Muted>
        </>
      ) : null}
      <Heading>History</Heading>
      {history.data && !history.items.length ? <Empty>Nothing yet.</Empty> : null}
      {history.items.map(e => (
        <Card key={e.id} title={e.description || e.kind}
          detail={`${e.asset === 'ai_credits' ? `${e.amount_minor_units} credits` : money(e.amount_minor_units, e.currency)} · ${when(e.created_at)}`} />
      ))}
      {history.hasNextPage ? <Button secondary label="MORE" busy={history.isFetchingNextPage} onPress={() => history.fetchNextPage()} /> : null}
    </>
  );
}

export default function WalletScreen() {
  return (
    <Screen title="Wallet">
      <SignedIn why="Sign in to see your wallet."><Wallet /></SignedIn>
    </Screen>
  );
}
