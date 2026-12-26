/** One live table. The server runs the clock and draws the result; this shows it and takes bets. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessNotice, useNeedsCheck } from '@/api/access';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { Body, Button, Card, Chip, Field, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed, Wrap } from '@/components/ui';
import { options, resultLine, words, type LiveBet, type LiveState, type LiveTable } from '@/casino/bets';
import { Paytable, type Layout } from '@/play/Paytable';
import { PlaySafe } from '@/play/PlaySafe';
import { GameBoard, Tabs, useLandscape } from '@/components/layout';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

const PHASE = { betting: 'Place your bets', closed: 'No more bets', flying: 'Flying', result: 'Result' };

function Table({ table }: { table: LiveTable & Layout }) {
  const client = useQueryClient();
  useLandscape();
  const path = `/casino/tables/${encodeURIComponent(table.tableId)}`;
  const key = ['live-state', table.tableId];
  const live = useChannel(table.channel, frame => { if (frame.type === 'state') client.setQueryData(key, frame.payload); });
  const state = useQuery({
    queryKey: key,
    queryFn: () => api<LiveState>(path),
    // Without the socket the table is read often enough to follow a crash flight.
    refetchInterval: q => (live ? false : q.state.data?.gameId === 'crash' ? 700 : 1500),
  });
  const s = state.data;
  const mine = useQuery({ queryKey: ['live-table', table.tableId, 'bets'], queryFn: () => api<{ items: LiveBet[]; balanceMinorUnits: number }>(`${path}/bets`) });
  const history = useQuery({ queryKey: ['live-table', table.tableId, 'results'], queryFn: () => api<{ items: { round: number; result: Record<string, unknown> }[] }>(`${path}/results?limit=10`) });
  // Read again when a round ends: that is when bets are paid.
  useEffect(() => { if (s?.phase === 'result') client.invalidateQueries({ queryKey: ['live-table', table.tableId] }); }, [s?.round, s?.phase]);

  const crash = table.gameId === 'crash';
  const [stake, setStake] = useState(String(table.minStake / 100));
  const [params, setParams] = useState<Record<string, string>>({});
  const [auto, setAuto] = useState('');
  const unchecked = useNeedsCheck('casino');
  const units = Math.round(Number(stake) * 100);
  const keys = crash ? [] : Object.keys(table.betParams).filter(k => k !== 'number' || params.bet === 'number');
  const ready = s?.phase === 'betting' && units >= table.minStake && units <= table.maxStake &&
    keys.every(k => (params[k] ?? '') !== '') && (!auto || Number(auto) >= 1.01);

  const refresh = () => client.invalidateQueries({ queryKey: ['live-table', table.tableId] });
  const place = useMutation({
    mutationFn: () => api(`${path}/bets`, {
      body: {
        round: s!.round,
        bets: [{
          stakeMinorUnits: units,
          params: crash ? (auto ? { autoCashOut: Number(auto) } : {})
            : Object.fromEntries(keys.map(k => [k, table.betParams[k].includes('|') ? params[k] : Number(params[k])])),
        }],
      },
    }),
    onSettled: refresh,
  });
  const cashOut = useMutation({ mutationFn: () => api(`${path}/cashout`, { method: 'POST' }), onSettled: refresh });
  useLeaveIfDisabled(state.error, place.error);

  if (!s) return state.error ? <Problem error={state.error} /> : <Loading />;
  const inFlight = mine.data?.items.some(b => b.status === 'open' && b.round === s.round);

  return (
    <GameBoard
      controlsTitle="Bet controls"
      surface={(
        <>
          <Card title={`${PHASE[s.phase]}${s.secondsLeft === undefined ? '' : ` · ${s.secondsLeft}s`}`}
            detail={`Round ${s.round}`}>
            {s.multiplier !== undefined ? <Heading>{s.multiplier.toFixed(2)}×</Heading> : null}
            {s.result ? <Body>{resultLine(s.result)}</Body> : null}
            <Muted>{tr('Seed hash')} {s.seedHash.slice(0, 16)}…{s.seed ? `\nSeed ${s.seed}` : ''}</Muted>
          </Card>
          {mine.data ? <Muted>{tr('Balance')} {money(mine.data.balanceMinorUnits, '')} {tr('chips')}</Muted> : null}
          <PlaySafe />
          <Tabs tabs={[
            {
              id: 'bets', title: 'Your bets', content: mine.data?.items.length ? mine.data.items.slice(0, 10).map(b => (
                <Muted key={b.betId}>
                  {tr('Round')} {b.round} · {Object.values(b.params).map(v => words(String(v))).join(' ') || 'flight'} · {money(b.stakeMinorUnits, '')} · {b.status === 'open' ? 'in play' : b.returnMinorUnits ? `returned ${money(b.returnMinorUnits, '')}${b.cashedOutAt ? ` at ${b.cashedOutAt}×` : ''}` : 'no win'}
                </Muted>
              )) : <Muted>{tr('No bets yet.')}</Muted>,
            },
            { id: 'results', title: 'Results', content: history.data ? <Windowed items={history.data.items} step={30} noun="results" gap={0} render={r => <Muted key={r.round}>{resultLine(r.result)}</Muted>} /> : undefined },
            { id: 'rules', title: 'Rules', content: <Paytable {...table} /> },
          ]} />
        </>
      )}
      controls={(
        <>
          <Field label={`Stake (${money(table.minStake, '')} to ${money(table.maxStake, '')})`} value={stake} onChangeText={setStake} keyboardType="decimal-pad" />
          {keys.map(k => table.betParams[k].includes('|') ? (
            <Wrap key={k}>{options(table.betParams[k]).map(o => <Chip key={o} label={words(o)} on={params[k] === o} onPress={() => setParams(p => ({ ...p, [k]: o }))} />)}</Wrap>
          ) : (
            <Field key={k} label={`${words(k)} (${table.betParams[k]})`} value={params[k] ?? ''} onChangeText={t => setParams(p => ({ ...p, [k]: t }))} keyboardType="number-pad" />
          ))}
          {crash ? <Field label={tr('Cash out by itself at (optional)')} value={auto} onChangeText={setAuto} keyboardType="decimal-pad" placeholder="2.00" /> : null}
        </>
      )}
      action={(
        <>
          <Problem error={place.error ?? cashOut.error} />
          <AccessNotice feature="casino" />
          {crash && s.phase === 'flying' && inFlight ? <Button label={tr('CASH OUT')} busy={cashOut.isPending} onPress={() => cashOut.mutate()} /> : null}
          <Button label={tr('PLACE BET')} busy={place.isPending} disabled={!ready || unchecked} onPress={() => place.mutate()} />
        </>
      )}
    />
  );
}

export default function LiveTableScreen() {
  const { table: id } = useLocalSearchParams<{ table: string }>();
  const tables = useQuery({ queryKey: ['live-tables'], queryFn: () => api<{ items: (LiveTable & Layout)[] }>('/casino/tables') });
  const table = tables.data?.items.find(t => t.tableId === id);
  const { signedIn } = useSession();
  return (
    <Screen title={table?.name ?? 'Live table'} chips fill={signedIn && !!table}>
      <Problem error={tables.error} />
      <SignedIn why={tr('Sign in to play.')}>{table ? <Table key={table.tableId} table={table} /> : <Loading />}</SignedIn>
    </Screen>
  );
}
