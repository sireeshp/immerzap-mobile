import { Blocked } from '../lib.mjs';

// F. Play points.
export default [
  {
    id: 'F1', title: 'Claim the daily bonus, and it cannot be claimed twice', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      let before;
      await t.step('Open Play points', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/points'); await b.see('Daily bonus'); before = (await t.api.call('/points', { token: u.token })).data.points; });
      await t.step('The no-cash-value notice is on screen', async () => { await b.see('no cash value'); });
      await t.step('Claim the bonus', async () => { await b.tap('CLAIM'); await b.see('You got'); });
      await t.step('The balance went up', async () => {
        const now = (await t.api.call('/points', { token: u.token })).data;
        if (!(now.points > before)) throw new Error(`Balance did not rise (${before} → ${now.points})`);
        if (now.daily.available) throw new Error('The bonus is still claimable');
      });
      await t.step('The button now says it was claimed', async () => { await b.see('CLAIMED TODAY'); });
      await t.step('The history lists it', async () => { await b.see('Daily bonus'); });
    },
  },
  {
    id: 'F2', title: 'Buy a points pack with the Stripe test card (QA only)', persona: 'P1', qaOnly: true,
    async run(t) {
      const { b } = t;
      await t.step('Use a verified adult account', async () => {
        const email = process.env.UAT_VERIFIED_EMAIL; const password = process.env.UAT_VERIFIED_PASSWORD;
        if (email && password) {
          const r = await t.api.call('/auth/signin', { body: { email, password } });
          if (!r.ok) throw new Blocked(`Could not sign in the verified account: ${r.status}`);
          t.user = { token: r.data.token, session: { token: r.data.token, userToken: r.data.userToken, user: r.data.user } };
          return;
        }
        if (!process.env.UAT_ADMIN_KEY) throw new Blocked('Set UAT_ADMIN_KEY (to verify a fresh account) or UAT_VERIFIED_EMAIL and UAT_VERIFIED_PASSWORD');
        const u = await t.api.newUser();
        const email2 = u.session?.user?.email ?? u.email;
        const f = await t.api.admin('/qa/user/age', { email: email2, verified: true });
        if (!f || f.ok === false) throw new Blocked(`Could not mark the account verified: ${JSON.stringify(f)}`);
        t.user = u;
      });
      await t.watch(t.user);
      let before; let pack;
      await t.step('Open Play points and see the packs', async () => {
        await b.go('/'); await b.setSession(t.user.session); await b.go('/points'); await b.see('Get more points');
        const p = await t.api.points(t.user.token); before = p.balance; pack = p.overview.packs[0];
        await b.see('no cash value');
      });
      await t.step('Buy the first pack: Stripe Checkout opens', async () => {
        const r = await t.api.call(`/points/packs/${pack.packId}/purchase`, { body: { hosted: true }, token: t.user.token });
        if (!r.ok || !r.data.checkoutUrl) throw new Error(`No checkout link (status ${r.status})`);
        await b.go(''); await b.goAbsolute(r.data.checkoutUrl); await b.see('Sandbox', 20000).catch(() => b.see('Pay', 5000));
      });
      await t.step('Pay with the test card 4242 4242 4242 4242', async () => {
        // Stripe's page is not ours: fill its fields by name and press its own submit button.
        // Stripe's hosted page resists browser automation (its Card row ignores clicks), so the real payment stays on the manual list.
        if (!process.env.UAT_STRIPE_AUTOMATION) throw new Blocked('Paying on Stripe\'s hosted page cannot be automated; test it by hand with 4242 4242 4242 4242');
        await b.clickStripeCard();
        await b.fillStripe({ card: '4242424242424242', expiry: '1234', cvc: '123', name: 'UAT Buyer', email: 'uat@example.com', postal: '12345' });
        await b.submitStripe();
      });
      await t.step('Points arrive when the payment settles, exactly once', async () => {
        await b.waitFor(async () => (await t.api.points(t.user.token)).balance > before, 'the points to arrive', 60000);
        const p = await t.api.points(t.user.token);
        if (p.balance - before < pack.totalPoints) throw new Error(`Got ${p.balance - before} points, the pack says ${pack.totalPoints}`);
        const rows = p.rows.filter(r => r.reason === 'purchase');
        if (rows.length !== 1) throw new Error(`${rows.length} purchase rows, wanted exactly one`);
      });
    },
  },
];
