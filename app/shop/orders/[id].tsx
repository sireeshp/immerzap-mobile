/** One order: cancel it while unpaid, or ask to return it afterwards. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Field, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { confirm, day } from '@/shop/api';
import { tr } from '@/i18n/tr';

interface Line { id: string; title?: string; qty: number; total_price_minor: number; currency: string }
interface Order { id: string; status: string; total_minor_units: number; currency: string; created_at: string; lines: Line[] }

function Details() {
  const id = encodeURIComponent(useLocalSearchParams<{ id: string }>().id);
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const order = useQuery({
    queryKey: ['order', id],
    queryFn: () => api<Order>(`/commerce/orders/${id}`),
    // Payment happens in the browser; watch for it to arrive.
    refetchInterval: q => (q.state.data?.status === 'pending' ? 5_000 : false),
  });
  useEffect(() => {
    if (order.data?.status === 'paid') client.invalidateQueries({ queryKey: ['cart'] });
  }, [order.data?.status]);
  const cancel = useMutation({
    mutationFn: () => api(`/commerce/orders/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => Promise.all([order.refetch(), client.invalidateQueries({ queryKey: ['orders'] })]),
  });
  const ret = useMutation({
    mutationFn: () => api<{ id: string; status: string }>('/commerce/returns', {
      body: { order_id: order.data!.id, reason: reason.trim(), items: order.data!.lines.map(l => ({ line_id: l.id, qty: l.qty })) },
    }),
  });
  const o = order.data;

  return (
    <>
      {order.isLoading ? <Loading /> : null}
      <Problem error={order.error ?? cancel.error ?? ret.error} />
      {o ? (
        <>
          <Body>{`${money(o.total_minor_units, o.currency)} · ${o.status}`}</Body>
          <Muted>{`Order ${o.id} · ${day(o.created_at)}`}</Muted>
          {o.lines.map(l => <Card key={l.id} title={l.title || 'Item'} detail={`${l.qty} × · ${money(l.total_price_minor, l.currency)}`} />)}
          {o.status === 'pending' ? <Muted>{tr('Not paid yet. If you have just paid, this updates shortly.')}</Muted> : null}
          {o.status === 'pending' ? (
            <Button secondary label={tr('CANCEL ORDER')} busy={cancel.isPending} onPress={() => confirm('Cancel this order?', 'This cannot be undone.', () => cancel.mutate())} />
          ) : null}
          {o.status !== 'pending' && o.status !== 'cancelled' ? (
            ret.data ? <Body>{`Return requested. Reference ${ret.data.id}`}</Body> : (
              <>
                <Field label={tr('Why are you returning it?')} value={reason} onChangeText={setReason} multiline />
                <Button secondary label={tr('REQUEST RETURN')} disabled={!reason.trim()} busy={ret.isPending} onPress={() => ret.mutate()} />
              </>
            )
          ) : null}
        </>
      ) : null}
    </>
  );
}

export default function OrderScreen() {
  return (
    <Screen title={tr('Order')}>
      <SignedIn why={tr('Sign in to see your order.')}><Details /></SignedIn>
    </Screen>
  );
}
