import type { LiveState, LiveTable } from '@/casino/bets';
import { payLines } from '@/play/Paytable';
import { api, enable, newUser, refused } from './helpers';

beforeAll(async () => {
  await enable('casino', 'betting', 'paid_games');
  await newUser('Player');
});

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const path = (id: string) => `/casino/tables/${id}`;

/** Waits for a table to be taking bets with enough time left to place one. */
async function open(id: string, forMs = 45_000) {
  for (const end = Date.now() + forMs; Date.now() < end; await sleep(400)) {
    const state = await api<LiveState>(path(id));
    if (state.phase === 'betting' && (state.secondsLeft ?? 0) >= 2) return state;
  }
  throw new Error(`${id} never opened`);
}

it('lists every game with words for what it pays', async () => {
  const { items } = await api<any>('/casino/games');
  expect(items.length).toBeGreaterThan(5);
  for (const game of items) expect(payLines(game).length).toBeGreaterThan(0);
});

it('takes several roulette bets on one spin', async () => {
  const bets = [{ bet: 'red', stakeMinorUnits: 100 }, { bet: 'number', number: 7, stakeMinorUnits: 200 }];
  const round = await api<any>('/casino/games/roulette/play', { body: { stakeMinorUnits: 300, params: { bets } } });
  expect(round.result.bets).toHaveLength(2);
  expect(round.stakeMinorUnits).toBe(300);
});

it('runs a play session with a reminder', async () => {
  await api('/me/play-session', { method: 'POST' });
  const set = await api<any>('/me/play-session', { body: { reminderMinutes: 30 } });
  expect(set.reminderMinutes).toBe(30);
  expect(set.active).toBe(true);
  const now = await api<any>('/me/play-session');
  expect(now.rounds).toBeGreaterThan(0);
  expect(now.stakedMinorUnits).toBeGreaterThanOrEqual(300);
});

const PARAMS: Record<string, object> = {
  roulette: { bet: 'red' }, dragon_tiger: { bet: 'dragon' }, baccarat: { bet: 'player' },
  andar_bahar: { bet: 'andar' }, sic_bo: { bet: 'big' }, crash: { autoCashOut: 2 },
};

it('takes a bet on every live table', async () => {
  const { items } = await api<{ items: LiveTable[] }>('/casino/tables');
  expect(items.map(t => t.gameId).sort()).toEqual(Object.keys(PARAMS).sort());
  for (const table of items) {
    const state = await open(table.tableId);
    await api(`${path(table.tableId)}/bets`, { body: { round: state.round, bets: [{ params: PARAMS[table.gameId], stakeMinorUnits: table.minStake }] } });
    const mine = await api<any>(`${path(table.tableId)}/bets`);
    expect(mine.items[0]).toEqual(expect.objectContaining({ round: state.round, stakeMinorUnits: table.minStake }));
    expect(typeof mine.balanceMinorUnits).toBe('number');
    expect(Array.isArray((await api<any>(`${path(table.tableId)}/results?limit=10`)).items)).toBe(true);
  }
}, 240_000);

it('refuses a late bet and a stake below the limit', async () => {
  const state = await open('dragon-tiger-1');
  const bet = (round: number, stakeMinorUnits: number) => api(`${path('dragon-tiger-1')}/bets`, { body: { round, bets: [{ params: { bet: 'tie' }, stakeMinorUnits }] } });
  expect((await refused(bet(state.round - 1, 100))).status).toBe(409);
  expect((await refused(bet(state.round, 1))).status).toBeGreaterThanOrEqual(400);
}, 60_000);

it('cashes out of a flight, or says it is over', async () => {
  const state = await open('crash-1', 90_000);
  await api(`${path('crash-1')}/bets`, { body: { round: state.round, bets: [{ params: {}, stakeMinorUnits: 100 }] } });
  for (let now = state; now.phase !== 'flying' && now.phase !== 'result'; now = await api<LiveState>(path('crash-1'))) await sleep(200);
  try {
    const out = await api<any>('/casino/tables/crash-1/cashout', { method: 'POST' });
    expect(out.multiplier).toBeGreaterThanOrEqual(1);
  } catch (e: any) {
    expect(e.status).toBe(409);
  }
}, 180_000);

it('places a sports bet within the account limits and lists it', async () => {
  const account = await api<any>('/betting/account');
  expect(account).toEqual(expect.objectContaining({ minStake: 100, maxStake: 500_000, maxSelections: 8 }));
  const { items } = await api<any>('/betting/matches');
  // A simulated match pauses its markets at moments of play: take the first with one open.
  const open = async () => {
    for (const { matchId } of items.filter((m: any) => m.status !== 'finished')) {
      const market = (await api<any>(`/betting/matches/${matchId}`)).markets.find((m: any) => !m.suspended);
      if (market) return market.selections[0];
    }
    throw new Error('no open market');
  };
  const bet = async (stakeMinorUnits: number, key: string) => {
    const pick = await open();
    return api<any>('/betting/bets', { body: { selections: [{ selectionId: pick.selectionId, odds: pick.odds }], stakeMinorUnits, idempotencyKey: key } });
  };
  expect((await refused(bet(1, 'key-too-small'))).status).toBeGreaterThanOrEqual(400);
  // The odds move with play: one that changed between reading and betting is read again.
  for (let attempt = 1; ; attempt++) {
    try {
      await bet(account.minStake, `key-${Date.now()}`);
      break;
    } catch (e) {
      if (attempt === 5 || (e as { status?: number }).status !== 409) throw e;
    }
  }
  expect((await api<any>('/betting/bets')).items.length).toBeGreaterThan(0);
}, 60_000);

it('plays every casino game to the end of a round', async () => {
  const { items } = await api<any>('/casino/games');
  const value = (name: string, spec: string) => {
    if (name === 'numbers') return [1, 2, 3];
    if (spec.includes('|')) return spec.split('|')[0].replace(/1-\d$/, '1');
    const low = Number(spec.split('-')[0]);
    return name === 'target' && Number.isFinite(low) ? Math.max(low, 50) : Number.isFinite(low) ? low : 1;
  };
  const unfinished: string[] = [];
  for (const game of items) {
    const params = Object.fromEntries(Object.entries<string>(game.params)
      .filter(([k]) => k !== 'number').map(([k, spec]) => [k, value(k, spec)]));
    let round = await api<any>(`/casino/games/${game.gameId}/play`, { body: { stakeMinorUnits: game.minStake, params } })
      .catch(e => { throw new Error(`${game.gameId} ${JSON.stringify(params)}: ${e.message}`); });
    // Stateful games: the first action that ends the round, else one that moves it on.
    for (let move = 0; round.status === 'open' && move < 12; move++) {
      const order = ['stand', 'cashout', 'cash_out', 'draw', 'fold', 'roll', 'higher', 'open', ...round.actions];
      const action = order.find(a => round.actions.includes(a) && !(a === 'cashout' && move === 0 && round.actions.length > 1))!;
      const data = action === 'draw' ? { hold: [] } : action === 'open' ? { tile: move } : {};
      round = await api<any>(`/casino/rounds/${round.roundId}/action`, { body: { action, data } });
    }
    if (round.status === 'open') unfinished.push(game.gameId);
  }
  expect(unfinished).toEqual([]);
}, 120_000);
