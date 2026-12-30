/** Replay parties: host a famous match from history as if it were live, and predict it with friends on a party table. Party points only. */
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, go, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc, useAct, when } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Classic { id: string; title: string; sport: string; blurb: string; window?: string | null; priceCredits: number; playable: boolean }
interface Party {
  id: string; title: string; sport: string; status: string; startsAt: string; hostName?: string; members: number; maxMembers: number; joined: boolean; isHost: boolean;
  matchId?: string; code?: string; note?: string;
}
interface Board { items: { userId?: string; displayName?: string; name?: string; points?: number; rank?: number }[] }

const TABS = ['Classics', 'My parties', 'Join with a code'] as const;
type Tab = (typeof TABS)[number];
const STATUS: Record<string, string> = { building: 'Getting ready', scheduled: 'Starts soon', live: 'Live now', finished: 'Finished', cancelled: 'Cancelled', failed: 'Failed' };

function Leaderboard({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['replays', 'board', id], queryFn: () => api<Board>(`/replays/parties/${enc(id)}/leaderboard`), refetchInterval: 15_000 });
  if (q.isLoading) return <Loading />;
  if (q.error) return <Problem error={q.error} />;
  if (!q.data?.items.length) return <Muted>{tr('No picks on the table yet.')}</Muted>;
  return <>{q.data.items.map((r, i) => <Muted key={r.userId ?? i}>{`${r.rank ?? i + 1}. ${r.displayName ?? r.name ?? tr('A friend')} · ${r.points ?? 0} ${tr('pts')}`}</Muted>)}</>;
}

function PartyCard({ p, signedIn }: { p: Party; signedIn: boolean }) {
  const act = useAct('replays');
  const [board, setBoard] = useState(false);
  const [copied, setCopied] = useState(false);
  const post = (path: string) => act.mutate(() => api(`/replays/parties/${enc(p.id)}/${path}`, { method: 'POST' }));
  const ended = ['finished', 'cancelled', 'failed'].includes(p.status);
  return (
    <Card title={p.title} detail={`${tr(STATUS[p.status] ?? p.status)} · ${when(p.startsAt)} · ${p.members}/${p.maxMembers} ${tr('players')}${p.hostName ? ` · ${tr('host')} ${p.hostName}` : ''}`}>
      {p.joined && p.matchId && !ended ? <Button label={tr('OPEN THE MATCH')} onPress={() => go(`/match/${enc(p.matchId!)}`)} /> : null}
      {p.joined && p.code ? <Button secondary label={copied ? `\u2713 ${tr('COPIED')}` : `${tr('COPY INVITE CODE')} ${p.code}`} onPress={async () => { await Clipboard.setStringAsync(p.code!); setCopied(true); setTimeout(() => setCopied(false), 2000); }} /> : null}
      {!p.joined && !ended ? <Button label={tr('JOIN PARTY')} busy={act.isPending} onPress={() => { if (requireSignIn(signedIn)) post('join'); }} /> : null}
      {p.isHost && p.status === 'scheduled' ? <Button secondary label={tr('START NOW')} busy={act.isPending} onPress={() => post('start')} /> : null}
      {p.isHost && ['scheduled', 'building'].includes(p.status) ? <Button secondary label={tr('CANCEL AND REFUND')} busy={act.isPending} onPress={() => post('cancel')} /> : null}
      {p.joined ? <Button secondary label={board ? tr('HIDE PARTY TABLE') : tr('PARTY TABLE')} onPress={() => setBoard(!board)} /> : null}
      {board ? <Leaderboard id={p.id} /> : null}
      {p.status === 'building' ? <Muted>{tr('The replay is being prepared. This takes about a minute.')}</Muted> : null}
      <Problem error={act.error} />
    </Card>
  );
}

function Classics({ signedIn, toMine }: { signedIn: boolean; toMine: () => void }) {
  const act = useAct('replays');
  const [name, setName] = useState('');
  const q = useQuery({ queryKey: ['replays', 'classics'], queryFn: () => api<{ items: Classic[]; note?: string }>('/replays/classics') });
  const host = (c: Classic) => act.mutate(async () => { await api('/replays/parties', { body: { classicId: c.id, name: name.trim() } }); toMine(); });
  return (
    <>
      <Field label={tr('Name your party (optional)')} value={name} onChangeText={setName} maxLength={60} />
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !q.data.items.length ? <Empty>{tr('No classic matches are ready to host yet.')}</Empty> : null}
      {(q.data?.items ?? []).map(c => (
        <Card key={c.id} title={c.title} detail={`${c.sport}${c.window ? ` · ${c.window}` : ''} · ${c.priceCredits ? `${c.priceCredits} ${tr('Credits')}` : tr('Free to host')}`}>
          {c.blurb ? <Muted>{c.blurb}</Muted> : null}
          <Button label={c.playable ? tr('HOST A PARTY') : tr('NOT PLAYABLE YET')} disabled={!c.playable} busy={act.isPending}
            onPress={() => { if (requireSignIn(signedIn)) host(c); }} />
        </Card>
      ))}
      <Problem error={act.error} />
    </>
  );
}

function ByCode({ signedIn }: { signedIn: boolean }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<Party>();
  const look = useAct();
  return (
    <>
      <Field label={tr('Party code from a friend')} value={code} onChangeText={setCode} autoCapitalize="characters" />
      <Button label={tr('FIND PARTY')} disabled={!code.trim()} busy={look.isPending} onPress={() => look.mutate(async () => setFound(await api<Party>(`/replays/parties/code/${enc(code.trim())}`)))} />
      <Problem error={look.error} />
      {found ? <PartyCard p={found} signedIn={signedIn} /> : null}
    </>
  );
}

export default function ReplayParty(_: FeatureProps) {
  const { signedIn } = useSession();
  const [tab, setTab] = useState<Tab>('Classics');
  const mine = useQuery({ queryKey: ['replays', 'mine'], enabled: signedIn && tab === 'My parties', queryFn: () => api<{ items: Party[] }>('/replays/parties/mine'), refetchInterval: 20_000 });
  return (
    <>
      <Muted>{tr('Pick a famous match from history, host it as if it were live, and call it ball by ball with friends. Party points only: they do not change your Play Points.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Classics' ? <Classics signedIn={signedIn} toMine={() => setTab('My parties')} /> : null}
      {tab === 'My parties' ? (
        <>
          {mine.isLoading ? <Loading /> : null}
          <Problem error={mine.error} />
          {mine.data && !mine.data.items.length ? <Empty>{tr('No parties yet. Host one from Classics or join with a friend\u2019s code.')}</Empty> : null}
          {(mine.data?.items ?? []).map(p => <PartyCard key={p.id} p={p} signedIn={signedIn} />)}
        </>
      ) : null}
      {tab === 'Join with a code' ? <ByCode signedIn={signedIn} /> : null}
    </>
  );
}
