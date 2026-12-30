/** Crowd-greenlit merch: back a fan's design with Play Points; at the threshold it becomes a real, limited drop. Proposals, my drops, rules. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, go, Heading, Loading, Muted, Problem, Wrap, money } from '@/components/ui';
import { day } from '@/shop/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Proposal {
  proposalId: string; title: string; description: string; imageUrl: string; status: string; pledgedPoints: number; backers: number; thresholdPoints: number; minBackers: number;
  progress: number; openUntil?: string | null; dropEndsAt?: string | null; productId?: string | null; unitsSold: number; quantityCap?: number | null; priceMinor?: number | null;
  currency?: string; isMine: boolean; myPledgePoints: number;
}
interface Rules {
  enabled: boolean; pledgeThresholdPoints: number; minBackers: number; minBackPoints: number; maxBackPointsPerUser: number; pledgeHours: number; dropHours: number;
  quantityCap: number; priceMinor: number; currency: string; proposerRoyaltyPercent: number; backerRoyaltyEnabled: boolean; notice?: string;
}
interface Mine { proposed: Proposal[]; backed: { pledgeId: string; points: number; status: string; at?: string; proposal: Proposal }[] }
interface Design { id: string; image_url?: string; prompt?: string; status?: string }
const TABS = ['Proposals', 'My drops', 'Rules'] as const;

function Bar({ p }: { p: Proposal }) {
  return <Muted>{`${p.pledgedPoints.toLocaleString()} / ${p.thresholdPoints.toLocaleString()} ${tr('points')} (${Math.round(p.progress * 100)}%) · ${p.backers}/${p.minBackers} ${tr('backers needed')}`}</Muted>;
}

function ProposalCard({ p, rules }: { p: Proposal; rules?: Rules }) {
  const client = useQueryClient();
  const [pts, setPts] = useState('');
  const [ref] = useState(() => `app-${Date.now()}`);
  const back = useMutation({ mutationFn: () => api(`/merch/drops/proposals/${enc(p.proposalId)}/back`, { body: { points: Number(pts), ref } }), onSuccess: () => { setPts(''); client.invalidateQueries({ queryKey: ['merch-drops'] }); client.invalidateQueries({ queryKey: ['perks'] }); } });
  const live = p.status === 'published' || !!p.productId;
  const min = rules?.minBackPoints ?? 1;
  return (
    <Card image={p.imageUrl || undefined} title={p.title} detail={live ? `${tr('On sale')}${p.dropEndsAt ? ` ${tr('until')} ${day(p.dropEndsAt)}` : ''}` : `${tr('Open until')} ${day(p.openUntil)}`}>
      {p.description ? <Muted>{p.description}</Muted> : null}
      {live ? (
        <>
          <Muted>{[p.priceMinor ? money(p.priceMinor, p.currency) : undefined, p.quantityCap ? `${p.unitsSold}/${p.quantityCap} ${tr('sold')}` : undefined].filter(Boolean).join(' · ')}</Muted>
          {p.productId ? <Button label={tr('SEE IT IN THE SHOP')} onPress={() => go(`/shop/${enc(p.productId!)}`)} /> : null}
        </>
      ) : (
        <>
          <Bar p={p} />
          {p.myPledgePoints ? <Muted>{`${tr('You backed it with')} ${p.myPledgePoints.toLocaleString()} ${tr('points')}.`}</Muted> : null}
          {p.isMine ? <Muted>{tr('This is your design.')}</Muted> : (
            <>
              <Field label={`${tr('Points to back with (at least')} ${min})`} value={pts} onChangeText={t => setPts(t.replace(/\D/g, ''))} keyboardType="number-pad" />
              <Button label={tr('BACK IT')} busy={back.isPending} disabled={Number(pts) < min} onPress={() => back.mutate()} />
              <Problem error={back.error} />
            </>
          )}
        </>
      )}
    </Card>
  );
}

function Proposals() {
  const q = useQuery({ queryKey: ['merch-drops', 'proposals'], queryFn: () => api<{ items: Proposal[]; live: Proposal[]; rules?: Rules }>('/merch/drops/proposals'), retry: false });
  const live = q.data?.live ?? [], open = q.data?.items ?? [];
  return (
    <>
      <Problem error={q.error} />
      {q.isLoading ? <Loading /> : null}
      {live.length ? <Heading>{tr('On sale now')}</Heading> : null}
      {live.map(p => <ProposalCard key={p.proposalId} p={p} rules={q.data?.rules} />)}
      <Heading>{tr('Open for backing')}</Heading>
      {q.data && !open.length ? <Empty>{tr('No designs are open for backing right now. Propose one from the My drops tab.')}</Empty> : null}
      {open.map(p => <ProposalCard key={p.proposalId} p={p} rules={q.data?.rules} />)}
    </>
  );
}

function MyDrops() {
  const client = useQueryClient();
  const mine = useQuery({ queryKey: ['merch-drops', 'mine'], queryFn: () => api<Mine>('/merch/drops/mine'), retry: false });
  const designs = useQuery({ queryKey: ['merch-designs'], queryFn: () => api<Design[]>('/merch/custom'), retry: false });
  const propose = useMutation({ mutationFn: (id: string) => api('/merch/drops/proposals', { body: { customProposalId: id } }), onSuccess: () => client.invalidateQueries({ queryKey: ['merch-drops'] }) });
  const used = new Set((mine.data?.proposed ?? []).map(p => p.proposalId));
  const free = (Array.isArray(designs.data) ? designs.data : []).filter(d => d.image_url && !used.has(d.id));
  return (
    <>
      <Problem error={mine.error ?? propose.error}/>
      {mine.isLoading ? <Loading /> : null}
      <Heading>{tr('Designs I proposed')}</Heading>
      {mine.data && !mine.data.proposed.length ? <Empty>{tr('You have not proposed a design yet.')}</Empty> : null}
      {(mine.data?.proposed ?? []).map(p => <Card key={p.proposalId} image={p.imageUrl || undefined} title={p.title} detail={`${p.status} · ${p.pledgedPoints.toLocaleString()}/${p.thresholdPoints.toLocaleString()} ${tr('points')} · ${p.backers} ${tr('backers')}`} />)}
      <Heading>{tr('Propose one of my designs')}</Heading>
      {!free.length ? <Empty>{tr('Make a design first. It costs Play Points; then you can put it up for backing.')}</Empty> : null}
      {free.map(d => (
        <Card key={d.id} image={d.image_url} title={d.prompt || tr('My design')}>
          <Button label={tr('PUT UP FOR BACKING')} busy={propose.isPending && propose.variables === d.id} onPress={() => propose.mutate(d.id)} />
        </Card>
      ))}
      <Button secondary label={tr('MAKE A DESIGN')} onPress={() => go('/shop/design')} />
      <Heading>{tr('Designs I backed')}</Heading>
      {mine.data && !mine.data.backed.length ? <Empty>{tr('You have not backed a design yet.')}</Empty> : null}
      {(mine.data?.backed ?? []).map(b => <Card key={b.pledgeId} image={b.proposal.imageUrl || undefined} title={b.proposal.title} detail={`${b.points.toLocaleString()} ${tr('points')} · ${b.status}`} />)}
    </>
  );
}

function RulesTab() {
  const q = useQuery({ queryKey: ['merch-drops', 'rules'], queryFn: () => api<Rules>('/merch/drops/rules'), retry: false });
  const r = q.data;
  return (
    <>
      <Problem error={q.error} />
      {q.isLoading ? <Loading /> : null}
      {r && !r.enabled ? <Muted>{tr('Merch drops are switched off right now.')}</Muted> : null}
      {r ? (
        <Card title={tr('How a drop happens')}>
          <Muted>{`${tr('Designs are open for backing for')} ${r.pledgeHours} ${tr('hours. At')} ${r.pledgeThresholdPoints.toLocaleString()} ${tr('points from at least')} ${r.minBackers} ${tr('backers it goes on sale.')}`}</Muted>
          <Muted>{`${tr('You can back with')} ${r.minBackPoints.toLocaleString()} ${tr('to')} ${r.maxBackPointsPerUser.toLocaleString()} ${tr('points. If it does not reach the threshold, your points come back.')}`}</Muted>
          <Muted>{`${tr('A drop is on sale for')} ${r.dropHours} ${tr('hours, up to')} ${r.quantityCap} ${tr('units at')} ${money(r.priceMinor, r.currency)}.`}</Muted>
          <Muted>{`${tr('The proposer earns')} ${r.proposerRoyaltyPercent}% ${tr('of real sales as creator earnings.')}`}</Muted>
          {r.notice ? <Muted>{r.notice}</Muted> : null}
        </Card>
      ) : null}
    </>
  );
}

export default function MerchDrops(_: FeatureProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Proposals');
  return (
    <>
      <Muted>{tr('Back a fan-made design with Play Points. If enough people back it, it becomes a real, limited drop. Points have no cash value; the drop itself is paid for by card in the shop.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Proposals' ? <Proposals /> : tab === 'My drops' ? <MyDrops /> : <RulesTab />}
    </>
  );
}
