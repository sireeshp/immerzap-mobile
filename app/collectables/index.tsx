/** Digital collectables. Buying and bidding are not sold in the app; yours can be listed or sent. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Field, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Empty } from '@/components/ui';
import { day } from '@/shop/api';

export interface Nft { id: string; title?: string; image_url?: string; price_minor?: number; current_bid_minor?: number; currency?: string; status?: string; owner_id?: string }
interface Txn { id: string; nft_id: string; type: string; status: string; amount_minor: number; currency: string; created_at: string }
interface Bid { id: string; nft_id: string; amount_minor: number; currency: string; status: string }

const open = (id: string) => go(`/collectables/${encodeURIComponent(id)}`);

function Mine() {
  const holdings = useQuery({ queryKey: ['nft-holdings'], queryFn: () => api<{ items: Nft[] }>('/nft/holdings/me') });
  const listings = useQuery({ queryKey: ['nft-listings'], queryFn: () => api<{ items: Nft[] }>('/nft/listings/me') });
  const bids = useQuery({ queryKey: ['nft-bids'], queryFn: () => api<{ items: Bid[] }>('/nft/bids/me') });
  const txns = useQuery({ queryKey: ['nft-txns'], queryFn: () => api<{ items: Txn[] }>('/nft/transactions/me') });
  const [reward, setReward] = useState('');
  const claim = useMutation({
    mutationFn: () => api<{ reward: Record<string, unknown> }>(`/rewards/${encodeURIComponent(reward.trim())}/claim`, { method: 'POST' }),
  });
  const listed = listings.data?.items.filter(l => l.status === 'listed') ?? [];

  return (
    <>
      <Problem error={holdings.error ?? listings.error ?? bids.error ?? txns.error} />
      <Heading>Yours</Heading>
      {holdings.isLoading ? <Loading /> : null}
      {holdings.data && !holdings.data.items.length ? <Empty>You don’t own any yet.</Empty> : null}
      {holdings.data?.items.map(h => (
        <Card key={h.id} title={h.title || 'Collectable'} detail={listed.some(l => l.id === h.id) ? 'Listed for sale' : null} onPress={() => open(h.id)} />
      ))}
      {bids.data?.items.length ? <Heading>Your bids and offers</Heading> : null}
      {bids.data?.items.map(b => <Card key={b.id} title={money(b.amount_minor, b.currency)} detail={b.status} onPress={() => open(b.nft_id)} />)}
      {txns.data?.items.length ? <Heading>History</Heading> : null}
      {txns.data?.items.map(t => <Body key={t.id}>{`${t.type} · ${t.status} · ${money(t.amount_minor, t.currency)} · ${day(t.created_at)}`}</Body>)}
      <Heading>Holder rewards</Heading>
      <Field label="Reward code" value={reward} onChangeText={v => { setReward(v); claim.reset(); }} autoCapitalize="none" />
      <Problem error={claim.error} />
      {claim.data ? <Body>{`Reward claimed: ${Object.values(claim.data.reward).join(', ')}`}</Body> : null}
      <Button secondary label="CLAIM REWARD" disabled={!reward.trim()} busy={claim.isPending} onPress={() => claim.mutate()} />
    </>
  );
}

export default function CollectablesScreen() {
  const browse = useQuery({ queryKey: ['nft-browse'], queryFn: () => api<{ items: Nft[] }>('/nft/browse') });
  useLeaveIfDisabled(browse.error);

  return (
    <Screen title="Collectables">
      <Card icon="gavel" title="Auctions" onPress={() => go('/shop/auctions')} />
      <SignedIn why="Sign in to see your collectables."><Mine /></SignedIn>
      <Heading>Listed now</Heading>
      {browse.isLoading ? <Loading /> : null}
      <Problem error={browse.error} />
      {browse.data && !browse.data.items.length ? <Muted>Nothing listed right now.</Muted> : null}
      {browse.data?.items.map(n => (
        <Card key={n.id} title={n.title || 'Collectable'} detail={n.price_minor ? money(n.price_minor, n.currency) : null} onPress={() => open(n.id)} />
      ))}
    </Screen>
  );
}
