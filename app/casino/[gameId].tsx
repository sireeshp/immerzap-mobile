/** One casino game. The server decides every outcome; this only shows what it returns. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { noteContinue } from '@/continue/store';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessNotice, useNeedsCheck } from '@/api/access';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useCasinoGames, type CasinoGame } from './index';
import { options, roundStats, words } from '@/casino/bets';
import { GameBoard, Tabs, useLandscape } from '@/components/layout';
import { Paytable } from '@/play/Paytable';
import { PlaySafe } from '@/play/PlaySafe';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Round {
  placedAt?: string; roundId: string; status: string; stakeMinorUnits: number; returnMinorUnits: number; simulated?: boolean;
  result: Record<string, unknown>; actions?: string[]; outcome?: string; balanceMinorUnits?: number;
}

interface SpinBet { bet: string; number?: number; stakeMinorUnits: number }

const show = (v: unknown): string => (Array.isArray(v) ? v.join('  ') : String(v ?? '-'));

function Play({ game, simulated }: { game: CasinoGame; simulated: boolean }) {
  // Demo amounts are chips; an operator's are in its own currency.
  const unit = simulated ? 'chips' : '';
  const key = useRef({ of: '', id: '' });
  const [stake, setStake] = useState(String(game.minStake / 100));
  const [params, setParams] = useState<Record<string, string>>({});
  const [numbers, setNumbers] = useState<number[]>([]);
  const [hold, setHold] = useState<number[]>([]);
  const [round, setRound] = useState<Round>();
  // Roulette takes several bets in one spin.
  const [slip, setSlip] = useState<SpinBet[]>([]);
  const spinMany = game.gameId === 'roulette';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const unchecked = useNeedsCheck('casino');
  useLeaveIfDisabled(error);

  const client = useQueryClient();
  useLandscape();
  // The history tab, and a hand left unfinished is picked up where it was.
  const past = useQuery({
    queryKey: ['casino', 'rounds', game.gameId],
    queryFn: () => api<{ items: Round[] }>(`/casino/rounds?gameId=${encodeURIComponent(game.gameId)}`),
    gcTime: 0,
  });
  const unfinished = past.data?.items.find(r => r.status === 'open');
  useEffect(() => { if (unfinished) setRound(r => r ?? unfinished); }, [unfinished]);

  const keys = Object.keys(game.params).filter(k => k !== 'number' || params.bet === 'number');
  const units = Math.round(Number(stake) * 100);
  const playing = round?.status === 'open';
  const chosenAll = keys.every(k => (k === 'numbers' ? numbers.length > 0 : (params[k] ?? '') !== ''));
  const stakeOk = units >= game.minStake && units <= game.maxStake;
  const total = slip.reduce((sum, b) => sum + b.stakeMinorUnits, 0);
  const ready = spinMany && slip.length ? true : stakeOk && chosenAll;
  const addBet = () => {
    setSlip(all => [...all, { bet: params.bet, ...(params.bet === 'number' ? { number: Number(params.number) } : {}), stakeMinorUnits: units }].slice(0, 30));
    setParams({});
  };

  async function send(path: string, body: object) {
    setBusy(true);
    setError(undefined);
    try {
      setRound(await api<Round>(path, { body }));
      key.current = { of: '', id: '' };
      setHold([]);
      client.invalidateQueries({ queryKey: ['casino', 'rounds', game.gameId] });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const play = () => {
    const chosen = Object.fromEntries(keys.map(k => {
      if (k === 'numbers') return [k, numbers];
      return [k, game.params[k].includes('|') ? params[k] : Number(params[k])];
    }));
    const body = spinMany && slip.length ? { stakeMinorUnits: total, params: { bets: slip } } : { stakeMinorUnits: units, params: chosen };
    // A retry of the same play reuses its key, so it cannot be charged twice.
    const of = JSON.stringify(body);
    if (key.current.of !== of) key.current = { of, id: Crypto.randomUUID() };
    send(`/casino/games/${game.gameId}/play`, { ...body, idempotencyKey: key.current.id });
  };
  const act = (action: string, data: object = {}) =>
    send(`/casino/rounds/${encodeURIComponent(round!.roundId)}/action`, { action, data });

  const result = round?.result ?? {};
  const opened = Array.isArray(result.opened) ? (result.opened as number[]) : undefined;
  const bombs = result.bombs as number[] | undefined;
  const hand = playing && round?.actions?.includes('draw') ? (result.hand as string[]) : undefined;

  const rounds = past.data?.items ?? [];
  const stats = roundStats(rounds);

  return (
    <GameBoard
      controlsTitle="Bet controls"
      surface={(
        <>
          {round ? (
            <Card title={round.status === 'open' ? 'In play' : round.returnMinorUnits ? `Returned ${money(round.returnMinorUnits, unit)}` : 'No win'} detail={round.outcome ? words(round.outcome) : null}>
              {Object.entries(result)
                .filter(([k]) => !['opened', 'bombs', 'segments', 'table', 'bets'].includes(k) && !(hand && k === 'hand'))
                .map(([k, v]) => <Body key={k}>{words(k)}: {show(v)}</Body>)}
              {(result.bets as (SpinBet & { returnMinorUnits: number })[] | undefined)?.map((b, i) => (
                <Muted key={i}>{words(b.bet)}{b.number === undefined || b.number === null ? '' : ` ${b.number}`}: {b.returnMinorUnits ? `returned ${money(b.returnMinorUnits, unit)}` : 'no win'}</Muted>
              ))}
              {round.balanceMinorUnits != null ? <Muted>{tr('Balance')} {money(round.balanceMinorUnits, unit)}</Muted> : null}
            </Card>
          ) : <Card title={tr('Ready')} detail={tr('Set your bet below and play.')} />}

          {opened ? (
            <Wrap>
              {Array.from({ length: 25 }, (_, i) => (
                <Chip key={i} label={bombs?.includes(i) ? '✹' : opened.includes(i) ? '◆' : ' ·  '} on={opened.includes(i)}
                  disabled={busy || !playing || opened.includes(i)} onPress={() => act('open', { tile: i })} />
              ))}
            </Wrap>
          ) : null}

          {hand ? (
            <>
              <Muted>{tr('Tap the cards to hold, then draw.')}</Muted>
              <Wrap>{hand.map((c, i) => <Chip key={i} label={c} on={hold.includes(i)} onPress={() => setHold(hold.includes(i) ? hold.filter(x => x !== i) : [...hold, i])} />)}</Wrap>
            </>
          ) : null}

          <PlaySafe />
          <Tabs tabs={[
            {
              id: 'history', title: 'History', content: rounds.length ? rounds.slice(0, 20).map(r => (
                <Muted key={r.roundId}>
                  {r.placedAt ? `${new Date(r.placedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ` : ''}
                  {tr('stake')} {money(r.stakeMinorUnits, unit)} · {r.status === 'open' ? 'in play' : r.returnMinorUnits ? `returned ${money(r.returnMinorUnits, unit)}` : 'no win'}
                </Muted>
              )) : <Muted>{tr('No rounds yet.')}</Muted>,
            },
            {
              id: 'stats', title: 'Analytics', content: (
                <>
                  <Body>{tr('Rounds:')} {stats.rounds} {tr('· won')} {stats.wins}</Body>
                  <Body>{tr('Staked:')} {money(stats.staked, unit)}</Body>
                  <Body>{tr('Returned:')} {money(stats.returned, unit)}</Body>
                  <Body>{stats.net >= 0 ? 'Up' : 'Down'} {money(Math.abs(stats.net), unit)}</Body>
                  <Muted>{tr('Your recent rounds of this game. Past results do not change what comes next.')}</Muted>
                </>
              ),
            },
            { id: 'rules', title: 'Rules', content: <Paytable {...game} /> },
          ]} />
        </>
      )}
      controls={playing ? <Muted>{tr('A round is in play.')}</Muted> : (
        <>
          <Field label={`Stake (${money(game.minStake, unit)} to ${money(game.maxStake, unit)})`} value={stake} onChangeText={setStake} keyboardType="decimal-pad" />
          {keys.map(k => k === 'numbers' ? (
            <Wrap key={k}>
              {Array.from({ length: 40 }, (_, i) => i + 1).map(n => (
                <Chip key={n} label={String(n)} on={numbers.includes(n)} disabled={!numbers.includes(n) && numbers.length >= 8}
                  onPress={() => setNumbers(numbers.includes(n) ? numbers.filter(x => x !== n) : [...numbers, n])} />
              ))}
            </Wrap>
          ) : game.params[k].includes('|') ? (
            <Wrap key={k}>{options(game.params[k]).map(o => <Chip key={o} label={words(o)} on={params[k] === o} onPress={() => setParams(p => ({ ...p, [k]: o }))} />)}</Wrap>
          ) : (
            <Field key={k} label={`${words(k)} (${game.params[k]})`} value={params[k] ?? ''} onChangeText={t => setParams(p => ({ ...p, [k]: t }))} keyboardType="decimal-pad" />
          ))}
          {spinMany ? (
            <>
              <Button secondary label={tr('ADD TO THIS SPIN')} disabled={!stakeOk || !chosenAll || slip.length >= 30} onPress={addBet} />
              {slip.map((b, i) => <Chip key={i} label={`${words(b.bet)}${b.number === undefined ? '' : ` ${b.number}`} · ${money(b.stakeMinorUnits, unit)}  ✕`} onPress={() => setSlip(all => all.filter((_, n) => n !== i))} />)}
              {slip.length ? <Muted>{slip.length} {tr('bets,')} {money(total, unit)} {tr('in all.')}</Muted> : null}
            </>
          ) : null}
        </>
      )}
      action={(
        <>
          <Problem error={error} />
          <AccessNotice feature="casino" />
          {playing ? (
            round?.actions?.filter(a => a !== 'open').map(a => (
              <Button key={a} label={words(a).toUpperCase()} busy={busy} onPress={() => act(a, a === 'draw' ? { hold } : {})} />
            ))
          ) : (
            <Button label={tr('PLAY')} busy={busy} disabled={!ready || unchecked} onPress={play} />
          )}
        </>
      )}
    />
  );
}

export default function CasinoGameScreen() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const games = useCasinoGames();
  const game = games.data?.items.find(g => g.gameId === gameId);
  const { signedIn } = useSession();
  useEffect(() => { if (signedIn && game) noteContinue({ kind: 'casino', id: game.gameId, title: game.name, sub: 'Play points', route: `/casino/${encodeURIComponent(game.gameId)}` }); }, [signedIn, game?.gameId]);
  return (
    <Screen title={game?.name ?? 'Casino'} chips={games.data?.simulated} fill={signedIn && !!game}>
      <Problem error={games.error} />
      <SignedIn why={tr('Sign in to play.')}>{game ? <Play key={game.gameId} game={game} simulated={!!games.data?.simulated} /> : <Loading />}</SignedIn>
    </Screen>
  );
}
