/** Beat the Pro on its own: your streak, the weekly table and what you answered. The challenge itself opens at a break in a match. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Card, Chip, Empty, Heading, Loading, Muted, Problem, SignedIn, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Streak { current: number; best: number; answered: number; correct: number; points: number; accuracyPercent: number; pointsToday: number; dailyPointsCap?: number }
interface Row { rank: number; displayName?: string; correct: number; answered: number; points: number; me?: boolean }
interface Hist { challengeId: string; title?: string; correct: boolean; points: number; at?: string }

function Mine() {
  const s = useQuery({ queryKey: ['tactics', 'streak'], retry: false, queryFn: () => api<Streak>('/tactics/me/streak') });
  const h = useQuery({ queryKey: ['tactics', 'history'], retry: false, queryFn: () => api<{ items: Hist[] }>('/tactics/me/history') });
  if (s.isLoading) return <Loading />;
  const d = s.data;
  return (
    <>
      <Problem error={s.error} />
      {d ? (
        d.answered ? (
          <>
            <Card title={`${tr('Streak')}: ${d.current}`} detail={`${tr('Best')} ${d.best} · ${d.correct} ${tr('of')} ${d.answered} ${tr('right')} (${d.accuracyPercent}%)`} />
            <Card title={`${d.pointsToday}${d.dailyPointsCap ? ` / ${d.dailyPointsCap}` : ''} ${tr('Play Points today')}`} detail={`${d.points} ${tr('Play Points in all')}`} />
          </>
        ) : <Empty>{tr('You have not answered one yet. A challenge opens at a break in a live match.')}</Empty>
      ) : null}
      {(h.data?.items ?? []).length ? <><Heading>{tr('Your answers')}</Heading>{h.data!.items.map(i => <Card key={i.challengeId} title={i.title ?? tr('Challenge')} detail={`${i.correct ? tr('Matched the coach') : tr('Differed from the coach')} · +${i.points}`} />)}</> : null}
    </>
  );
}

function Table() {
  const [period, setPeriod] = useState<'weekly' | 'all'>('weekly');
  const q = useQuery({ queryKey: ['tactics', 'board', period], retry: false, queryFn: () => api<{ items: Row[]; myRank: number | null }>(`/tactics/leaderboard?period=${period}`) });
  return (
    <>
      <Wrap><Chip label={tr('This week')} on={period === 'weekly'} onPress={() => setPeriod('weekly')} /><Chip label={tr('All time')} on={period === 'all'} onPress={() => setPeriod('all')} /></Wrap>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !q.data.items.length ? <Empty>{tr('No one is on the table yet.')}</Empty> : null}
      {q.data?.myRank ? <Muted>{`${tr('You are')} #${q.data.myRank}`}</Muted> : null}
      {(q.data?.items ?? []).map(r => <Card key={r.rank} title={`${r.rank}. ${r.displayName ?? tr('Fan')}${r.me ? ` (${tr('you')})` : ''}`} detail={`${r.correct} ${tr('of')} ${r.answered} ${tr('right')} · ${r.points} ${tr('Play Points')}`} />)}
    </>
  );
}

export default function Tactics(_: FeatureProps) {
  const [tab, setTab] = useState<'mine' | 'table'>('mine');
  return (
    <>
      <Body>{tr('At a break in a live match you make the tactical call, then see what the data-driven Ghost coach chose. Free, Play Points only.')}</Body>
      <Wrap><Chip label={tr('My record')} on={tab === 'mine'} onPress={() => setTab('mine')} /><Chip label={tr('Table')} on={tab === 'table'} onPress={() => setTab('table')} /></Wrap>
      {tab === 'mine' ? <SignedIn why={tr('Sign in to see your record.')}><Mine /></SignedIn> : <Table />}
    </>
  );
}
