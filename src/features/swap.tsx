/** Collectables swap: trade drop collectables with other fans for Play Points. Points have no cash value; the game takes a fee. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Col { collectableId: string; name: string; rarity: string; imageUrl?: string | null }
interface Listing { listingId: string; collectable: Col; pricePoints: number; sellerGets: number; status: string; mine: boolean; youOwnIt?: boolean }
interface Mine { listings: Listing[]; canList: (Col & { minPrice: number })[]; feePercent: number }
const TABS = ['Browse', 'My swaps'] as const;

function Browse() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['swap'], queryFn: () => api<{ items: Listing[]; feePercent: number }>('/swap'), retry: false });
  const points = useQuery({ queryKey: ['perks'], queryFn: () => api<{ pointsBalance: number; items: unknown[] }>('/perks'), retry: false });
  const buy = useMutation({ mutationFn: (id: string) => api(`/swap/${enc(id)}/buy`, { method: 'POST' }), onSuccess: () => { client.invalidateQueries({ queryKey: ['swap'] }); client.invalidateQueries({ queryKey: ['perks'] }); client.invalidateQueries({ queryKey: ['points'] }); } });
  const bal = points.data?.pointsBalance;
  return (
    <>
      <Problem error={q.error ?? buy.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('No listings right now. When fans list a drop, it shows here, cheapest first.')}</Empty> : null}
      {(q.data?.items ?? []).map(l => (
        <Card key={l.listingId} image={l.collectable.imageUrl} title={l.collectable.name} detail={`${l.collectable.rarity} · ${l.pricePoints.toLocaleString()} ${tr('points')}`}>
          {l.youOwnIt ? <Muted>{tr('You already own this one.')}</Muted> : null}
          <Button label={bal != null && bal < l.pricePoints ? `${tr('NEED')} ${(l.pricePoints - bal).toLocaleString()} ${tr('MORE POINTS')}` : tr('BUY')} busy={buy.isPending && buy.variables === l.listingId}
            disabled={(bal != null && bal < l.pricePoints) || !!l.youOwnIt} onPress={() => buy.mutate(l.listingId)} />
        </Card>
      ))}
      {bal != null ? <Muted>{`${tr('Your points')}: ${bal.toLocaleString()}`}</Muted> : null}
      {q.data ? <Muted>{`${q.data.feePercent}% ${tr('of each sale is taken out of the game.')}`}</Muted> : null}
      <Button secondary label={tr('EARN MORE POINTS')} onPress={() => go('/points')} />
    </>
  );
}

function History() {
  const q = useQuery({ queryKey: ['swap', 'history'], retry: false, queryFn: () => api<{ items: { role: string; points: number; at?: string; name?: string; collectable?: { name?: string } }[]; emptyMessage?: string }>('/swap/history') });
  if (!q.data) return null;
  return (
    <>
      <Heading>{tr('Past swaps')}</Heading>
      {!q.data.items.length ? <Empty>{q.data.emptyMessage || tr('No swaps yet.')}</Empty> : null}
      {q.data.items.map((h, i) => <Card key={i} title={h.collectable?.name ?? h.name ?? tr('Collectable')} detail={`${tr(h.role === 'sold' ? 'Sold' : h.role === 'bought' ? 'Bought' : 'Cancelled')} · ${h.points.toLocaleString()} ${tr('points')}${h.at ? ` · ${new Date(h.at).toLocaleDateString()}` : ''}`} />)}
    </>
  );
}

function MySwaps() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['swap', 'mine'], queryFn: () => api<Mine>('/swap/mine'), retry: false });
  const [pick, setPick] = useState<string>();
  const [price, setPrice] = useState('');
  const done = () => { client.invalidateQueries({ queryKey: ['swap'] }); setPick(undefined); setPrice(''); };
  const list = useMutation({ mutationFn: () => api('/swap/list', { body: { collectableId: pick, pricePoints: Number(price) } }), onSuccess: done });
  const cancel = useMutation({ mutationFn: (id: string) => api(`/swap/${enc(id)}`, { method: 'DELETE' }), onSuccess: done });
  const chosen = q.data?.canList.find(c => c.collectableId === pick);
  return (
    <>
      <Problem error={q.error ?? list.error ?? cancel.error} />
      {q.isLoading ? <Loading /> : null}
      <Heading>{tr('List a collectable')}</Heading>
      {q.data && !q.data.canList.length ? <Empty>{tr('You have no drops to swap. Badges you earn by playing cannot be sold.')}</Empty> : null}
      <Wrap>{(q.data?.canList ?? []).map(c => <Chip key={c.collectableId} label={`${c.name} · ${c.rarity}`} on={pick === c.collectableId} onPress={() => { setPick(c.collectableId); setPrice(String(c.minPrice)); }} />)}</Wrap>
      {chosen ? (
        <>
          <Field label={`${tr('Price in points (at least')} ${chosen.minPrice.toLocaleString()})`} value={price} onChangeText={t => setPrice(t.replace(/\D/g, ''))} keyboardType="number-pad" />
          <Muted>{`${tr('You get')} ${(Number(price || 0) - Math.floor(Number(price || 0) * (q.data?.feePercent ?? 0) / 100)).toLocaleString()} ${tr('points after the')} ${q.data?.feePercent}% ${tr('fee.')}`}</Muted>
          <Button label={tr('LIST IT')} busy={list.isPending} disabled={Number(price) < chosen.minPrice} onPress={() => list.mutate()} />
        </>
      ) : null}
      <Heading>{tr('Your listings')}</Heading>
      {q.data && !q.data.listings.length ? <Empty>{tr('You have not listed anything yet.')}</Empty> : null}
      {(q.data?.listings ?? []).map(l => (
        <Card key={l.listingId} image={l.collectable.imageUrl} title={l.collectable.name} detail={`${l.status} · ${l.pricePoints.toLocaleString()} ${tr('points')} · ${tr('you get')} ${l.sellerGets.toLocaleString()}`}>
          {l.status === 'open' ? <Button secondary label={tr('TAKE IT OFF THE LIST')} busy={cancel.isPending && cancel.variables === l.listingId} onPress={() => cancel.mutate(l.listingId)} /> : null}
        </Card>
      ))}
      <History />
      <Button secondary label={tr('MY COLLECTION')} onPress={() => go('/collectables')} />
    </>
  );
}

export default function Swap(_: FeatureProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Browse');
  return (
    <>
      <Muted>{tr('Trade collectable drops with other fans for Play Points. Points have no cash value and nothing here is paid out in money.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Browse' ? <Browse /> : <MySwaps />}
    </>
  );
}
