// G. Badges and collectables.
export default [
  {
    id: 'G1', title: 'The badge list shows every badge with a picture, and a new player has earned none', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Badges');
      let all = [];
      await t.step('The server lists the badges that can be earned', async () => {
        const r = await t.api.call('/me/collectables', { token: u.token });
        all = r.data?.items ?? [];
        if (r.status !== 200 || all.length < 10) throw new Error(`Only ${all.length} badges came back (status ${r.status})`);
        if (all.some(x => x.owned)) throw new Error('A brand-new player already owns a badge');
      });
      await t.step('Open Badges from the Account menu', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account'); await b.tap('Badges'); await b.see('earned'); });
      await t.step('The screen counts them, and none are earned yet', async () => { await b.see(`0 of ${all.length} earned`); });
      await t.step('Every badge says how to get it, and none can be bought', async () => {
        const text = await b.text();
        if (/\bbuy\b/i.test(text.replace(/cannot be bought/gi, ''))) throw new Error('A buy button is on the badges screen');
        const missing = all.filter(x => !x.how).length;
        if (missing) throw new Error(`${missing} badges have no "how to get it" line`);
      });
      await t.step('Badge pictures load', async () => {
        const broken = await b.brokenImages();
        if (broken > 0) throw new Error(`${broken} images did not load`);
      });
    },
  },
  {
    id: 'G2', title: 'The daily streak badge is not given early', persona: 'P1',
    async run(t) {
      const u = await t.api.newUser('UAT Streak');
      await t.step('Claim the daily bonus on day 1: no streak badge yet', async () => {
        const r = await t.api.call('/points/daily', { body: {}, token: u.token });
        if (!r.ok) throw new Error(`Daily bonus failed: ${r.status}`);
        if ((r.data.collectables ?? []).length) throw new Error('A streak badge came on day 1');
      });
      await t.step('Claiming again the same day is refused', async () => {
        const r = await t.api.call('/points/daily', { body: {}, token: u.token });
        if (r.status !== 409) throw new Error(`Expected 409, got ${r.status}`);
      });
    },
  },
];
