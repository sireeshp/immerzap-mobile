/** One collectable. Owners can list or send it; others can buy, bid or offer where card payment is allowed. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useDigitalCheckout } from '@/api/access';
import { api, type Request } from '@/api/http';
import { Body, Button, Field, Heading, leave, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { confirm, openPayment } from '@/shop/api';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import type { Nft } from '.';
import { tr } from '@/i18n/tr';

export default function CollectableScreen() {
  const raw = useLocalSearchParams<{ id: string }>().id;
  const id = encodeURIComponent(raw);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [price, setPrice] = useState('');
  const [to, setTo] = useState<Person>();
  const item = useQuery({ queryKey: ['nft', raw], queryFn: () => api<Nft>(`/nft/${id}`) });
  const holdings = useQuery({ queryKey: ['nft-holdings'], queryFn: () => api<{ items: Nft[] }>('/nft/holdings/me'), enabled: signedIn });
  const act = useMutation({
    mutationFn: ({ path, ...req }: Request & { path: string }) => api(path, req),
    onSuccess: () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('nft') }),
  });
  const paid = useDigitalCheckout();
  const [amount, setAmount] = useState('');
  const buy = useMutation({
    mutationFn: async () => {
      const res = await api<{ checkoutUrl?: string }>(`/nft/${id}/buy?hosted=true`, { method: 'POST' });
      await openPayment(res.checkoutUrl);
    },
  });
  const put = useMutation({
    mutationFn: (kind: 'bid' | 'offer') => api(`/nft/${id}/${kind}`, { body: { amount_minor_units: Math.round(Number(amount.replace(',', '.')) * 100), currency: n?.currency || 'USD' } }),
    onSuccess: () => { setAmount(''); return client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('nft') }); },
  });
  useLeaveIfDisabled(item.error);
  const n = item.data;
  const owned = !!holdings.data?.items.some(h => h.id === raw);
  const listed = n?.status === 'listed';
  const auction = listed && (n?.listing_type === 'auction' || n?.listing_type === 'open');
  const offered = Math.round(Number(amount.replace(',', '.')) * 100);
  const minor = Math.round(Number(price.replace(',', '.')) * 100);

  return (
    <Screen title={n?.title || 'Collectable'}>
      {item.isLoading ? <Loading /> : null}
      <Problem error={item.error ?? act.error ?? buy.error ?? put.error} />
      {n ? (
        <>
          {n.image_url ? <Image source={n.image_url} style={{ height: 320 }} contentFit="contain" /> : null}
          {listed && n.price_minor ? <Body>{`Listed at ${money(n.price_minor, n.currency)}`}</Body> : null}
          {auction && n.current_bid_minor ? <Body>{`Highest bid ${money(n.current_bid_minor, n.currency)}`}</Body> : null}
          {!owned ? (!paid ? <Muted>{tr('Not sold in the app.')}</Muted> : (
            <SignedIn why={tr('Sign in to buy this.')}>
              {listed && !auction ? <Button label={tr('BUY')} busy={buy.isPending} onPress={() => buy.mutate()} /> : null}
              <Field label={auction ? 'Your bid (USD)' : 'Your offer (USD)'} value={amount} onChangeText={v => { setAmount(v); put.reset(); }} keyboardType="decimal-pad" />
              <Button secondary={!auction} label={auction ? 'PLACE BID' : 'MAKE OFFER'} disabled={!(offered > 0)} busy={put.isPending} onPress={() => put.mutate(auction ? 'bid' : 'offer')} />
              {put.isSuccess ? <Muted>{tr('Sent.')}</Muted> : null}
            </SignedIn>
          )) : listed ? (
            <Button secondary label={tr('REMOVE LISTING')} busy={act.isPending} onPress={() => act.mutate({ path: `/nft/listings/${id}`, method: 'DELETE' })} />
          ) : (
            <>
              <Heading>{tr('Sell')}</Heading>
              <Field label={tr('Price (USD)')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
              <Button label={tr('LIST FOR SALE')} disabled={!(minor > 0)} busy={act.isPending} onPress={() => act.mutate({ path: `/nft/${id}/list`, body: { price_minor_units: minor, currency: 'USD' } })} />
              <Heading>{tr('Send')}</Heading>
              <PeoplePicker label={tr('Who is it for?')} picked={to ? [to.userId] : []} onPick={p => setTo(to?.userId === p.userId ? undefined : p)} />
              <Button
                secondary label={to ? `SEND TO ${personName(to).toUpperCase()}` : 'SEND'} disabled={!to} busy={act.isPending}
                onPress={() => to && confirm('Send this collectable?', `It goes to ${personName(to)}${to.handle ? ` (@${to.handle})` : ''} and you cannot take it back.`, () =>
                  act.mutate({ path: `/nft/${id}/transfer`, body: { to_address: to.userId } }, { onSuccess: leave }))}
              />
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
