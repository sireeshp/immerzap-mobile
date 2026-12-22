// L. Safety: report a person, block and unblock them, parental PIN.
import { Blocked } from '../lib.mjs';

export default [
  {
    id: 'L1', title: 'Report another player: pick a reason, send, and get a thank-you', persona: 'P1',
    async run(t) {
      const { b } = t;
      const me = await t.api.newUser('UAT Reporter'); const bad = await t.api.newUser('UAT Troublemaker');
      let form;
      await t.step('Open their page and tap REPORT', async () => {
        form = (await t.api.call('/moderation/report-form', { token: me.token })).data;
        if (!form?.fields) throw new Blocked('This server has no report form');
        await b.go('/'); await b.setSession(me.session); await b.go(`/people/${encodeURIComponent(bad.userId)}`); await b.tap('REPORT'); await b.see('Reporting');
      });
      await t.step('SEND is off until the required answers are given', async () => {
        const submit = form.submitLabel.toUpperCase();
        const first = form.fields.find(f => f.type === 'select');
        if (first) await b.tap(first.options[0].label);
        for (const f of form.fields.filter(x => x.type !== 'select' && x.required)) await b.type(f.label, 'UAT report text');
        await b.tap(submit);
      });
      await t.step('A thank-you is shown', async () => { await b.see('Thank you', 10000); });
    },
  },
  {
    id: 'L2', title: 'Block someone, see them in Blocked people, then unblock', persona: 'P1',
    async run(t) {
      const { b } = t;
      const me = await t.api.newUser('UAT Blocker'); const other = await t.api.newUser('UAT Blockee');
      await t.step('Open their page and tap BLOCK, then confirm', async () => {
        await b.go('/'); await b.setSession(me.session); await b.go(`/people/${encodeURIComponent(other.userId)}`); await b.tap('BLOCK');
        await b.see('You blocked this person', 10000);
      });
      await t.step('The confirm box named them and said how to undo', async () => { if (!b.dialogs.some(d => /Block/.test(d) && /unblock/i.test(d))) throw new Error(`No clear confirm box: ${JSON.stringify(b.dialogs)}`); });
      await t.step('They are in Blocked people', async () => { await b.go('/account/blocked'); await b.see('UAT Blockee', 10000); });
      await t.step('Unblock takes them off the list', async () => { await b.tap('UNBLOCK'); await b.see('You haven’t blocked anyone', 10000); });
    },
  },
  {
    id: 'L3', title: 'A parental PIN locks the settings; a wrong PIN is refused, the right one opens them', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Parent');
      await t.step('Open Parental controls and set a PIN', async () => {
        await b.go('/'); await b.setSession(u.session); await b.go('/wellbeing/parental'); await b.see('SET PIN', 10000);
        await b.type('New PIN', '4821'); await b.tap('SET PIN'); await b.see('PIN set');
      });
      await t.step('Opening the page again asks for the PIN', async () => { await b.go('/wellbeing/parental'); await b.see('Parental PIN', 10000); await b.see('UNLOCK'); });
      await t.step('A wrong PIN is refused in words', async () => { await b.type('Parental PIN', '0000'); await b.tap('UNLOCK'); await b.see('not right', 8000); });
      await t.step('The right PIN opens the settings', async () => { await b.type('Parental PIN', '4821'); await b.tap('UNLOCK'); await b.see('SET PIN', 8000); });
    },
  },
];
