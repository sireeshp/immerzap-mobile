/** One arena contest: the entry form and the leaderboard. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Field, Heading, Loading, money, Muted, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { Leaderboard } from '@/play/Leaderboard';
import { useSession } from '@/state/session';
import { useEngines, type Engine } from '../index';
import { tr } from '@/i18n/tr';

interface Entry { engine_id: string; round_id: string; answers: Record<string, string>; status: string; points?: number; payout_minor?: number }

function Contest({ engine, mine }: { engine: Engine; mine?: Entry }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const fields = engine.input_fields ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(f => [f.id, String(mine?.answers[f.id] ?? f.default ?? '')])));
  const enter = useMutation({
    mutationFn: () => api(`/play/${encodeURIComponent(engine.engineType)}/${encodeURIComponent(engine.engineId)}/enter`, { body: { answers } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['arena', 'mine'] }),
  });
  const closed = (engine.status && engine.status !== 'active') || (!!engine.closes_at && new Date(engine.closes_at) <= new Date());
  // Entry money would be a digital purchase, and there is no store product for it.
  const paid = !!engine.entry_fee_minor && !mine;
  const set = (id: string, value: string) => setAnswers(a => ({ ...a, [id]: value }));

  if (mine?.status === 'settled') {
    return <Muted>{tr('You scored')} {mine.points ?? 0}{mine.payout_minor ? ` and won ${money(mine.payout_minor, engine.currency)}` : ''}.</Muted>;
  }
  if (closed) return <Muted>{tr('Entries are closed.')}</Muted>;
  if (paid) return <Muted>{tr('Entry costs')} {money(engine.entry_fee_minor!, engine.currency)}{tr('. Not sold in the app yet.')}</Muted>;
  return (
    <>
      {fields.map(f => f.options ? (
        <Wrap key={f.id}>
          <Heading>{f.label}</Heading>
          <Wrap>{f.options.map(o => <Chip key={o.value} label={o.label} on={answers[f.id] === o.value} onPress={() => set(f.id, o.value)} />)}</Wrap>
        </Wrap>
      ) : (
        <Field key={f.id} label={f.label} placeholder={f.placeholder} value={answers[f.id]} onChangeText={t => set(f.id, t)} keyboardType={f.type === 'number' ? 'number-pad' : 'default'} />
      ))}
      {mine ? <Muted>{tr('You are in. You can change your answers until entries close.')}</Muted> : null}
      <Problem error={enter.error} />
      <Button
        label={mine ? 'UPDATE ENTRY' : 'ENTER'} busy={enter.isPending}
        disabled={fields.some(f => f.required && !answers[f.id])}
        onPress={() => requireSignIn(signedIn) && enter.mutate()}
      />
    </>
  );
}

export default function ContestScreen() {
  const { type, engineId } = useLocalSearchParams<{ type: string; engineId: string }>();
  const { signedIn } = useSession();
  const engines = useEngines();
  const engine = engines.data?.items.find(e => e.engineId === engineId);
  const base = `/play/${encodeURIComponent(type)}`;
  const entries = useQuery({ queryKey: ['arena', 'mine', type], queryFn: () => api<{ items: Entry[] }>(`${base}/me`), enabled: signedIn });
  const board = useQuery({
    queryKey: ['arena', 'board', engineId],
    queryFn: () => api<{ items: { userId: string; points: number }[] }>(`${base}/${encodeURIComponent(engineId)}/leaderboard`),
  });
  const mine = entries.data?.items.find(e => e.engine_id === engineId && e.round_id === String(engine?.round_id || '1'));

  return (
    <Screen title={engine?.title ?? 'Contest'}>
      {engines.isLoading || (signedIn && entries.isLoading) ? <Loading /> : null}
      <Problem error={engines.error ?? entries.error} />
      {engine && !(signedIn && entries.isLoading) ? (
        <>
          <Muted>{engine.description}</Muted>
          {engine.prize_pool_minor ? <Muted>{tr('Prize pool')} {money(engine.prize_pool_minor, engine.currency)}</Muted> : null}
          <Contest key={mine ? 'in' : 'new'} engine={engine} mine={mine} />
        </>
      ) : null}
      <Heading>{tr('Leaderboard')}</Heading>
      <Problem error={board.error} />
      {board.data ? <Leaderboard rows={board.data.items.map(r => ({ userId: r.userId, score: `${r.points} pts` }))} /> : null}
    </Screen>
  );
}
