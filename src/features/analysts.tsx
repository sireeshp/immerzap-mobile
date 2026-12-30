/** Analyst channels: verified predictors sell breakdowns and a VIP room for Credits. Browse, my passes, and opening a channel if eligible. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Empty, Field, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { day } from '@/shop/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Pass { passId: string; channelId: string; kind: string; credits: number; expiresAt: string; autoRenew: boolean; status: string; live?: boolean; channelName?: string }
interface Channel {
  channelId: string; name: string; ownerName?: string; bio: string; sport: string; subscribers: number; posts: number; hasVipRoom: boolean; isMine?: boolean;
  passes: { monthly: { credits: number; days: number }; tournament: { credits: number; days: number; label: string } };
  viewer?: { isOwner: boolean; hasPass: boolean; pass: Pass | null };
}
interface Post { postId: string; title: string; unlockCredits: number; locked?: boolean; body?: string; picks?: { label: string; note?: string }[]; pickCount: number }
interface Elig { eligible: boolean; reason: string | null; settledPicks: number; accuracyPercent: number; required: { settledPicks: number; accuracyPercent: number }; channelId: string | null }
const TABS = ['Channels', 'My passes', 'My channel'] as const;

function Posts({ id }: { id: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['analyst-channel', id], queryFn: () => api<{ items: Post[] }>(`/analysts/channels/${enc(id)}`), retry: false });
  const unlock = useMutation({ mutationFn: (p: string) => api(`/analysts/posts/${enc(p)}/unlock`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: ['analyst-channel', id] }) });
  return (
    <>
      <Problem error={q.error ?? unlock.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('No breakdowns posted yet.')}</Empty> : null}
      {(q.data?.items ?? []).map(p => (
        <Card key={p.postId} title={p.title} detail={p.locked ? `${tr('Locked')} · ${p.pickCount} ${tr('picks')}` : undefined}>
          {p.locked ? (
            p.unlockCredits ? <Button secondary label={`${tr('UNLOCK FOR')} ${p.unlockCredits} ${tr('CREDITS')}`} busy={unlock.isPending && unlock.variables === p.postId} onPress={() => unlock.mutate(p.postId)} />
              : <Muted>{tr('For channel pass holders only.')}</Muted>
          ) : <><Body>{p.body}</Body>{(p.picks ?? []).map((k, n) => <Muted key={n}>{`• ${k.label}${k.note ? ` — ${k.note}` : ''}`}</Muted>)}</>}
        </Card>
      ))}
    </>
  );
}

function ChannelCard({ c }: { c: Channel }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const buy = useMutation({
    mutationFn: (kind: 'monthly' | 'tournament') => api(`/analysts/channels/${enc(c.channelId)}/passes`, { body: { kind, autoRenew: false } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['analyst-channels'] }); client.invalidateQueries({ queryKey: ['analyst-passes'] }); client.invalidateQueries({ queryKey: ['analyst-channel', c.channelId] }); },
  });
  const p = c.passes;
  return (
    <Card title={c.name} detail={[c.isMine ? tr('Your channel') : c.ownerName, c.sport, `${c.subscribers} ${tr('members')}`, `${c.posts} ${tr('breakdowns')}`].filter(Boolean).join(' · ')}>
      {c.bio ? <Muted>{c.bio}</Muted> : null}
      {c.viewer?.isOwner ? <Muted>{tr('This is your channel.')}</Muted> : c.viewer?.hasPass ? <Muted>{`${tr('You have a pass until')} ${day(c.viewer.pass?.expiresAt)}.`}</Muted> : (
        <Wrap>
          {p.monthly.credits ? <Button label={`${tr('MONTHLY')} · ${p.monthly.credits} ${tr('CREDITS')}`} busy={buy.isPending && buy.variables === 'monthly'} onPress={() => buy.mutate('monthly')} /> : null}
          {p.tournament.credits ? <Button secondary label={`${p.tournament.label || tr('TOURNAMENT')} · ${p.tournament.credits} ${tr('CREDITS')}`} busy={buy.isPending && buy.variables === 'tournament'} onPress={() => buy.mutate('tournament')} /> : null}
        </Wrap>
      )}
      {!p.monthly.credits && !p.tournament.credits ? <Muted>{tr('No pass for sale. Breakdowns can be unlocked one by one.')}</Muted> : null}
      <Problem error={buy.error} />
      <Button secondary label={open ? tr('HIDE BREAKDOWNS') : tr('SEE BREAKDOWNS')} onPress={() => setOpen(v => !v)} />
      {open ? <Posts id={c.channelId} /> : null}
    </Card>
  );
}

function Browse() {
  const q = useQuery({ queryKey: ['analyst-channels'], queryFn: () => api<{ items: Channel[] }>('/analysts/channels'), retry: false });
  return (
    <>
      <Problem error={q.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('No analyst channels yet. Verified predictors can open one.')}</Empty> : null}
      {(q.data?.items ?? []).map(c => <ChannelCard key={c.channelId} c={c} />)}
    </>
  );
}

function Passes() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['analyst-passes'], queryFn: () => api<{ items: Pass[] }>('/analysts/passes/mine'), retry: false });
  const cancel = useMutation({ mutationFn: (id: string) => api(`/analysts/passes/${enc(id)}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['analyst-passes'] }) });
  return (
    <>
      <Problem error={q.error ?? cancel.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('You have no channel passes yet.')}</Empty> : null}
      {(q.data?.items ?? []).map(p => (
        <Card key={p.passId} title={p.channelName || tr('Channel')} detail={`${p.kind} · ${p.credits} ${tr('Credits')} · ${p.live ? tr('until') : tr('ended')} ${day(p.expiresAt)}`}>
          {p.live && p.autoRenew && p.status === 'active' ? <Button secondary label={tr('STOP RENEWING')} busy={cancel.isPending && cancel.variables === p.passId} onPress={() => cancel.mutate(p.passId)} /> : null}
          {p.live && !p.autoRenew ? <Muted>{tr('Will not renew. Nothing is refunded for the time left.')}</Muted> : null}
        </Card>
      ))}
    </>
  );
}

function Mine() {
  const client = useQueryClient();
  const e = useQuery({ queryKey: ['analyst-eligibility'], queryFn: () => api<Elig>('/analysts/eligibility'), retry: false });
  const [f, setF] = useState({ name: '', bio: '', sport: '', monthly: '', tournament: '', label: '' });
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: k === 'monthly' || k === 'tournament' ? v.replace(/\D/g, '') : v }));
  const open = useMutation({
    mutationFn: () => api('/analysts/channels', { body: { name: f.name.trim(), bio: f.bio.trim(), sport: f.sport.trim().toLowerCase(), passMonthlyCredits: Number(f.monthly || 0), passTournamentCredits: Number(f.tournament || 0), tournamentLabel: f.label.trim() } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['analyst-eligibility'] }); client.invalidateQueries({ queryKey: ['analyst-channels'] }); },
  });
  const d = e.data;
  return (
    <>
      <Problem error={e.error} />
      {e.isLoading ? <Loading /> : null}
      {d ? (
        <Card title={d.channelId ? tr('You have a channel') : d.eligible ? tr('You can open a channel') : tr('Not yet')} detail={d.reason}>
          <Muted>{`${tr('Your record')}: ${d.settledPicks} ${tr('settled picks')} · ${d.accuracyPercent}% · ${tr('needed')}: ${d.required.settledPicks} ${tr('at')} ${d.required.accuracyPercent}%`}</Muted>
        </Card>
      ) : null}
      {d?.channelId ? <Muted>{tr('Your channel shows in the Channels tab. Posting breakdowns and sales numbers are not in this screen yet.')}</Muted> : null}
      {d?.eligible && !d.channelId ? (
        <>
          <Heading>{tr('Open your channel')}</Heading>
          <Field label={tr('Channel name (3 to 50 characters)')} value={f.name} onChangeText={set('name')} maxLength={50} />
          <Field label={tr('About you')} value={f.bio} onChangeText={set('bio')} maxLength={300} multiline />
          <Field label={tr('Sport, such as cricket')} value={f.sport} onChangeText={set('sport')} autoCapitalize="none" maxLength={20} />
          <Field label={tr('Monthly pass in Credits (blank for none)')} value={f.monthly} onChangeText={set('monthly')} keyboardType="number-pad" />
          <Field label={tr('Tournament pass in Credits (blank for none)')} value={f.tournament} onChangeText={set('tournament')} keyboardType="number-pad" />
          {f.tournament ? <Field label={tr('Tournament name')} value={f.label} onChangeText={set('label')} maxLength={40} /> : null}
          <Muted>{tr('Fans pay in Credits. Passes are not a promise of results.')}</Muted>
          <Button label={tr('OPEN CHANNEL')} busy={open.isPending} disabled={f.name.trim().length < 3} onPress={() => open.mutate()} />
          <Problem error={open.error} />
        </>
      ) : null}
    </>
  );
}

export default function Analysts(_: FeatureProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Channels');
  return (
    <>
      <Muted>{tr('Verified predictors sell match breakdowns and a VIP room for Credits. A pass opens every breakdown in the channel for its length.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Channels' ? <Browse /> : tab === 'My passes' ? <Passes /> : <Mine />}
    </>
  );
}
