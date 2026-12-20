/** Casino bet choices as the server describes them. */

/** "red|black|dozen1-3" lists choices; "2-98" is a range. */
export const options = (spec: string) =>
  spec.split('|').flatMap(o => {
    const run = o.match(/^([a-z]+)1-(\d)$/);
    return run ? Array.from({ length: Number(run[2]) }, (_, i) => `${run[1]}${i + 1}`) : [o];
  });

export const words = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();

export interface LiveState {
  tableId: string; gameId: string; round: number; phase: 'betting' | 'closed' | 'flying' | 'result';
  secondsLeft?: number; multiplier?: number; result?: Record<string, unknown>; seedHash: string; seed?: string;
}

export interface LiveTable {
  tableId: string; gameId: string; name: string; channel: string; betParams: Record<string, string>;
  minStake: number; maxStake: number; maxBetsPerRound: number;
}

export interface LiveBet {
  betId: string; round: number; params: Record<string, unknown>; stakeMinorUnits: number;
  status: 'open' | 'settled'; returnMinorUnits: number; cashedOutAt: number | null;
}

/** A table's result in a few words: what was drawn, without the bookkeeping. */
export const resultLine = (result: Record<string, unknown>) =>
  Object.entries(result)
    .filter(([k]) => !['bets', 'segments', 'table'].includes(k))
    .map(([k, v]) => `${words(k)} ${Array.isArray(v) ? v.join(' ') : String(v)}`)
    .join(' · ');

/** What these rounds came to. Open ones are not counted: they have no result yet. */
export function roundStats(rounds: { status: string; stakeMinorUnits: number; returnMinorUnits: number }[]) {
  const done = rounds.filter(r => r.status !== 'open');
  const staked = done.reduce((n, r) => n + r.stakeMinorUnits, 0);
  const returned = done.reduce((n, r) => n + r.returnMinorUnits, 0);
  return { rounds: done.length, wins: done.filter(r => r.returnMinorUnits > 0).length, staked, returned, net: returned - staked };
}
