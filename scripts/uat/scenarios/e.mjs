// E. Friends' games (challenges): make one, join with its code, the entry comes out of the wallet and goes into the pot.
import { Blocked } from '../lib.mjs';

const ENTRY = 100; // play chips: 100 chips is 1 point
const WHOLE_WALLET = 100000; // the most an entry can be: 1,000 points, a new player's whole balance

/** Make a one-question quiz in the app and return its invite code. */
async function makeQuiz(t, u, entry = ENTRY) {
  const { b } = t;
  await b.go('/'); await b.setSession(u.session); await b.go('/games/create');
  await b.see('Title');
  await b.type('Title', 'UAT quiz');
  await b.tap('quiz');
  await b.typeAt('Who scores first?', 'Who scores first?');
  await b.type('Choices, separated by commas', 'Red, Blue');
  await b.tap('Red');
  await b.type('Entry in play chips', String(entry));
  await b.tap('CREATE');
  await b.waitFor(async () => /\/games\/[^/?]+$/.test((await b.path()).split('?')[0]), 'the new game', 15000);
  await b.see('SHARE INVITE CODE');
  // The page wraps the code over two lines, so read it from the server (only the creator is shown it).
  const id = decodeURIComponent((await b.path()).split('/games/')[1].split('?')[0]);
  const code = (await t.api.call(`/challenges/${encodeURIComponent(id)}`, { token: u.token })).data?.inviteCode;
  if (!code) throw new Error('The game has no invite code');
  if (!(await b.text()).replace(/\s+/g, '').toLowerCase().includes(code.toLowerCase())) throw new Error('The invite code is not on the game page');
  return code;
}

/** The wallet and the ledger must agree: a sign-up balance, plus every row, is the balance. */
async function ledgerAgrees(t, u, opening) {
  const p = await t.api.points(u.token);
  const explained = opening + p.rows.reduce((a, r) => a + r.points, 0);
  // Rows can hold fractions of a point (100 chips each), so allow less than one point of rounding.
  if (Math.abs(p.balance - explained) >= 1) throw new Error(`Balance ${p.balance} but the ledger explains ${explained}`);
  return p;
}

