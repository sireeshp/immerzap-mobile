/** Prices near you: every price in your country's currency, read-only. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Empty, Heading, Loading, Muted, Problem } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Cat {
  country?: string | null; currency?: string; note?: string;
  creditPacks: { addonId: string; credits: number; display: string }[];
  plans: { planId: string; name: string; display: string }[];
  playPointPacks: { packId: string; name: string; points: number; display: string }[];
  seasonPasses: { productId: string; title?: string; validUntil?: string | null; display: string }[];
}

export default function RegionalPricing(_: FeatureProps) {
  const q = useQuery({ queryKey: ['pricing'], queryFn: () => api<Cat>('/pricing'), staleTime: 300_000 });
  const d = q.data;
  const none = d && !d.plans.length && !d.creditPacks.length && !d.playPointPacks.length && !d.seasonPasses.length;
  return (
    <>
      <Muted>{tr('Every price in the currency of your country. We set it for you; it is the same price you see at checkout.')}</Muted>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {d ? <Muted>{`${tr('Your country')}: ${d.country ?? tr('not detected')} · ${d.currency ?? ''}`}</Muted> : null}
      {none ? <Empty>{tr('No prices to show right now.')}</Empty> : null}
      {d?.plans.length ? <Heading>{tr('Plans, per month')}</Heading> : null}
      {d?.plans.map(p => <Card key={p.planId} title={p.name} detail={p.display} />)}
      {d?.creditPacks.length ? <Heading>{tr('AI Credit packs')}</Heading> : null}
      {d?.creditPacks.map(p => <Card key={p.addonId} title={`${p.credits.toLocaleString()} ${tr('credits')}`} detail={p.display} />)}
      {d?.playPointPacks.length ? <Heading>{tr('Play Points packs')}</Heading> : null}
      {d?.playPointPacks.map(p => <Card key={p.packId} title={`${p.name} · ${p.points.toLocaleString()} ${tr('points')}`} detail={p.display} />)}
      {d?.seasonPasses.length ? <Heading>{tr('Passes')}</Heading> : null}
      {d?.seasonPasses.map(p => <Card key={p.productId} title={p.title ?? tr('Pass')} detail={p.display} />)}
      {d?.note ? <Muted>{tr(d.note)}</Muted> : null}
    </>
  );
}
