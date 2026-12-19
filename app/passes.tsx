/** Event passes: what you own, and what is on. Paid passes have no store product yet. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Heading, Loading, money, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';

interface Product { productId: string; title?: string; description?: string; priceMinorUnits: number; currency: string }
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

  const title = (productId: string) => products.data?.items.find(p => p.productId === productId)?.title;

  return (
    <Screen title="Passes">
      <Problem error={products.error ?? mine.error ?? claim.error ?? gift.error} />
      {gift.isSuccess ? <Body>Gift sent.</Body> : null}
      {mine.data?.items.length ? <Heading>Yours</Heading> : null}
      {mine.data?.items.map(e => (
        <Card
          key={e.entitlementId} icon="confirmation-number" title={e.title ?? title(e.productId) ?? 'Pass'}
          detail={[e.status, e.code && `Code ${e.code}`, e.expiresAt && `Until ${new Date(e.expiresAt).toLocaleDateString()}`].filter(Boolean).join(' · ')}
        />
      ))}

      <Heading>On sale</Heading>
      {products.data?.items.some(p => !p.priceMinorUnits) ? (
        <>
          <PeoplePicker label="Gifting a free pass? Find them" picked={giftTo ? [giftTo.userId] : []}
            onPick={p => { setGiftTo(giftTo?.userId === p.userId ? undefined : p); gift.reset(); }} />
          {giftTo ? <Muted>Gift to {personName(giftTo)}</Muted> : null}
        </>
      ) : null}
      {products.isLoading ? <Loading /> : null}
      {products.data && !products.data.items.length ? <Muted>No passes right now.</Muted> : null}
      {products.data?.items.map(p => {
        const owned = mine.data?.items.some(e => e.productId === p.productId);
        return (
          <Card
            key={p.productId} title={p.title ?? 'Pass'}
            detail={[p.description, p.priceMinorUnits ? money(p.priceMinorUnits, p.currency) : 'Free'].filter(Boolean).join('\n')}
          >
            {owned ? <Muted>You have this.</Muted>
              : p.priceMinorUnits ? <Muted>Not sold in the app yet.</Muted>
              : <Button label="GET FREE PASS" busy={claim.isPending} onPress={() => requireSignIn(signedIn) && claim.mutate(p.productId)} />}
            {!p.priceMinorUnits && giftTo ? (
              <Button secondary label="GIFT THIS PASS" busy={gift.isPending} onPress={() => requireSignIn(signedIn) && gift.mutate(p.productId)} />
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
