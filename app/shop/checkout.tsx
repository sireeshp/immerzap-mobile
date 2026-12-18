/**
 * Delivery address, shipping and the total. Taking the card is not possible yet:
 * /commerce/checkout returns a Stripe client secret, not a payment page, so no order
 * is created from here.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Field, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { type Cart, useCart } from '@/shop/api';

interface Address { id: string; name: string; line1: string; line2?: string; city: string; state?: string; postal_code: string; country: string }
interface Shipping { id: string; label: string; price_minor: number; currency: string }

const FIELDS = [
  ['name', 'Full name'], ['line1', 'Address line 1'], ['line2', 'Address line 2 (optional)'], ['city', 'City'],
  ['state', 'State or county (optional)'], ['postal_code', 'Postcode'], ['country', 'Country code'], ['phone', 'Phone (optional)'],
] as const;

function AddressForm({ onSaved }: { onSaved: (id: string) => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api<Address>('/commerce/addresses', { body: Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim())) }),
    onSuccess: a => onSaved(a.id),
  });
  const complete = ['name', 'line1', 'city', 'postal_code', 'country'].every(k => form[k]?.trim());
  return (
    <>
      {FIELDS.map(([key, label]) => (
        <Field key={key} label={label} value={form[key] ?? ''} onChangeText={v => setForm({ ...form, [key]: v })} autoCapitalize={key === 'country' ? 'characters' : 'words'} />
      ))}
      <Problem error={save.error} />
      <Button secondary label="SAVE ADDRESS" disabled={!complete} busy={save.isPending} onPress={() => save.mutate()} />
    </>
  );
}

function Review() {
  const { promo: code } = useLocalSearchParams<{ promo?: string }>();
  const client = useQueryClient();
  const cart = useCart();
  const context = useQuery({ queryKey: ['checkout'], queryFn: () => api<{ addresses: Address[]; shipping_options: Shipping[] }>('/commerce/checkout/context') });
  const promo = useQuery({
    queryKey: ['promo', code, cart.data?.subtotal_minor_units],
    queryFn: () => api<Cart>('/commerce/cart/promo', { body: { code } }),
    enabled: !!code,
  });
  const [addressId, setAddressId] = useState('');
  const [shippingId, setShippingId] = useState('standard');
  const [adding, setAdding] = useState(false);
  useLeaveIfDisabled(cart.error, context.error);

  const addresses = context.data?.addresses ?? [];
  const address = addressId || addresses[0]?.id;
  const shipping = context.data?.shipping_options.find(o => o.id === shippingId);
  const discount = promo.data?.discount_minor_units ?? 0;

  return (
    <>
      {context.isLoading || cart.isLoading ? <Loading /> : null}
      <Problem error={cart.error ?? context.error ?? promo.error} />
      <Heading>Deliver to</Heading>
      {addresses.map(a => (
        <Card key={a.id} icon={a.id === address ? 'radio-button-checked' : 'radio-button-unchecked'} title={a.name} detail={[a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(', ')} onPress={() => setAddressId(a.id)} />
      ))}
      {adding || (context.data && !addresses.length) ? (
        <AddressForm onSaved={id => { setAdding(false); setAddressId(id); client.invalidateQueries({ queryKey: ['checkout'] }); }} />
      ) : (
        <Button secondary label="NEW ADDRESS" onPress={() => setAdding(true)} />
      )}
      <Heading>Shipping</Heading>
      {context.data?.shipping_options.map(o => (
        <Card key={o.id} icon={o.id === shippingId ? 'radio-button-checked' : 'radio-button-unchecked'} title={o.label} detail={money(o.price_minor, o.currency)} onPress={() => setShippingId(o.id)} />
      ))}
      {cart.data?.items.length && shipping ? (
        <>
          <Heading>Total</Heading>
          <Body>{`Items ${money(cart.data.subtotal_minor_units, cart.data.currency)}`}</Body>
          {discount ? <Body>{`Discount −${money(discount, cart.data.currency)}`}</Body> : null}
          <Body>{`Shipping ${money(shipping.price_minor, shipping.currency)}`}</Body>
          <Body>{money(cart.data.subtotal_minor_units - discount + shipping.price_minor, cart.data.currency)}</Body>
          <Button label="PAY" disabled onPress={() => undefined} />
          <Muted>Card payment isn’t available in the app yet. Your cart is saved.</Muted>
        </>
      ) : null}
    </>
  );
}

export default function CheckoutScreen() {
  return (
    <Screen title="Checkout">
      <SignedIn why="Sign in to check out."><Review /></SignedIn>
    </Screen>
  );
}
