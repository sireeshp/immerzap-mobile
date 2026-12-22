// I. Making games. A Free account pays 300 points to save a new game; a member pays nothing.
import { Blocked } from '../lib.mjs';

const FEE = 300;
const room = b => b.path().then(p => p.startsWith('/shows/room/'));

/** Fill the first format with plain words and save it. Returns when the game is saved. */
async function makeByHand(t) {
  const { b } = t;
  await b.see('What kind of game?');
  // The first format on the list.
  await b.tap('Or choose', 0).catch(() => undefined);
  const first = await b.firstCard();
  await b.tapWords(first);
  await b.see('Name it');
  const n = await b.fillAll('UAT text');
  if (!n) throw new Error('The form had no text boxes');
  await b.pickAnswers();
  await b.tap('SAVE', 0);
}

export default [
  {
    id: 'I1', title: 'Make a game from one sentence: Free pays 300 points, then host it', persona: 'P5',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Creator');
      await t.watch(u);
      let before;
      await t.step('The creator screen has a big "Describe your game" box and shows the fee', async () => {
        await b.go('/'); await b.setSession(u.session); await b.go('/shows/create');
        try { await b.see('Describe your game', 6000); } catch { throw new Blocked('AI writing is not switched on here, so there is no sentence box'); }
        await b.see(`costs ${FEE} play points`);
      });
      await t.step('Describe a game in one sentence and make it', async () => {
        before = (await t.api.points(u.token)).balance;
        await b.type('One sentence is enough', 'A friendly cricket quiz for six friends'); await b.tap('MAKE IT FOR ME');
        await b.waitFor(async () => (await b.path()).includes('gameId='), 'the saved game', 60000);
      });
      await t.step('The game is saved and 300 points were charged (and the ledger says so)', async () => {
        const p = await t.api.points(u.token);
        if (before - p.balance !== FEE) throw new Error(`Charged ${before - p.balance}, expected ${FEE}`);
        if (!p.rows.some(r => r.points === -FEE)) throw new Error('No −300 row in the ledger');
      });
      await t.step('Open a room for it', async () => { await b.tap('OPEN A ROOM'); await b.waitFor(() => room(b), 'the room', 15000); });
    },
  },
  {
    id: 'I2', title: 'Make a game by hand: Free pays 300 points', persona: 'P5',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Creator');
      await t.watch(u);
      let before;
      await t.step('Open Make a game', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/shows/create'); await b.see('What kind of game?'); await b.see(`costs ${FEE} play points`); before = (await t.api.points(u.token)).balance; });
      await t.step('Choose a format, fill it in and save', async () => { await makeByHand(t); await b.see('OPEN A ROOM', 15000); });
      await t.step('300 points were charged, once', async () => {
        const p = await t.api.points(u.token);
        if (before - p.balance !== FEE) throw new Error(`Charged ${before - p.balance}, expected ${FEE}`);
      });
    },
  },
  {
    id: 'I3', title: 'A member saves a game and pays nothing', persona: 'P5',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Member');
      await t.api.call('/__test/put', { body: { table: 'Subscription', row: { id: u.userId, user_id: u.userId, plan_id: 'plus', status: 'active', platform: 'web' } } });
      await t.watch(u);
      let before;
      await t.step('Open Make a game: no fee is shown', async () => {
        await b.go('/'); await b.setSession(u.session); await b.go('/shows/create'); await b.see('What kind of game?');
        if (new RegExp(`costs ${FEE}`).test(await b.text())) throw new Error('A member is shown the fee');
        before = (await t.api.points(u.token)).balance;
      });
      await t.step('Choose a format, fill it in and save', async () => { await makeByHand(t); await b.see('OPEN A ROOM', 15000); });
      await t.step('No points were taken', async () => { const p = await t.api.points(u.token); if (p.balance !== before) throw new Error(`Balance went ${before} → ${p.balance}`); });
    },
  },
];
