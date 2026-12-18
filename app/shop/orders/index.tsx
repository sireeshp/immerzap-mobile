/** Your orders. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, go, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { day } from '@/shop/api';

interface Order { id: string; status: string; total_minor_units: number; currency: string; created_at: string }

function List() {
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api<{ items: Order[] }>('/commerce/orders') });
  return (
    <>
      {orders.isLoading ? <Loading /> : null}
      <Problem error={orders.error} />
      {orders.data && !orders.data.items.length ? <Muted>No orders yet.</Muted> : null}
      {[...(orders.data?.items ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(o => (
        <Card key={o.id} title={money(o.total_minor_units, o.currency)} detail={`${o.status} · ${day(o.created_at)}`} onPress={() => go(`/shop/orders/${encodeURIComponent(o.id)}`)} />
      ))}
    </>
  );
}

export default function OrdersScreen() {
  return (
    <Screen title="Orders">
      <SignedIn why="Sign in to see your orders."><List /></SignedIn>
    </Screen>
  );
}
