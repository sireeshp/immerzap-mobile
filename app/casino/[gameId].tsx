/** One casino game. The server decides every outcome; this only shows what it returns. */
import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useCasinoGames, type CasinoGame } from './index';

interface Round {
  roundId: string; status: string; stakeMinorUnits: number; returnMinorUnits: number; simulated?: boolean;
  result: Record<string, unknown>; actions?: string[]; outcome?: string; balanceMinorUnits?: number;
}

/** "red|black|dozen1-3" lists choices; "2-98" is a range. */
const options = (spec: string) =>
  spec.split('|').flatMap(o => {
    const run = o.match(/^([a-z]+)1-(\d)$/);
    return run ? Array.from({ length: Number(run[2]) }, (_, i) => `${run[1]}${i + 1}`) : [o];
  });

const words = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(error);

  // A hand left unfinished is picked up where it was.
  const past = useQuery({
    queryKey: ['casino', 'rounds', game.gameId],
    queryFn: () => api<{ items: Round[] }>(`/casino/rounds?gameId=${encodeURIComponent(game.gameId)}`),
    enabled: game.type === 'stateful',
    gcTime: 0,
  });
  const unfinished = past.data?.items.find(r => r.status === 'open');
  useEffect(() => { if (unfinished) setRound(r => r ?? unfinished); }, [unfinished]);

  const keys = Object.keys(game.params).filter(k => k !== 'number' || params.bet === 'number');
  const units = Math.round(Number(stake) * 100);
  const playing = round?.status === 'open';
  const ready = units >= game.minStake && units <= game.maxStake &&
    keys.every(k => (k === 'numbers' ? numbers.length > 0 : (params[k] ?? '') !== ''));

  async function send(path: string, body: object) {
    setBusy(true);
    setError(undefined);
    try {
      setRound(await api<Round>(path, { body }));
      key.current = { of: '', id: '' };
      setHold([]);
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
    // A retry of the same play reuses its key, so it cannot be charged twice.
    const of = JSON.stringify([units, chosen]);
    if (key.current.of !== of) key.current = { of, id: Crypto.randomUUID() };
    send(`/casino/games/${game.gameId}/play`, { stakeMinorUnits: units, params: chosen, idempotencyKey: key.current.id });
  };
  const act = (action: string, data: object = {}) =>
    send(`/casino/rounds/${encodeURIComponent(round!.roundId)}/action`, { action, data });

  const result = round?.result ?? {};
  const opened = Array.isArray(result.opened) ? (result.opened as number[]) : undefined;
  const bombs = result.bombs as number[] | undefined;
  const hand = playing && round?.actions?.includes('draw') ? (result.hand as string[]) : undefined;
  const age = error instanceof ApiError && error.message === 'Age verification required';

  return (
    <>
      {!playing ? (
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
        </>
      ) : null}

      {round ? (
        <Card title={round.status === 'open' ? 'In play' : round.returnMinorUnits ? `Returned ${money(round.returnMinorUnits, unit)}` : 'No win'} detail={round.outcome ? words(round.outcome) : null}>
          {Object.entries(result)
            .filter(([k]) => !['opened', 'bombs', 'segments', 'table'].includes(k) && !(hand && k === 'hand'))
            .map(([k, v]) => <Body key={k}>{words(k)}: {show(v)}</Body>)}
          {round.balanceMinorUnits != null ? <Muted>Balance {money(round.balanceMinorUnits, unit)}</Muted> : null}
        </Card>
      ) : null}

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
          <Muted>Tap the cards to hold, then draw.</Muted>
          <Wrap>{hand.map((c, i) => <Chip key={i} label={c} on={hold.includes(i)} onPress={() => setHold(hold.includes(i) ? hold.filter(x => x !== i) : [...hold, i])} />)}</Wrap>
        </>
      ) : null}

      <Problem error={error} />
      {age ? <Button secondary label="VERIFY MY AGE" onPress={() => go('/account/verify')} /> : null}
      {playing ? (
        round?.actions?.filter(a => a !== 'open').map(a => (
          <Button key={a} label={words(a).toUpperCase()} busy={busy} onPress={() => act(a, a === 'draw' ? { hold } : {})} />
        ))
      ) : (
        <Button label="PLAY" busy={busy} disabled={!ready} onPress={play} />
      )}
    </>
  );
}

export default function CasinoGameScreen() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const games = useCasinoGames();
  const game = games.data?.items.find(g => g.gameId === gameId);
  return (
    <Screen title={game?.name ?? 'Casino'} demo={games.data?.simulated}>
      <Problem error={games.error} />
      <SignedIn why="Sign in to play.">{game ? <Play game={game} simulated={!!games.data?.simulated} /> : null}</SignedIn>
    </Screen>
  );
}
