/** One daily game. What it offers comes from the server's config. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, Heading, Loading, Muted, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { Leaderboard } from '@/play/Leaderboard';
import { useSession } from '@/state/session';
import type { Engagement } from './index';
import { tr } from '@/i18n/tr';

interface State {
  points: number;
  data: {
    vote?: string; picks?: string[]; completed?: string[]; collection?: string[]; streak?: number;
    entries?: { day: string; value: string }[]; cash?: number; holdings?: Record<string, number>;
  };
}
interface Detail { engine: Engagement; state?: State; content?: { items?: unknown[]; drop?: unknown } }
interface Board { type: string; results: { userId?: string; choiceId?: string; votes?: number; points?: number; portfolioValue?: number }[] }
type Act = (payload: object) => void;

/** Config entries are plain strings or objects with an id and some text. */
function read(item: unknown) {
  if (typeof item !== 'object' || !item) return { id: String(item), label: String(item) };
  const o = item as Record<string, unknown>;
  const id = String(o.id ?? o.choiceId ?? o.taskId ?? o.itemId ?? o.title ?? '');
  return { id, label: String(o.label ?? o.title ?? o.name ?? o.text ?? id) };
}

const Nothing = () => <Muted>{tr('Nothing to play here yet. Check back soon.')}</Muted>;

function Picks({ slots, saved, act }: { slots: number; saved: string[]; act: Act }) {
  const [picks, setPicks] = useState(() => Array.from({ length: slots }, (_, i) => saved[i] ?? ''));
  return (
    <>
      {picks.map((p, i) => <Field key={i} label={`Pick ${i + 1}`} value={p} maxLength={60} onChangeText={t => setPicks(picks.map((x, j) => (j === i ? t : x)))} />)}
      <Button label={tr('SAVE PICKS')} disabled={picks.some(p => !p.trim())} onPress={() => act({ picks: picks.map(p => p.trim()) })} />
    </>
  );
}

function Play({ engine, state, act }: { engine: Engagement; state?: State; act: Act }) {
  const { config, mechanic } = engine;
  const data = state?.data ?? {};
  if (mechanic === 'streak') {
    return (
      <>
        <Body>{tr('Streak:')} {data.streak ?? 0} {tr('days')}</Body>
        <Button label={tr('CHECK IN TODAY')} onPress={() => act({})} />
      </>
    );
  }
  if (mechanic === 'pick') return <Picks slots={config.slots ?? 5} saved={data.picks ?? []} act={act} />;
  if (mechanic === 'track') {
    const latest = data.entries?.at(-1);
    return (
      <>
        <Wrap>{config.scale?.map(v => <Chip key={v} label={v.replace('_', ' ')} on={latest?.value === v} onPress={() => act({ value: v })} />)}</Wrap>
        {latest ? <Muted>{tr('Last logged')} {latest.value.replace('_', ' ')} {tr('on')} {latest.day}</Muted> : null}
      </>
    );
  }
  if (mechanic === 'trade') {
    const symbols = Object.keys(config.prices ?? {});
    if (!symbols.length) return <Nothing />;
    return (
      <>
        <Body>{tr('Cash')} {data.cash ?? config.startingCash ?? 0} {tr('(game money)')}</Body>
        {symbols.map(s => (
          <Card key={s} title={s} detail={`Price ${config.prices![s]} · you hold ${data.holdings?.[s] ?? 0}`}>
            <Wrap>
              <Chip label={tr('Buy 1')} onPress={() => act({ symbol: s, side: 'buy', qty: 1 })} />
              <Chip label={tr('Sell 1')} disabled={!data.holdings?.[s]} onPress={() => act({ symbol: s, side: 'sell', qty: 1 })} />
            </Wrap>
          </Card>
        ))}
      </>
    );
  }
  const items = ((mechanic === 'vote' ? config.choices : mechanic === 'task' ? config.tasks : config.items) ?? []).map(read);
  if (!items.length) return <Nothing />;
  const key = mechanic === 'vote' ? 'choiceId' : mechanic === 'task' ? 'taskId' : 'itemId';
  const done = mechanic === 'vote' ? [data.vote] : (mechanic === 'task' ? data.completed : data.collection) ?? [];
  return <Wrap>{items.map(i => <Chip key={i.id} label={i.label} on={done.includes(i.id)} onPress={() => act({ [key]: i.id })} />)}</Wrap>;
}

export default function DailyGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useQueryClient();
  const { signedIn } = useSession();
  const path = `/engagement/${encodeURIComponent(id)}`;
  const detail = useQuery({ queryKey: ['engagement', id], queryFn: () => api<Detail>(path) });
  const board = useQuery({ queryKey: ['engagement', id, 'board'], queryFn: () => api<Board>(`${path}/leaderboard`) });
  const submit = useMutation({
    mutationFn: (payload: object) => api<{ pointsAwarded: number }>(`${path}/action`, { body: { payload } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['engagement', id] }),
  });
  const act: Act = payload => { if (requireSignIn(signedIn) && !submit.isPending) submit.mutate(payload); };

  const d = detail.data;
  const readOnly = d?.engine.mechanic === 'feed' || d?.engine.mechanic === 'reveal';
  const shown = d?.content?.drop ? [d.content.drop] : d?.content?.items ?? [];

  return (
    <Screen title={d?.engine.title ?? 'Daily game'}>
      {detail.isLoading ? <Loading /> : null}
      <Problem error={detail.error ?? submit.error} />
      {d ? (
        <>
          <Muted>{d.engine.description}</Muted>
          {readOnly ? (
            shown.length ? shown.map((item, i) => <Card key={i} title={read(item).label} />) : <Nothing />
          ) : (
            <>
              {/* Remount once saved state arrives so the form starts from it. */}
              <Play key={d.state ? 'saved' : 'new'} engine={d.engine} state={d.state} act={act} />
              {d.state ? <Muted>{tr('Your points:')} {d.state.points}{submit.data?.pointsAwarded ? ` (+${submit.data.pointsAwarded})` : ''}</Muted> : null}
              <Heading>{tr('Community')}</Heading>
              {board.data?.type === 'tally' ? (
                board.data.results.map(r => <Body key={r.choiceId}>{read(d.engine.config.choices?.map(read).find(c => c.id === r.choiceId)?.label ?? r.choiceId).label}: {r.votes} {tr('votes')}</Body>)
              ) : board.data ? (
                <Leaderboard rows={board.data.results.map(r => ({ userId: r.userId!, score: r.portfolioValue != null ? `${r.portfolioValue}` : `${r.points} pts` }))} />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
