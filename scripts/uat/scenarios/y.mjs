import { Blocked } from '../lib.mjs';

// Y. Daily streaks. Needs the QA clock (POST /qa/clock {days}); always put it back to 0 afterwards.
async function clock(t, days) {
  if (!process.env.UAT_ADMIN_KEY) throw new Blocked('The QA clock needs UAT_ADMIN_KEY (QA only)');
  const r = await t.api.admin('/qa/clock', { days });
  if (!r.ok) throw new Blocked(`The QA clock is not available (status ${r.status})`);
}

export default [
  {
    id: 'Y1', title: 'Claiming on three days in a row grows the streak, and a missed day starts it again', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Streak');
      await t.watch(u);
      const streak = async () => (await t.api.call('/points', { token: u.token })).data.daily.streak;
      const claim = async () => { await b.go('/points'); await b.tap('CLAIM'); await b.see('You got'); };
      try {
        await t.step('Day 1: claim the bonus', async () => { await clock(t, 0); await b.go('/'); await b.setSession(u.session); await claim(); if ((await streak()) !== 1) throw new Error('Streak is not 1'); });
        await t.step('Same day: nothing more to claim', async () => { await b.go('/points'); await b.see('Come back tomorrow'); });
        await t.step('Day 2: the streak is 2', async () => { await clock(t, 1); await claim(); if ((await streak()) !== 2) throw new Error(`Streak is ${await streak()}, wanted 2`); });
        await t.step('Day 3: the streak is 3', async () => { await clock(t, 2); await claim(); if ((await streak()) !== 3) throw new Error(`Streak is ${await streak()}, wanted 3`); });
        await t.step('Skip a day: the streak starts again at 1', async () => { await clock(t, 4); await claim(); if ((await streak()) !== 1) throw new Error(`Streak is ${await streak()}, wanted 1`); });
      } finally {
        await t.api.admin('/qa/clock', { days: 0 }).catch(() => undefined);
      }
    },
  },
];
