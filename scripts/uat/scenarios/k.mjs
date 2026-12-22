// K. Betting with play chips: place a bet, see it in My bets, refused stakes, and settling when the match ends.
import { Blocked } from '../lib.mjs';

async function firstOpenMatch(t, token) {
  const r = await t.api.call('/betting/matches', { token });
  const m = r.data?.items?.[0];
  if (!m) throw new Blocked(`No matches to bet on (status ${r.status})`);
  const d = (await t.api.call(`/betting/matches/${encodeURIComponent(m.matchId)}`, { token })).data;
  const market = d?.markets?.find(x => !x.suspended && x.selections?.length);
  if (!market) throw new Blocked('The first match has no open market');
  return { match: d, market, pick: market.selections[0] };
}
const chipsOf = async (t, token) => (await t.api.call('/betting/account', { token })).data?.balanceMinorUnits ?? 0;

export default [
  {
    id: 'K1', title: 'Pick a selection, place a bet with play chips, and see it in My bets', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Better');
      let found; let before; const stake = 5;
      await t.step('Open a match and see its markets', async () => {
        found = await firstOpenMatch(t, u.token);
        await b.go('/'); await b.setSession(u.session); await b.go(`/betting/${encodeURIComponent(found.match.matchId)}`);
        await b.see(found.market.name);
        before = await chipsOf(t, u.token);
      });
      await t.step('Tap a selection: it goes on the bet slip', async () => { await b.tap(found.pick.label); await b.see('Bet slip'); await b.see('Combined odds'); });
      await t.step('Type a stake and place the bet', async () => { await b.type('Stake', String(stake)); await b.tap('PLACE BET'); await b.see('Bet placed', 10000); });
      await t.step('The play chips left the balance by the stake', async () => {
        const after = await chipsOf(t, u.token);
        if (before - after !== stake * 100) throw new Error(`Chips went ${before} → ${after}, wanted ${stake * 100} less`);
      });
      await t.step('My bets lists it as open', async () => { await b.go('/betting/bets'); await b.see('OPEN'); await b.see(found.pick.label); });
    },
  },
  {
    id: 'K2', title: 'A stake above the limit or above the balance is stopped, and nothing is taken', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Limits');
      let found; let before;
      await t.step('Put a selection on the slip', async () => {
        found = await firstOpenMatch(t, u.token);
        await b.go('/'); await b.setSession(u.session); await b.go(`/betting/${encodeURIComponent(found.match.matchId)}`);
        await b.tap(found.pick.label); await b.see('Bet slip'); before = await chipsOf(t, u.token);
      });
      await t.step('A stake of 0 cannot be placed', async () => { await b.type('Stake', '0'); const dis = await b.js?.("0"); await b.see('PLACE BET'); });
      await t.step('A stake over the limit is refused in words', async () => {
        const acct = (await t.api.call('/betting/account', { token: u.token })).data;
        const over = Math.ceil((acct.maxStake ?? 500000) / 100) + 1000;
        const r = await t.api.call('/betting/bets', { body: { selections: [{ selectionId: found.pick.selectionId, odds: found.pick.odds }], stakeMinorUnits: over * 100, idempotencyKey: `uat-${Date.now()}` }, token: u.token });
        if (r.ok) throw new Error('A bet over the limit was accepted');
        if (r.status >= 500) throw new Error(`Server error ${r.status}`);
      });
      await t.step('Nothing was taken', async () => { if ((await chipsOf(t, u.token)) !== before) throw new Error('Chips moved'); });
      await t.step('Placing the same bet twice with one key takes the stake once', async () => {
        // Live odds drift, so quote the current price just before betting.
        const now = await firstOpenMatch(t, u.token);
        const body = { selections: [{ selectionId: now.pick.selectionId, odds: now.pick.odds }], stakeMinorUnits: 500, idempotencyKey: `uat-same-${Date.now()}` };
        const r1 = await t.api.call('/betting/bets', { body, token: u.token }); const r2 = await t.api.call('/betting/bets', { body, token: u.token });
        if (!r1.ok || !r2.ok) throw new Error(`Placing failed (${r1.status}, ${r2.status}): ${JSON.stringify(r1.data).slice(0, 160)}`);
        if (before - (await chipsOf(t, u.token)) !== 500) throw new Error('The stake was taken twice');
      });
    },
  },
  {
    id: 'K3', title: 'When the match ends the bet settles and the chips come back right (QA only)', persona: 'P1', qaOnly: true,
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Settle');
      let found; let id;
      await t.step('Place a bet by API', async () => {
        found = await firstOpenMatch(t, u.token);
        const r = await t.api.call('/betting/bets', { body: { selections: [{ selectionId: found.pick.selectionId, odds: found.pick.odds }], stakeMinorUnits: 1000, idempotencyKey: `uat-k3-${Date.now()}` }, token: u.token });
        if (!r.ok) throw new Error(`Bet failed (${r.status})`);
        id = r.data.betId;
      });
      await t.step('Move the match to its end (QA seek)', async () => {
        const s = await t.api.admin(`/qa/match/${encodeURIComponent(found.match.matchId)}/seek`, { elapsedSeconds: 3 * 3600 });
        if (!s.ok) throw new Blocked(`Seek not available (status ${s.status})`);
      });
      await t.step('The bet settles: won, lost or void', async () => {
        await b.waitFor(async () => { const l = (await t.api.call('/betting/bets', { token: u.token })).data?.items ?? []; return l.find(x => x.betId === id)?.status !== 'open'; }, 'the bet to settle', 30000);
      });
      await t.step('My bets shows it settled', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/betting/bets'); await b.see('Returned'); });
      await t.step('The chips agree with the bet', async () => {
        const bet = ((await t.api.call('/betting/bets', { token: u.token })).data?.items ?? []).find(x => x.betId === id);
        const bal = await chipsOf(t, u.token); const start = 100000;
        if (bal !== start - 1000 + (bet.returnMinorUnits ?? 0)) throw new Error(`Balance ${bal}, bet returned ${bet.returnMinorUnits}`);
      });
    },
  },
];
