/** Back an athlete: pledge Credits and/or Play Points toward a rising athlete's campaign for perks. Held until the deadline; refunded if the goal is missed. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { day } from '@/shop/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Part { have: number; need: number; percent: number | null }
interface Campaign {
  id: string; title: string; summary: string; coverUrl: string; sport: string; status: string; deadline: string; secondsLeft: number; terms: string;
  athlete: { displayName?: string | null; handle?: string | null; avatarUrl?: string | null };
  progress: { backers: Part; credits: Part; points: Part; percent: number; met: boolean };
  tiers: { id: string; title: string; description: string; minCredits: number; minPoints: number; backers: number; soldOut: boolean; unlocked: boolean }[];
  limits?: { credits?: { min?: number; max?: number }; points?: { min?: number; max?: number } };
  viewer: { isOwner: boolean; backed: boolean; pledgedCredits: number; pledgedPoints: number };
}
interface Pledge { pledgeId: string; campaignTitle?: string; credits: number; points: number; status: string; deadline?: string; campaignStatus?: string; canCancel: boolean; ifNotFunded?: string }
const TABS = ['Campaigns', 'My pledges'] as const;
const goals = (c: Campaign) => (['backers', 'credits', 'points'] as const).filter(k => c.progress[k].need > 0).map(k => `${c.progress[k].have}/${c.progress[k].need} ${tr(k)}`).join(' · ');

function PledgeForm({ c }: { c: Campaign }) {
  const client = useQueryClient();
  const [credits, setCredits] = useState('');
  const [points, setPoints] = useState('');
  const [ref] = useState(() => `app-${Date.now()}`);
  const send = useMutation({
    mutationFn: () => api(`/backing/campaigns/${enc(c.id)}/pledges`, { body: { credits: Number(credits || 0), points: Number(points || 0), ref } }),
    onSuccess: () => { setCredits(''); setPoints(''); client.invalidateQueries({ queryKey: ['backing'] }); client.invalidateQueries({ queryKey: ['perks'] }); },
  });
  const L = c.limits;
  const range = (r?: { min?: number; max?: number }) => (r && (r.min || r.max) ? ` (${r.min ?? 0}\u2013${r.max ?? '\u221E'})` : '');
  const out = (v: string, r?: { min?: number; max?: number }) => !!Number(v) && !!r && ((r.min != null && Number(v) < r.min) || (r.max != null && r.max > 0 && Number(v) > r.max));
  const none = (!Number(credits) && !Number(points)) || out(credits, L?.credits) || out(points, L?.points);
  return (
    <>
      <Field label={`${tr('Credits to pledge')}${range(L?.credits)}`} value={credits} onChangeText={t => setCredits(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Field label={`${tr('Play Points to pledge (never paid to the athlete)')}${range(L?.points)}`} value={points} onChangeText={t => setPoints(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Button label={tr('PLEDGE')} busy={send.isPending} disabled={none} onPress={() => send.mutate()} />
      {send.isSuccess ? <Muted>{tr('Pledged. It is held until the deadline.')}</Muted> : null}
      <Problem error={send.error} />
    </>
  );
}

function CampaignCard({ c }: { c: Campaign }) {
  const [open, setOpen] = useState(false);
  const days = Math.ceil(c.secondsLeft / 86400);
  const name = c.athlete.displayName || c.athlete.handle;
  return (
    <Card image={c.coverUrl || undefined} title={c.title} detail={[name, c.sport, `${c.progress.percent}% ${tr('of the goal')}`, `${days} ${tr('days left')}`].filter(Boolean).join(' · ')}>
      {c.summary ? <Muted>{c.summary}</Muted> : null}
      <Muted>{goals(c)}</Muted>
      {c.tiers.map(t => <Muted key={t.id}>{`${t.unlocked ? '\u2713 ' : '• '}${t.title}: ${[t.minCredits && `${t.minCredits} ${tr('Credits')}`, t.minPoints && `${t.minPoints} ${tr('points')}`].filter(Boolean).join(' + ') || tr('any pledge')}${t.soldOut ? ` (${tr('full')})` : ''}${t.description ? ` — ${t.description}` : ''}`}</Muted>)}
      {c.viewer.backed ? <Muted>{`${tr('You have pledged')} ${c.viewer.pledgedCredits} ${tr('Credits')} + ${c.viewer.pledgedPoints} ${tr('points')}.`}</Muted> : null}
      {c.viewer.isOwner ? <Muted>{tr('This is your campaign.')}</Muted> : (
        <Button secondary={open} label={open ? tr('CLOSE') : c.viewer.backed ? tr('PLEDGE MORE') : tr('BACK THIS ATHLETE')} onPress={() => setOpen(v => !v)} />
      )}
      {open ? <><PledgeForm c={c} /><Muted>{c.terms}</Muted></> : null}
    </Card>
  );
}

function Campaigns() {
  const [sort, setSort] = useState<'ending' | 'new' | 'funded'>('ending');
  const q = useQuery({ queryKey: ['backing', 'campaigns', sort], queryFn: () => api<{ items: Campaign[] }>(`/backing/campaigns?sort=${sort}`), retry: false });
  return (
    <>
      <Wrap>{(['ending', 'new', 'funded'] as const).map(s => <Chip key={s} label={tr(s === 'ending' ? 'Ending soon' : s === 'new' ? 'Newest' : 'Most funded')} on={sort === s} onPress={() => setSort(s)} />)}</Wrap>
      <Problem error={q.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('No campaigns are open right now.')}</Empty> : null}
      {(q.data?.items ?? []).map(c => <CampaignCard key={c.id} c={c} />)}
    </>
  );
}

function Pledges() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['backing', 'pledges'], queryFn: () => api<{ items: Pledge[] }>('/backing/me/pledges'), retry: false });
  const cancel = useMutation({ mutationFn: (id: string) => api(`/backing/pledges/${enc(id)}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['backing'] }) });
  return (
    <>
      <Problem error={q.error ?? cancel.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('You have not backed anyone yet.')}</Empty> : null}
      {(q.data?.items ?? []).map(p => (
        <Card key={p.pledgeId} title={p.campaignTitle || tr('Campaign')} detail={[`${p.credits} ${tr('Credits')}`, `${p.points} ${tr('points')}`, p.status, p.deadline && `${tr('ends')} ${day(p.deadline)}`].filter(Boolean).join(' · ')}>
          {p.canCancel ? <Button secondary label={tr('CANCEL PLEDGE')} busy={cancel.isPending && cancel.variables === p.pledgeId} onPress={() => cancel.mutate(p.pledgeId)} /> : null}
        </Card>
      ))}
    </>
  );
}

export default function AthleteBacking(_: FeatureProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Campaigns');
  return (
    <>
      <Muted>{tr('Pledge toward a rising athlete and unlock perks such as updates, a shout-out or a Q&A. Nothing rides on a result. Your pledge is held until the deadline; if the goal is missed you get it back.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Campaigns' ? <Campaigns /> : <Pledges />}
    </>
  );
}
