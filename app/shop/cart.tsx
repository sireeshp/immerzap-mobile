/** Your cart, with quantities and a promo code. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { type Cart, useCart } from '@/shop/api';

function Contents() {
  const client = useQueryClient();
  const cart = useCart();
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState<Cart>();
  const change = useMutation({
    mutationFn: ({ id, qty }: { id: string; qty: number }) =>
      api(`/commerce/cart/items/${encodeURIComponent(id)}`, qty ? { body: { qty } } : { method: 'DELETE' }),
    onSuccess: () => { setPromo(undefined); return client.invalidateQueries({ queryKey: ['cart'] }); },
  });
  const apply = useMutation({
    mutationFn: () => api<Cart>('/commerce/cart/promo', { body: { code: code.trim() } }),
    onSuccess: setPromo,
  });
  useLeaveIfDisabled(cart.error);
  const data = cart.data;

  return (
    <>
      {cart.isLoading ? <Loading /> : null}
      <Problem error={cart.error ?? change.error ?? apply.error} />
      {data && !data.items.length ? <Muted>Your cart is empty.</Muted> : null}
      {data?.items.map(i => (
        <Card key={i.id} title={i.title || 'Item'} detail={`${money(i.unit_price_minor, i.currency)} each`}>
          <Wrap>
            <Chip label="−" disabled={change.isPending || i.qty <= 1} onPress={() => change.mutate({ id: i.id, qty: i.qty - 1 })} />
            <Body>{i.qty}</Body>
            <Chip label="+" disabled={change.isPending} onPress={() => change.mutate({ id: i.id, qty: i.qty + 1 })} />
            <Chip label="Remove" disabled={change.isPending} onPress={() => change.mutate({ id: i.id, qty: 0 })} />
          </Wrap>
        </Card>
      ))}
      {data?.items.length ? (
        <>
          <Field label="Promo code" value={code} onChangeText={setCode} autoCapitalize="characters" />
          <Button secondary label="APPLY CODE" disabled={!code.trim()} busy={apply.isPending} onPress={() => apply.mutate()} />
          {promo?.promo_error ? <Muted>{promo.promo_error}</Muted> : null}
          {promo?.discount_minor_units ? <Body>{`${promo.promo_code}: −${money(promo.discount_minor_units, promo.currency)}`}</Body> : null}
          <Body>{`Subtotal ${money(data.subtotal_minor_units, data.currency)}`}</Body>
          <Button label="CHECKOUT" onPress={() => go(`/shop/checkout${promo?.promo_code ? `?promo=${encodeURIComponent(promo.promo_code)}` : ''}`)} />
        </>
      ) : null}
    </>
  );
}

export default function CartScreen() {
  return (
    <Screen title="Cart">
      <SignedIn why="Sign in to see your cart."><Contents /></SignedIn>
    </Screen>
  );
}
