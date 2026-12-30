/** Off-season games: votes, mock drafts, a practice player market, daily tasks, mood check-ins, streaks and drops for when no match is on. Play Points only. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, Heading, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc, useAct } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Engine { engagementId: string; title: string; description?: string; mechanic: string; category?: string; config?: Record<string, any> }
interface Detail { engine: Engine; content?: { items?: unknown[]; drop?: unknown }; state?: { points?: number; data?: Record<string, any> } }
type Loose = string | Record<string, any>;

const idOf = (x: Loose) => (typeof x === 'string' ? x : String(x.id ?? x.choiceId ?? x.taskId ?? x.itemId ?? x.symbol ?? x.label ?? x.title ?? x.name ?? ''));
const labelOf = (x: Loose) => (typeof x === 'string' ? x : String(x.label ?? x.title ?? x.name ?? x.text ?? idOf(x)));
const NOUN: Record<string, string> = { vote: 'Vote', pick: 'Mock draft', trade: 'Practice market', task: 'Daily tasks', track: 'Check-in', collect: 'Collection', streak: 'Streak', reveal: 'Daily drop', feed: 'Feed' };

function Controls({ d, signedIn }: { d: Detail; signedIn: boolean }) {
  const { engine, state } = d, cfg = engine.config ?? {}, data = state?.data ?? {};
  const act = useAct('engagement');
  const [slots, setSlots] = useState<string[]>([]);
  const [qty, setQty] = useState('1');
  const send = (payload: Record<string, unknown>) => { if (requireSignIn(signedIn)) act.mutate(() => api(`/engagement/${enc(engine.engagementId)}/action`, { body: { action: 'submit', payload } })); };
  const m = engine.mechanic;
  let body: React.ReactNode = null;
  if (m === 'vote') {
    const choices: Loose[] = cfg.choices ?? [];
    body = !choices.length ? <Empty>{tr('Nothing to vote on yet. Check back soon.')}</Empty> : (
      <Wrap>{choices.map(c => <Chip key={idOf(c)} label={labelOf(c)} on={data.vote === idOf(c)} onPress={() => send({ choiceId: idOf(c) })} />)}</Wrap>
    );
  } else if (m === 'pick') {
    const n = Number(cfg.slots ?? 0), saved: string[] = data.picks ?? [];
    const cur = slots.length ? slots : saved;
    body = (
      <>
        {Array.from({ length: n }, (_, i) => <Field key={i} label={`${tr('Pick')} ${i + 1}`} value={cur[i] ?? ''} onChangeText={v => setSlots(Array.from({ length: n }, (_, j) => (j === i ? v : cur[j] ?? '')))} />)}
        <Button label={tr('SAVE MY PICKS')} disabled={!cur.some(x => x?.trim())} busy={act.isPending} onPress={() => send({ picks: cur.map(x => (x ?? '').trim()).filter(Boolean) })} />
      </>
    );
  } else if (m === 'trade') {
    const prices: Record<string, number> = cfg.prices ?? {}, hold: Record<string, number> = data.holdings ?? {};
    const symbols = Object.keys(prices), q = Math.max(1, parseInt(qty, 10) || 1);
    body = !symbols.length ? <Empty>{tr('The market is not open yet: no prices have been set. Check back soon.')}</Empty> : (
      <>
        <Muted>{`${tr('Practice balance')}: ${data.cash ?? cfg.startingCash ?? 0} · ${tr('These are practice units, not Play Points.')}`}</Muted>
        <Field label={tr('Quantity')} value={qty} onChangeText={setQty} keyboardType="number-pad" />
        {symbols.map(s => (
          <Card key={s} title={s} detail={`${tr('Price')} ${prices[s]} · ${tr('You hold')} ${hold[s] ?? 0}`}>
            <Wrap><Button label={tr('BUY')} busy={act.isPending} onPress={() => send({ symbol: s, side: 'buy', qty: q })} /><Button secondary label={tr('SELL')} disabled={!hold[s]} busy={act.isPending} onPress={() => send({ symbol: s, side: 'sell', qty: q })} /></Wrap>
          </Card>
        ))}
      </>
    );
  } else if (m === 'task') {
    const tasks: Loose[] = cfg.tasks ?? [], done: string[] = data.completed ?? [];
    body = !tasks.length ? <Empty>{tr('No tasks today. Check back soon.')}</Empty> : (
      <>{tasks.map(t => <Card key={idOf(t)} title={labelOf(t)} detail={done.includes(idOf(t)) ? `\u2713 ${tr('Done')}` : `+${cfg.pointsPerTask ?? 0} ${tr('Points')}`}>
        {!done.includes(idOf(t)) ? <Button label={tr('MARK DONE')} busy={act.isPending} onPress={() => send({ taskId: idOf(t) })} /> : null}</Card>)}</>
    );
  } else if (m === 'track') {
    const scale: string[] = cfg.scale ?? [], last = (data.entries ?? []).slice(-5).reverse() as { day: string; value: string }[];
    body = (
      <>
        <Wrap>{scale.map(s => <Chip key={s} label={s.replace(/_/g, ' ')} on={last[0]?.value === s} onPress={() => send({ value: s })} />)}</Wrap>
        {last.length ? <Muted>{last.map(e => `${e.day}: ${e.value.replace(/_/g, ' ')}`).join(' · ')}</Muted> : <Muted>{tr('No check-ins yet.')}</Muted>}
      </>
    );
  } else if (m === 'collect') {
    const items: Loose[] = cfg.items ?? [], own: string[] = data.collection ?? [];
    body = !items.length ? <Empty>{tr('Nothing to collect yet. Check back soon.')}</Empty> : (
      <Wrap>{items.map(i => <Chip key={idOf(i)} label={`${own.includes(idOf(i)) ? '\u2713 ' : ''}${labelOf(i)}`} on={own.includes(idOf(i))} onPress={() => send({ itemId: idOf(i) })} />)}</Wrap>
    );
  } else if (m === 'streak') {
    body = (
      <>
        <Heading>{`${tr('Streak')}: ${data.streak ?? 0} ${tr('days')}`}</Heading>
        <Button label={data.lastDay === new Date().toISOString().slice(0, 10) ? `\u2713 ${tr('CHECKED IN TODAY')}` : tr('CHECK IN TODAY')} busy={act.isPending} onPress={() => send({})} />
      </>
    );
  } else {
    const list = m === 'reveal' ? (d.content?.drop ? [d.content.drop as Loose] : []) : ((d.content?.items ?? []) as Loose[]);
    body = !list.length ? <Empty>{tr('Nothing here yet. Check back soon.')}</Empty> : <>{list.map((x, i) => <Card key={i} title={labelOf(x)} detail={typeof x === 'object' ? (x.description ?? x.text ?? x.summary) : undefined} />)}</>;
  }
  return (
    <>
      {body}
      <Problem error={act.error} />
      {act.data ? <Muted>{(act.data as { pointsAwarded?: number }).pointsAwarded ? `+${(act.data as { pointsAwarded: number }).pointsAwarded} ${tr('Play Points')}` : tr('Saved.')}</Muted> : null}
    </>
  );
}

function Standings({ id, mechanic }: { id: string; mechanic: string }) {
  const q = useQuery({ queryKey: ['engagement', 'board', id], queryFn: () => api<{ type: string; results: Record<string, any>[] }>(`/engagement/${enc(id)}/leaderboard`) });
  if (['feed', 'reveal'].includes(mechanic)) return null;
  if (!q.data?.results.length) return <Muted>{tr('No one has played yet. Be first on the board.')}</Muted>;
  return (
    <>
      <Heading>{tr(q.data.type === 'tally' ? 'Community votes' : 'Standings')}</Heading>
      {q.data.results.slice(0, 10).map((r, i) => <Muted key={i}>{`${i + 1}. ${r.choiceId ? `${r.choiceId} · ${r.votes} ${tr('votes')}` : `${tr('Player')} · ${r.portfolioValue ?? r.points ?? 0}`}`}</Muted>)}
    </>
  );
}

function One({ id, back, signedIn }: { id: string; back: () => void; signedIn: boolean }) {
  const q = useQuery({ queryKey: ['engagement', 'one', id, signedIn], queryFn: () => api<Detail>(`/engagement/${enc(id)}`) });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const e = q.data.engine;
  return (
    <>
      <Button secondary label={`\u2190 ${tr('ALL GAMES')}`} onPress={back} />
      <Heading>{e.title}</Heading>
      <Muted>{e.description ?? ''}</Muted>
      {q.data.state?.points ? <Muted>{`${tr('You have earned')} ${q.data.state.points} ${tr('Play Points here')}`}</Muted> : null}
      <Controls d={q.data} signedIn={signedIn} />
      <Standings id={id} mechanic={e.mechanic} />
    </>
  );
}

export default function Engagement(_: FeatureProps) {
  const { signedIn } = useSession();
  const [open, setOpen] = useState<string>();
  const list = useQuery({ queryKey: ['engagement', 'list'], queryFn: () => api<{ items: Engine[] }>('/engagement') });
  if (open) return <One id={open} back={() => setOpen(undefined)} signedIn={signedIn} />;
  return (
    <>
      <Muted>{tr('Games for when there is no match on: vote, draft, check in daily and climb the boards. You earn Play Points, which have no cash value.')}</Muted>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Empty>{tr('Nothing is running right now.')}</Empty> : null}
      {(list.data?.items ?? []).map(e => <Card key={e.engagementId} title={e.title} detail={`${tr(NOUN[e.mechanic] ?? 'Game')}${e.description ? ` · ${e.description}` : ''}`} onPress={() => setOpen(e.engagementId)} />)}
    </>
  );
}
