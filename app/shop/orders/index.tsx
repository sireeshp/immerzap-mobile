/** Your orders. */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/api/http';
import { useSession } from '@/state/session';
import { Card, go, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { day } from '@/shop/api';
import { tr } from '@/i18n/tr';

interface Order { id: string; status: string; total_minor_units: number; currency: string; created_at: string }

export default function OrdersScreen() {
  const { signedIn } = useSession();
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api<{ items: Order[] }>('/commerce/orders'), enabled: signedIn });
  const sorted = useMemo(() => [...(orders.data?.items ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [orders.data]);
  return (
    <Screen
      title={tr('Orders')}
      list={{
        data: signedIn ? sorted : [],
        key: o => o.id,
        render: o => <Card title={money(o.total_minor_units, o.currency)} detail={`${o.status} · ${day(o.created_at)}`} onPress={() => go(`/shop/orders/${encodeURIComponent(o.id)}`)} />,
      }}
    >
      <SignedIn why={tr('Sign in to see your orders.')}>
        {orders.isLoading ? <Loading /> : null}
        <Problem error={orders.error} />
        {orders.data && !orders.data.items.length ? <Muted>{tr('No orders yet.')}</Muted> : null}
      </SignedIn>
    </Screen>
  );
}
