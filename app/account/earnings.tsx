/** Money other people or prizes have paid you. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Card, Empty, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { when } from '@/social/api';

const SOURCES: Record<string, string> = { tips: 'Tips', game_prizes: 'Game prizes', collectable_sales: 'Collectable sales', bookings: 'Bookings' };

interface Earnings {
  currency?: string; totalMinor: number; bySource: Record<string, number>;
  items: { id: string; source: string; amountMinor: number; currency?: string; description?: string; createdAt?: string }[];
}

function Earned() {
  const earnings = useQuery({ queryKey: ['earnings'], queryFn: () => api<Earnings>('/me/earnings') });
  const e = earnings.data;
  return (
    <>
      {earnings.isLoading ? <Loading /> : null}
      <Problem error={earnings.error} />
      {e ? (
        <>
          <Body>{`Total ${money(e.totalMinor, e.currency || 'USD')}`}</Body>
          {Object.entries(e.bySource).map(([source, amount]) => <Muted key={source}>{`${SOURCES[source] ?? source}: ${money(amount, e.currency || 'USD')}`}</Muted>)}
          <Card icon="account-balance-wallet" title="Wallet" detail="Earnings are paid into it" onPress={() => go('/people/wallet')} />
          <Heading>Latest</Heading>
          {!e.items.length ? <Empty>Nothing yet.</Empty> : null}
          {e.items.map(i => (
            <Card key={i.id} title={i.description || SOURCES[i.source] || i.source} detail={[money(i.amountMinor, i.currency || 'USD'), when(i.createdAt)].filter(Boolean).join(' · ')} />
          ))}
        </>
      ) : null}
    </>
  );
}

export default function EarningsScreen() {
  return (
    <Screen title="Earnings">
      <SignedIn why="Sign in to see your earnings."><Earned /></SignedIn>
    </Screen>
  );
}
