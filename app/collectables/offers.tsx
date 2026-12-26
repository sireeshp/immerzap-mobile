/** Offers you made, and offers on things you own. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { confirm, openPayment } from '@/shop/api';
import { enc, when } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Offer { id: string; nft_id: string; title?: string; amount_minor: number; currency: string; status: string; pay_by?: string | null }

function Offers() {
  const client = useQueryClient();
  const paid = useDigitalCheckout();
  const offers = useQuery({ queryKey: ['nft-offers'], queryFn: () => api<{ made: Offer[]; received: Offer[] }>('/nft/offers') });
  const reload = () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('nft') });
  const act = useMutation({ mutationFn: (work: () => Promise<unknown>) => work(), onSettled: reload });
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') reload(); });
    return () => back.remove();
  }, []);
  useLeaveIfDisabled(offers.error);
  const answer = (o: Offer, verb: 'accept' | 'decline') => act.mutate(() => api(`/nft/offers/${enc(o.id)}/${verb}`, { method: 'POST' }));
  const pay = (o: Offer) => act.mutate(async () => {
    const res = await api<{ checkoutUrl?: string }>(`/nft/${enc(o.nft_id)}/buy?hosted=true`, { method: 'POST' });
    await openPayment(res.checkoutUrl);
  });

  return (
    <>
      {offers.isLoading ? <Loading /> : null}
      <Problem error={offers.error ?? act.error} />
      <Heading>{tr('On your collectables')}</Heading>
      {offers.data && !offers.data.received.length ? <Muted>{tr('No offers yet.')}</Muted> : null}
      <Windowed gap={12} items={offers.data?.received ?? []} noun="offers" render={o => (
        <Card key={o.id} title={o.title || 'Collectable'} detail={`${money(o.amount_minor, o.currency)} · ${o.status}`}>
          {o.status === 'pending' ? (
            <>
              <Button label={tr('ACCEPT')} busy={act.isPending} onPress={() => confirm('Accept this offer?', 'The buyer has 48 hours to pay.', () => answer(o, 'accept'))} />
              <Button secondary label={tr('DECLINE')} busy={act.isPending} onPress={() => answer(o, 'decline')} />
            </>
          ) : null}
        </Card>
      )} />
      <Heading>{tr('Yours')}</Heading>
      {offers.data && !offers.data.made.length ? <Muted>{tr('You have not made an offer.')}</Muted> : null}
      <Windowed gap={12} items={offers.data?.made ?? []} noun="offers" render={o => (
        <Card key={o.id} title={o.title || 'Collectable'} detail={[money(o.amount_minor, o.currency), o.status, o.status === 'accepted' && o.pay_by && `pay by ${when(o.pay_by)}`].filter(Boolean).join(' · ')}>
          {o.status === 'accepted' ? (paid ? <Button label={tr('PAY NOW')} busy={act.isPending} onPress={() => pay(o)} /> : <Muted>{tr('Payment is not available in the app.')}</Muted>) : null}
          {o.status === 'pending' ? <Button secondary label={tr('WITHDRAW')} busy={act.isPending} onPress={() => act.mutate(() => api(`/nft/offers/${enc(o.id)}`, { method: 'DELETE' }))} /> : null}
        </Card>
      )} />
    </>
  );
}

export default function OffersScreen() {
  return (
    <Screen title={tr('Offers')}>
      <SignedIn why={tr('Sign in to see your offers.')}><Offers /></SignedIn>
    </Screen>
  );
}
