/** Season passes: tournament passes on sale, buy one, and see the ones you own. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Body, Button, Card, Empty, go, Heading, Loading, money, Muted, Problem, requireSignIn } from '@/components/ui';
import { buyProduct } from '@/purchases/store';
import { useStoreItems } from '@/purchases/useStoreItems';
import { openPayment } from '@/shop/api';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Product { productId: string; title?: string; description?: string; priceMinorUnits: number; currency: string; imageUrl?: string | null; kind?: string; grantsPlan?: string }
interface Owned { entitlementId: string; productId: string; title?: string; status: string; expiresAt?: string }

export default function SeasonPass(_: FeatureProps) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const sale = useQuery({ queryKey: ['passes', 'pass'], queryFn: () => api<{ items: Product[] }>('/passes?kind=pass') });
  const mine = useQuery({ queryKey: ['my-passes'], queryFn: () => api<{ items: Owned[] }>('/me/passes'), enabled: signedIn });
  const inStore = useStoreItems('pass');
  const checkout = useDigitalCheckout();
  const done = () => client.invalidateQueries({ queryKey: ['my-passes'] });
  const buy = useMutation({
    mutationFn: async (v: { id: string; method: 'card' | 'wallet' }) => {
      const res = await api<{ status?: string; checkoutUrl?: string }>(`/passes/${enc(v.id)}/purchase`, { body: { method: v.method } });
      if (res?.status === 'payment_required') await openPayment(res.checkoutUrl);
    },
    onSettled: done,
  });
  const store = useMutation({ mutationFn: (sku: string) => buyProduct(sku), onSettled: done });
  // A card is paid for in the browser: look again on coming back.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') done(); });
    return () => sub.remove();
  }, []);

  const owned = new Set((mine.data?.items ?? []).filter(e => e.status === 'active' || e.status === 'granted').map(e => e.productId));
  const name = (id: string) => sale.data?.items.find(p => p.productId === id)?.title;
  return (
    <>
      <Body>{tr('A season pass covers a whole tournament: every match, no match-by-match tickets. Buy it once and it is yours for the season.')}</Body>
      <Problem error={sale.error ?? mine.error ?? buy.error ?? store.error} />
      {(mine.data?.items ?? []).length ? <Heading>{tr('Yours')}</Heading> : null}
      {(mine.data?.items ?? []).map(e => (
        <Card key={e.entitlementId} icon="confirmation-number" title={e.title ?? name(e.productId) ?? tr('Pass')}
          detail={[e.status, e.expiresAt && `${tr('Until')} ${new Date(e.expiresAt).toLocaleDateString()}`].filter(Boolean).join(' · ')} />
      ))}
      <Heading>{tr('On sale')}</Heading>
      {sale.isLoading ? <Loading /> : null}
      {sale.data && !sale.data.items.length ? <Empty>{tr('No season passes on sale right now.')}</Empty> : null}
      {(sale.data?.items ?? []).map(p => {
        const has = owned.has(p.productId);
        const s = inStore(p.productId);
        const price = p.priceMinorUnits ? money(p.priceMinorUnits, p.currency) : tr('Free');
        return (
          <Card key={p.productId} title={p.title ?? tr('Pass')} image={p.imageUrl} detail={[p.description, price].filter(Boolean).join('\n')}>
            {has ? <Muted>{`\u2713 ${tr('You have this.')}`}</Muted>
              : !p.priceMinorUnits ? <Button label={tr('GET FREE PASS')} busy={buy.isPending} onPress={() => requireSignIn(signedIn) && buy.mutate({ id: p.productId, method: 'wallet' })} />
              : (
                <>
                  {s ? <Button label={`${tr('BUY')} · ${s.price}`} busy={store.isPending} onPress={() => requireSignIn(signedIn) && store.mutate(s.sku)} /> : null}
                  {checkout ? <Button secondary={!!s} label={`${tr('BUY BY CARD')} · ${price}`} busy={buy.isPending} onPress={() => requireSignIn(signedIn) && buy.mutate({ id: p.productId, method: 'card' })} /> : null}
                  {!s && !checkout ? <Muted>{tr('Not sold in the app yet.')}</Muted> : null}
                </>
              )}
          </Card>
        );
      })}
      <Button secondary label={tr('GIFT A PASS TO A FRIEND')} onPress={() => go('/screen/screen_gifts')} />
      <Button secondary label={tr('ALL PASSES AND TICKETS')} onPress={() => go('/passes')} />
    </>
  );
}
