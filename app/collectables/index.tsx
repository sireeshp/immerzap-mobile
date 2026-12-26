/** Digital collectables: yours, the market, and offers. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Button, Card, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Empty, Windowed } from '@/components/ui';
import { day } from '@/shop/api';
import { tr } from '@/i18n/tr';

export interface Nft { id: string; title?: string; image_url?: string; price_minor?: number; current_bid_minor?: number; currency?: string; status?: string; owner_id?: string; listing_type?: string }
interface Txn { id: string; nft_id: string; type: string; status: string; amount_minor: number; currency: string; created_at: string }
interface Bid { id: string; nft_id: string; amount_minor: number; currency: string; status: string }

const open = (id: string) => go(`/collectables/${encodeURIComponent(id)}`);

interface Reward { rewardId: string; title?: string; description?: string; remaining: number | null; claimed: boolean; claimable: boolean }
interface Claim { rewardId: string; title?: string; reward?: Record<string, unknown> }

const contents = (reward?: Record<string, unknown>) => Object.values(reward ?? {}).join(', ');

/** Things owners of particular collectables can claim. */
function Rewards() {
  const client = useQueryClient();
  const offered = useQuery({ queryKey: ['rewards'], queryFn: () => api<{ items: Reward[] }>('/rewards') });
  const mine = useQuery({ queryKey: ['rewards', 'mine'], queryFn: () => api<{ items: Claim[] }>('/me/rewards') });
  const claim = useMutation({
    mutationFn: (id: string) => api(`/rewards/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['rewards'] }),
  });
  const open = offered.data?.items.filter(r => !r.claimed) ?? [];

  return (
    <>
      <Heading>{tr('Holder rewards')}</Heading>
      <Problem error={offered.error ?? mine.error ?? claim.error} />
      {offered.data && !offered.data.items.length ? <Muted>{tr('No rewards right now.')}</Muted> : null}
      <Windowed gap={12} items={open} noun="rewards" render={r => (
        <Card key={r.rewardId} icon="card-giftcard" title={r.title || 'Reward'}
          detail={[r.description, r.remaining !== null && `${r.remaining} left`].filter(Boolean).join('\n')}>
          {r.claimable && r.remaining !== 0 ? <Button label={tr('CLAIM')} busy={claim.isPending} onPress={() => claim.mutate(r.rewardId)} />
            : <Muted>{r.remaining === 0 ? 'All claimed.' : 'You need the collectables this reward is for.'}</Muted>}
        </Card>
      )} />
      <Windowed gap={12} items={mine.data?.items ?? []} noun="rewards" render={c => <Card key={c.rewardId} icon="check-circle" title={c.title || 'Reward'} detail={`Claimed: ${contents(c.reward)}`} />} />
    </>
  );
}

function Mine() {
  const holdings = useQuery({ queryKey: ['nft-holdings'], queryFn: () => api<{ items: Nft[] }>('/nft/holdings/me') });
  const listings = useQuery({ queryKey: ['nft-listings'], queryFn: () => api<{ items: Nft[] }>('/nft/listings/me') });
  const bids = useQuery({ queryKey: ['nft-bids'], queryFn: () => api<{ items: Bid[] }>('/nft/bids/me') });
  const txns = useQuery({ queryKey: ['nft-txns'], queryFn: () => api<{ items: Txn[] }>('/nft/transactions/me') });
  const listed = listings.data?.items.filter(l => l.status === 'listed') ?? [];

  return (
    <>
      <Problem error={holdings.error ?? listings.error ?? bids.error ?? txns.error} />
      <Heading>{tr('Yours')}</Heading>
      {holdings.isLoading ? <Loading /> : null}
      {holdings.data && !holdings.data.items.length ? <Empty>{tr('You don’t own any yet.')}</Empty> : null}
      <Windowed gap={12} items={holdings.data?.items ?? []} noun="collectables" render={h => (
        <Card key={h.id} image={h.image_url} title={h.title || 'Collectable'} detail={listed.some(l => l.id === h.id) ? 'Listed for sale' : null} onPress={() => open(h.id)} />
      )} />
      {bids.data?.items.length ? <Heading>{tr('Your bids and offers')}</Heading> : null}
      <Windowed gap={12} items={bids.data?.items ?? []} noun="bids" render={b => <Card key={b.id} title={money(b.amount_minor, b.currency)} detail={b.status} onPress={() => open(b.nft_id)} />} />
      {txns.data?.items.length ? <Heading>{tr('History')}</Heading> : null}
      <Windowed gap={12} items={txns.data?.items ?? []} noun="entries" render={t => <Body key={t.id}>{`${t.type} · ${t.status} · ${money(t.amount_minor, t.currency)} · ${day(t.created_at)}`}</Body>} />
      <Rewards />
    </>
  );
}

export default function CollectablesScreen() {
  const browse = useQuery({ queryKey: ['nft-browse'], queryFn: () => api<{ items: Nft[] }>('/nft/browse') });
  useLeaveIfDisabled(browse.error);

  return (
    <Screen
      title={tr('Collectables')}
      list={{
        data: browse.data?.items ?? [],
        key: n => n.id,
        render: n => <Card image={n.image_url} title={n.title || 'Collectable'} detail={n.price_minor ? money(n.price_minor, n.currency) : null} onPress={() => open(n.id)} />,
      }}
    >
      <Card icon="gavel" title={tr('Auctions')} onPress={() => go('/shop/auctions')} />
      <Card icon="local-offer" title={tr('Offers')} detail={tr('Made and received')} onPress={() => go('/collectables/offers')} />
      <SignedIn why={tr('Sign in to see your collectables.')}><Mine /></SignedIn>
      <Heading>{tr('Listed now')}</Heading>
      {browse.isLoading ? <Loading /> : null}
      <Problem error={browse.error} />
      {browse.data && !browse.data.items.length ? <Muted>{tr('Nothing listed right now.')}</Muted> : null}
    </Screen>
  );
}
