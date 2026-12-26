/** Things your avatar can wear. Paid items are sold only where the server allows card payment. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { openPayment } from '@/shop/api';
import { tr } from '@/i18n/tr';

interface Item { id: string; label: string; slot: string; rarity?: string; priceMinor: number; currency?: string; previewUrl?: string | null }

function Wardrobe() {
  const client = useQueryClient();
  const paid = useDigitalCheckout();
  const catalogue = useQuery({ queryKey: ['wardrobe-catalogue'], queryFn: () => api<{ items: Item[] }>('/wardrobe/catalogue') });
  const mine = useQuery({ queryKey: ['wardrobe'], queryFn: () => api<{ ownedItemIds: string[]; equipped: Record<string, string | null> }>('/me/wardrobe') });
  const reload = () => client.invalidateQueries({ queryKey: ['wardrobe'] });
  const act = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: unknown }) => {
      const res = await api<{ ok?: boolean; checkoutUrl?: string }>(path, { body });
      if (res?.ok === false) await openPayment(res.checkoutUrl);
    },
    onSettled: reload,
  });
  // The payment page is outside the app, so look again on the way back.
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') reload(); });
    return () => back.remove();
  }, []);
  useLeaveIfDisabled(catalogue.error, mine.error);
  const items = catalogue.data?.items ?? [];
  const wearing = items.filter(i => mine.data?.equipped[i.slot] === i.id);

  return (
    <>
      {catalogue.isLoading || mine.isLoading ? <Loading /> : null}
      <Problem error={catalogue.error ?? mine.error ?? act.error} />
      {mine.data ? (
        <>
          <Heading>{tr('Wearing now')}</Heading>
          <Muted>{wearing.length ? `${wearing.map(i => i.label).join(', ')}. This is saved to your account for your avatar.` : 'Nothing yet. Choose WEAR on an item below.'}</Muted>
        </>
      ) : null}
      {[...new Set(items.map(i => i.slot))].map(slot => (
        <SlotGroup key={slot} slot={slot}>
          <Windowed gap={12} items={items.filter(i => i.slot === slot)} noun="items" render={i => {
            const owned = !!mine.data?.ownedItemIds.includes(i.id);
            const on = mine.data?.equipped[slot] === i.id;
            const buy = (useImrz: boolean) => act.mutate({ path: '/wardrobe/purchase', body: { itemId: i.id, useImrz, hosted: true } });
            return (
              <Card key={i.id} image={i.previewUrl} title={i.label} detail={[i.rarity, on ? 'Wearing' : owned ? 'Yours' : i.priceMinor ? money(i.priceMinor, i.currency) : 'Free'].filter(Boolean).join(' · ')}>
                {on ? <Button secondary label={tr('TAKE OFF')} busy={act.isPending} onPress={() => act.mutate({ path: '/me/wardrobe/unequip', body: { slot } })} />
                  : owned ? <Button label={tr('WEAR')} busy={act.isPending} onPress={() => act.mutate({ path: '/me/wardrobe/equip', body: { itemId: i.id } })} />
                  : !i.priceMinor ? <Button label={tr('GET')} busy={act.isPending} onPress={() => buy(false)} />
                  : paid ? (
                    <>
                      <Button label={tr('BUY BY CARD')} busy={act.isPending} onPress={() => buy(false)} />
                      <Button secondary label={tr('PAY FROM WALLET')} busy={act.isPending} onPress={() => buy(true)} />
                    </>
                  ) : <Muted>{tr('Not sold in the app.')}</Muted>}
              </Card>
            );
          }} />
        </SlotGroup>
      ))}
    </>
  );
}

const SlotGroup = ({ slot, children }: { slot: string; children: React.ReactNode }) => (
  <>
    <Heading>{slot.replace(/_/g, ' ')}</Heading>
    {children}
  </>
);

export default function WardrobeScreen() {
  return (
    <Screen title={tr('Wardrobe')}>
      <SignedIn why={tr('Sign in to dress your avatar.')}><Wardrobe /></SignedIn>
    </Screen>
  );
}
