/** Auctions. A bid takes no money; the winner of a physical item pays on Stripe's page. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { api } from '@/api/http';
import { Body, Button, Card, Field, Heading, Loading, money, Muted, Problem, requireSignIn, Screen, Windowed } from '@/components/ui';
import { day, openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Auction { id: string; image_url?: string; title?: string; description?: string; reserve_minor?: number; current_bid_minor?: number; current_bidder_id?: string; currency?: string; ends_at?: string; status?: string; nft_id?: string }
interface Bid { id: string; auction_id: string; amount_minor: number; currency: string; created_at: string }

export default function AuctionsScreen() {
  const { signedIn, user } = useSession();
  const client = useQueryClient();
  const [open, setOpen] = useState('');
  const [amount, setAmount] = useState('');
  const auctions = useQuery({ queryKey: ['auctions'], queryFn: () => api<{ items: Auction[] }>('/commerce/auctions'), refetchInterval: 10_000 });
  const mine = useQuery({ queryKey: ['my-bids'], queryFn: () => api<{ items: Bid[] }>('/commerce/auctions/me'), enabled: signedIn });
  const minor = Math.round(Number(amount.replace(',', '.')) * 100);
  const bid = useMutation({
    mutationFn: (a: Auction) => api(`/commerce/auctions/${encodeURIComponent(a.id)}/bid`, { body: { amount_minor_units: minor, currency: a.currency ?? 'USD' } }),
    onSuccess: () => { setAmount(''); client.invalidateQueries({ queryKey: ['my-bids'] }); },
    onSettled: () => client.invalidateQueries({ queryKey: ['auctions'] }),
  });

  const pay = useMutation({
    mutationFn: async (a: Auction) => {
      const { checkoutUrl } = await api<{ checkoutUrl?: string }>(`/commerce/auctions/${encodeURIComponent(a.id)}/pay`, { method: 'POST' });
      await openPayment(checkoutUrl);
    },
  });

  return (
    <Screen
      title={tr('Auctions')}
      list={{
        data: auctions.data?.items ?? [],
        key: a => a.id,
        render: a => {
        const now = a.current_bid_minor || a.reserve_minor || 0;
        const over = a.status === 'closed' || a.status === 'ended' || (!!a.ends_at && Date.parse(a.ends_at) < Date.now());
        return (
          <Card
            image={a.image_url} title={a.title ?? 'Auction'}
            detail={[a.description, `${a.current_bid_minor ? 'Current bid' : 'Starts at'} ${money(now, a.currency)}`, a.ends_at && `${over ? 'Ended' : 'Ends'} ${day(a.ends_at)}`, user && a.current_bidder_id === user.userId && 'You are the highest bidder'].filter(Boolean).join('\n')}
            onPress={() => { setOpen(a.id); setAmount(''); bid.reset(); }}
          >
            {a.nft_id ? <Muted>{tr('Not sold in the app yet.')}</Muted> : open === a.id && !over ? (
              <>
                <Field label={`Your bid (${a.currency ?? 'USD'})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
                <Button label={tr('PLACE BID')} disabled={!(minor > now)} busy={bid.isPending} onPress={() => requireSignIn(signedIn) && bid.mutate(a)} />
              </>
            ) : null}
            {!a.nft_id && over && user && a.current_bidder_id === user.userId ? (
              a.status === 'paid' ? <Muted>{tr('Paid.')}</Muted> : <Button label={tr('PAY NOW')} busy={pay.isPending} onPress={() => pay.mutate(a)} />
            ) : null}
          </Card>
        );
        },
        footer: mine.data?.items.length ? (
          <View style={{ gap: spacing.m }}>
            <Heading>{tr('Your bids')}</Heading>
            <Windowed gap={12} items={mine.data.items} noun="bids" render={b => (
              <Body key={b.id}>{`${auctions.data?.items.find(a => a.id === b.auction_id)?.title ?? 'Auction'} · ${money(b.amount_minor, b.currency)} · ${day(b.created_at)}`}</Body>
            )} />
          </View>
        ) : null,
      }}
    >
      {auctions.isLoading ? <Loading /> : null}
      <Problem error={auctions.error ?? mine.error ?? bid.error ?? pay.error} />
      {auctions.data && !auctions.data.items.length ? <Muted>{tr('No auctions right now.')}</Muted> : null}
    </Screen>
  );
}
