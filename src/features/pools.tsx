/** Friend pools: ask a question, everyone backs an answer with Play Points, and those who called it right share the pot. Points have no cash value. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, Heading, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc, useAct, when } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Option { optionId: string; label: string; staked: number; payoutMultiple: number | null; winner: boolean }
interface Pool {
  poolId: string; question: string; status: string; closesAt: string; decidedBy: string; minStake: number; maxStake: number; pool: number; prizePool: number;
  options: Option[]; createdBy?: string | null; mine?: boolean | null; kind: string; code?: string; currency: string;
}
interface Stake { optionLabel?: string; closesAt?: string; matchId?: string | null; stakeId: string; poolId: string; question: string; option: string; amount: number; paid: number; status: string; won: boolean | null }

const TABS = ['Open', 'My picks', 'Start or join'] as const;
type Tab = (typeof TABS)[number];
const HOURS = [1, 6, 24, 72];

function PoolCard({ p, signedIn }: { p: Pool; signedIn: boolean }) {
  const act = useAct('pools');
  const [pick, setPick] = useState<string>();
  const [amount, setAmount] = useState(String(p.minStake));
  const open = p.status === 'open' && new Date(p.closesAt).getTime() > Date.now();
  const n = parseInt(amount, 10);
  const decide = (body: { optionId?: string; void?: boolean }) => act.mutate(() => api(`/pools/${enc(p.poolId)}/decide`, { body }));
  return (
    <Card title={p.question} detail={`${open ? `${tr('Closes')} ${when(p.closesAt)}` : tr(p.status)} · ${tr('pot')} ${p.prizePool} ${tr('Points')}${p.createdBy ? ` · ${tr('by')} ${p.createdBy}` : ''}`}>
      <Wrap>
        {p.options.map(o => (
          <Chip key={o.optionId} label={`${o.winner ? '\u2713 ' : ''}${o.label} · ${o.staked}${o.payoutMultiple ? ` · ${o.payoutMultiple}x` : ''}`} on={pick === o.optionId} disabled={!open} onPress={() => setPick(o.optionId)} />
        ))}
      </Wrap>
      {p.code ? <Muted>{`${tr('Share this code with friends')}: ${p.code}`}</Muted> : null}
      {open ? (
        <>
          <Field label={`${tr('Points to back it with')} (${p.minStake}\u2013${p.maxStake})`} value={amount} onChangeText={setAmount} keyboardType="number-pad" />
          <Button label={pick ? tr('BACK THIS ANSWER') : tr('CHOOSE AN ANSWER')} disabled={!pick || !(n >= p.minStake && n <= p.maxStake)} busy={act.isPending}
            onPress={() => { if (requireSignIn(signedIn)) act.mutate(() => api(`/pools/${enc(p.poolId)}/stake`, { body: { optionId: pick, amount: n } })); }} />
        </>
      ) : null}
      {p.mine && p.decidedBy === 'creator' && p.status !== 'settled' && p.status !== 'void' ? (
        <>
          <Muted>{tr('You asked this one, so you name the answer once it is known.')}</Muted>
          <Wrap>
            {p.options.map(o => <Button key={o.optionId} secondary label={`${tr('ANSWER')}: ${o.label}`} busy={act.isPending} onPress={() => decide({ optionId: o.optionId })} />)}
            <Button secondary label={tr('CANCEL POOL')} busy={act.isPending} onPress={() => decide({ void: true })} />
          </Wrap>
        </>
      ) : null}
      <Problem error={act.error} />
    </Card>
  );
}

function Start({ signedIn }: { signedIn: boolean }) {
  const act = useAct('pools');
  const [question, setQuestion] = useState(''), [opts, setOpts] = useState(['', '', '', '']), [hours, setHours] = useState(24), [code, setCode] = useState('');
  const [made, setMade] = useState<Pool>(), [found, setFound] = useState<Pool>();
  const look = useAct();
  const labels = opts.map(o => o.trim()).filter(Boolean);
  const can = question.trim().length >= 8 && labels.length >= 2 && new Set(labels.map(l => l.toLowerCase())).size === labels.length;
  const create = () => act.mutate(async () => {
    setMade(await api<Pool>('/pools', { body: { question: question.trim(), options: labels, currency: 'points', decide: 'creator', kind: 'private', closesAt: new Date(Date.now() + hours * 3600_000).toISOString() } }));
    setQuestion(''); setOpts(['', '', '', '']);
  });
  return (
    <>
      <Card title={tr('Join a friend\u2019s pool')}>
        <Field label={tr('Pool code')} value={code} onChangeText={setCode} autoCapitalize="characters" />
        <Button label={tr('FIND POOL')} disabled={!code.trim()} busy={look.isPending} onPress={() => look.mutate(async () => setFound(await api<Pool>(`/pools/code/${enc(code.trim())}`)))} />
        <Problem error={look.error} />
      </Card>
      {found ? <PoolCard p={found} signedIn={signedIn} /> : null}
      <Card title={tr('Ask your own question')} detail={tr('Private: only people with your code can join. You name the answer when it is known.')}>
        <Field label={tr('Question (at least 8 letters)')} value={question} onChangeText={setQuestion} maxLength={200} />
        {opts.map((o, i) => <Field key={i} label={`${tr('Answer')} ${i + 1}${i < 2 ? '' : ` (${tr('optional')})`}`} value={o} onChangeText={v => setOpts(opts.map((x, j) => (j === i ? v : x)))} maxLength={60} />)}
        <Muted>{tr('Closes in')}</Muted>
        <Wrap>{HOURS.map(h => <Chip key={h} label={h < 24 ? `${h} ${tr('h')}` : `${h / 24} ${tr(h === 24 ? 'day' : 'days')}`} on={hours === h} onPress={() => setHours(h)} />)}</Wrap>
        <Button label={tr('CREATE POOL')} disabled={!can} busy={act.isPending} onPress={() => { if (requireSignIn(signedIn)) create(); }} />
        <Problem error={act.error} />
      </Card>
      {made ? <><Heading>{tr('Your new pool')}</Heading><PoolCard p={made} signedIn={signedIn} /></> : null}
    </>
  );
}

export default function Pools(_: FeatureProps) {
  const { signedIn } = useSession();
  const [tab, setTab] = useState<Tab>('Open');
  const list = useQuery({ queryKey: ['pools', 'open'], enabled: signedIn, queryFn: () => api<{ items: Pool[] }>('/pools') });
  const made = useQuery({ queryKey: ['pools', 'created'], enabled: signedIn && tab === 'My picks', retry: false, queryFn: () => api<{ items: Pool[] }>('/pools/created') });
  const mine = useQuery({ queryKey: ['pools', 'mine'], enabled: signedIn && tab === 'My picks', queryFn: () => api<{ items: Stake[] }>('/pools/mine') });
  return (
    <>
      <Muted>{tr('Back an answer with Play Points. When the question is settled, the people who called it right share the pot. Points have no cash value.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Open' ? (
        <>
          {list.isLoading ? <Loading /> : null}
          <Problem error={list.error} />
          {list.data && !list.data.items.length ? <Empty>{tr('No public pools are open. Start your own from the next tab and share the code.')}</Empty> : null}
          {(list.data?.items ?? []).map(p => <PoolCard key={p.poolId} p={p} signedIn={signedIn} />)}
        </>
      ) : null}
      {tab === 'My picks' ? (
        <>
          {(made.data?.items ?? []).length ? <><Heading>{tr('Pools I started')}</Heading>{made.data!.items.map(p => <PoolCard key={p.poolId} p={{ ...p, mine: true }} signedIn={signedIn} />)}<Heading>{tr('Answers I backed')}</Heading></> : null}
          {mine.isLoading ? <Loading /> : null}
          <Problem error={mine.error} />
          {mine.data && !mine.data.items.length ? <Empty>{tr('You have not backed an answer yet.')}</Empty> : null}
          {(mine.data?.items ?? []).map(s => (
            <Card key={s.stakeId} title={s.question} detail={`${tr('You backed')} ${s.optionLabel ? `\u201C${s.optionLabel}\u201D with ` : ''}${s.amount} ${tr('Points')} ·${s.won == null ? tr(s.status) : s.won ? `${tr('called it')} · +${s.paid}` : tr('missed')}`} />
          ))}
        </>
      ) : null}
      {tab === 'Start or join' ? <Start signedIn={signedIn} /> : null}
    </>
  );
}