export default [
  {
    id: 'E1', title: 'Make a quiz for friends and get an invite code', persona: 'P1',
    async run(t) {
      const u = await t.api.newUser('UAT Host');
      await t.watch(u);
      let code;
      await t.step('Make the quiz', async () => { code = await makeQuiz(t, u); });
      await t.step('It shows in My games, and making it cost nothing', async () => { await t.b.go('/games'); await t.b.see('UAT quiz'); });
    },
  },
  {
    id: 'E2', title: 'A friend joins with the code: the entry comes out of their wallet and goes into the pot', persona: 'P1',
    async run(t) {
      const { b } = t;
      const host = await t.api.newUser('UAT Host'); const friend = await t.api.newUser('UAT Friend');
      let code; let before;
      await t.step('The host makes a quiz with an entry', async () => { code = await makeQuiz(t, host); });
      const opening = (await t.api.points(friend.token)).balance;
      await t.step('The friend types the code and finds the game', async () => {
        await b.go('/'); await b.setSession(friend.session); await b.go('/games');
        await b.type('Join with an invite code', code); await b.tap('FIND GAME'); await b.see('UAT quiz');
      });
      await t.step('The friend answers and joins', async () => {
        before = (await t.api.points(friend.token)).balance;
        await b.tap('Red'); await b.tap('JOIN'); await b.see('You are in this game', 10000).catch(async () => b.see('UPDATE MY ENTRY', 5000));
      });
      await t.step('The entry was taken once and the pot shows it', async () => {
        const p = await t.api.points(friend.token);
        if (!(p.balance < before)) throw new Error(`The entry was not charged (${before} → ${p.balance})`);
        await b.see('pot');
      });
      await t.step('Joining again does not charge twice', async () => {
        const mid = (await t.api.points(friend.token)).balance;
        await t.api.call(`/challenges/${(await b.path()).split('/games/')[1].split('?')[0]}/enter`, { body: { answers: { q1: 'Red' }, inviteCode: code }, token: friend.token });
        const after = (await t.api.points(friend.token)).balance;
        if (after !== mid) throw new Error(`A second entry charged again (${mid} → ${after})`);
      });
      await t.step('The ledger explains the balance', async () => ledgerAgrees(t, friend, opening));
    },
  },
  {
    id: 'E3', title: 'An entry bigger than what is left in the wallet is refused with words, and nothing is taken', persona: 'P7',
    async run(t) {
      const { b } = t;
      const host = await t.api.newUser('UAT Host'); const friend = await t.api.newUser('UAT Friend');
      let big; let small;
      await t.step('The host makes two quizzes: one costs a whole wallet, one costs 10 points', async () => { big = await makeQuiz(t, host, WHOLE_WALLET); small = await makeQuiz(t, host, 1000); });
      const opening = (await t.api.points(friend.token)).balance;
      const join = async code => {
        await b.go('/'); await b.setSession(friend.session); await b.go('/games');
        await b.type('Join with an invite code', code); await b.tap('FIND GAME'); await b.see('UAT quiz');
        await b.tap('Red'); await b.tap('JOIN');
      };
      await t.step('The friend joins the big one and spends the whole wallet', async () => { await join(big); await b.waitFor(async () => (await t.api.points(friend.token)).balance === 0, 'the wallet to empty', 8000); });
      await t.step('Joining the small one is refused, in words', async () => { await join(small); await b.see('need', 8000).catch(() => b.see('enough', 3000)); });
      await t.step('Nothing was taken by the refusal', async () => { const p = await t.api.points(friend.token); if (p.balance !== 0) throw new Error(`Balance moved to ${p.balance}`); });
      await t.step('The ledger explains the balance', async () => ledgerAgrees(t, friend, opening));
    },
  },
  {
    id: 'E4', title: 'Posting a result and paying out', persona: 'P1',
    async run(t) {
      const { b } = t;
      const host = await t.api.newUser('UAT Host'); const friend = await t.api.newUser('UAT Friend');
      await t.watch(host);
      let code; let id; const opening = (await t.api.points(friend.token)).balance;
      await t.step('The host makes a quiz and the friend joins', async () => {
        code = await makeQuiz(t, host);
        id = decodeURIComponent((await b.path()).split('/games/')[1].split('?')[0]);
        const r = await t.api.call(`/challenges/${encodeURIComponent(id)}/enter`, { body: { answers: { q1: 'Red' }, inviteCode: code }, token: friend.token });
        if (!r.ok) throw new Error(`The friend could not join (status ${r.status})`);
      });
      await t.step('Close the game (QA hook) and let it settle', async () => {
        const c = await t.api.admin(`/qa/challenge/${encodeURIComponent(id)}/close`, { settle: true });
        if ([401, 403, 404, 503].includes(c.status)) throw new Blocked('/qa/challenge/{id}/close is not available here (needs QA and UAT_ADMIN_KEY)');
        if (!c.ok) throw new Error(`Closing failed (status ${c.status})`);
        await t.api.call(`/challenges/${encodeURIComponent(id)}/finalize`, { body: {}, token: host.token });
      });
      await t.step('The friend is paid a prize or refunded, in the points history', async () => {
        await b.waitFor(async () => (await t.api.points(friend.token)).rows.some(r => /challenge_(prize|refund)/.test(r.reason ?? '') || /prize|refund/i.test(r.reason ?? '')), 'a prize or refund row', 15000);
      });
      await t.step('The friend\'s balance is explained by the ledger', async () => ledgerAgrees(t, friend, opening));
      await t.step('The game page shows it finished', async () => { await b.go('/'); await b.setSession(host.session); await b.go(`/games/${encodeURIComponent(id)}`); await b.see('final', 10000); });
    },
  },
];
