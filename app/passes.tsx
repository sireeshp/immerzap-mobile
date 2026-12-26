/** Event passes: what you own, and what is on. Paid ones are bought in the App Store or Google Play once it has them. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useDigitalCheckout } from '@/api/access';
import { openPayment } from '@/shop/api';
import { api } from '@/api/http';
import { Body, Button, Card, Heading, Loading, money, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import { buyProduct } from '@/purchases/store';
import { useStoreItems } from '@/purchases/useStoreItems';
import { tr } from '@/i18n/tr';

interface Product { productId: string; title?: string; description?: string; priceMinorUnits: number; currency: string; imageUrl?: string | null }
interface Owned { entitlementId: string; productId: string; title?: string; status: string; expiresAt?: string; code?: string }

export default function PassesScreen() {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const products = useQuery({ queryKey: ['passes'], queryFn: () => api<{ items: Product[] }>('/passes') });
  const mine = useQuery({ queryKey: ['my-passes'], queryFn: () => api<{ items: Owned[] }>('/me/passes'), enabled: signedIn });
  const claim = useMutation({
    mutationFn: (id: string) => api(`/passes/${encodeURIComponent(id)}/purchase`, { body: { method: 'wallet' } }),
    onSettled: () => client.invalidateQueries({ queryKey: ['my-passes'] }),
  });
  const [giftTo, setGiftTo] = useState<Person>();
  const gift = useMutation({
    mutationFn: (id: string) => api(`/passes/${encodeURIComponent(id)}/gift`, { body: { recipientId: giftTo!.userId } }),
    onSuccess: () => setGiftTo(undefined),
  });
  useLeaveIfDisabled(products.error);
  const inStore = useStoreItems('pass');
  const storeBuy = useMutation({
    mutationFn: (sku: string) => buyProduct(sku),
    onSettled: () => client.invalidateQueries({ queryKey: ['my-passes'] }),
  });
  // Card and wallet payment for digital things only where the server allows it for this store and country.
  const checkout = useDigitalCheckout();
  const buy = useMutation({
    mutationFn: async ({ id, method }: { id: string; method: 'card' | 'wallet' }) => {
      const res = await api<{ status?: string; checkoutUrl?: string }>(`/passes/${encodeURIComponent(id)}/purchase`, { body: { method } });
      if (res?.status === 'payment_required') await openPayment(res.checkoutUrl);
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['my-passes'] }),
  });
  // A card is paid for in the browser: look again on coming back.
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') client.invalidateQueries({ queryKey: ['my-passes'] }); });
    return () => back.remove();
  }, []);

  const title = (productId: string) => products.data?.items.find(p => p.productId === productId)?.title;

  return (
    <Screen
      title={tr('Passes')}
      list={{
        data: products.data?.items ?? [],
        key: p => p.productId,
        render: p => {
        const owned = mine.data?.items.some(e => e.productId === p.productId);
        const store = inStore(p.productId);
        return (
          <Card
            title={p.title ?? 'Pass'} image={p.imageUrl}
            detail={[p.description, p.priceMinorUnits ? money(p.priceMinorUnits, p.currency) : 'Free'].filter(Boolean).join('\n')}
          >
            {owned ? <Muted>{tr('You have this.')}</Muted>
              : p.priceMinorUnits ? (
                <>
                  {store ? <Button label={`BUY · ${store.price}`} busy={storeBuy.isPending} onPress={() => requireSignIn(signedIn) && storeBuy.mutate(store.sku)} /> : null}
                  {checkout ? (
                    <>
                      <Button secondary={!!store} label={`BUY BY CARD · ${money(p.priceMinorUnits, p.currency)}`} busy={buy.isPending} onPress={() => requireSignIn(signedIn) && buy.mutate({ id: p.productId, method: 'card' })} />
                      <Button secondary label={tr('PAY FROM WALLET')} busy={buy.isPending} onPress={() => requireSignIn(signedIn) && buy.mutate({ id: p.productId, method: 'wallet' })} />
                    </>
                  ) : store ? null : <Muted>{tr('Not sold in the app yet.')}</Muted>}
                </>
              )
              : <Button label={tr('GET FREE PASS')} busy={claim.isPending} onPress={() => requireSignIn(signedIn) && claim.mutate(p.productId)} />}
            {!p.priceMinorUnits && giftTo ? (
              <Button secondary label={tr('GIFT THIS PASS')} busy={gift.isPending} onPress={() => requireSignIn(signedIn) && gift.mutate(p.productId)} />
            ) : null}
          </Card>
        );
        },
      }}
    >
      <Problem error={products.error ?? mine.error ?? claim.error ?? buy.error ?? storeBuy.error ?? gift.error} />
      {gift.isSuccess ? <Body>{tr('Gift sent.')}</Body> : null}
      {mine.data?.items.length ? <Heading>{tr('Yours')}</Heading> : null}
      <Windowed gap={12} items={mine.data?.items ?? []} noun="passes" render={e => (
        <Card
          key={e.entitlementId} icon="confirmation-number" title={e.title ?? title(e.productId) ?? 'Pass'}
          detail={[e.status, e.code && `Code ${e.code}`, e.expiresAt && `Until ${new Date(e.expiresAt).toLocaleDateString()}`].filter(Boolean).join(' · ')}
        />
      )} />

      <Heading>{tr('On sale')}</Heading>
      {products.data?.items.some(p => !p.priceMinorUnits) ? (
        <>
          <PeoplePicker label={tr('Gifting a free pass? Find them')} picked={giftTo ? [giftTo.userId] : []}
            onPick={p => { setGiftTo(giftTo?.userId === p.userId ? undefined : p); gift.reset(); }} />
          {giftTo ? <Muted>{tr('Gift to')} {personName(giftTo)}</Muted> : null}
        </>
      ) : null}
      {products.isLoading ? <Loading /> : null}
      {products.data && !products.data.items.length ? <Muted>{tr('No passes right now.')}</Muted> : null}
    </Screen>
  );
}
