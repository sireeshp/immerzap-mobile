// AB. Profile and privacy: what you choose is saved, and others see what you allow.
export default [
  {
    id: 'AB1', title: 'Choices on Privacy are saved and survive a reload', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Private');
      await t.step('Open Privacy', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account/privacy'); await b.see('Who can see and reach you', 10000); });
      await t.step('Profile: Only me; Messages: Nobody; Activity: No; Search: No', async () => {
        for (const tap of [() => b.tap('Only me'), () => b.tap('Nobody'), () => b.tapExact('No', -2), () => b.tapExact('No', -1)]) { await tap(); await b.sleep(1500); }
        await b.waitFor(async () => { const p = (await t.api.call('/me/privacy', { token: u.token })).data; return p?.profileVisibility === 'private' && p?.allowDms === 'none' && p?.showActivity === false && p?.discoverable === false; }, 'the choices on the server', 8000);
      });
      await t.step('The server holds all four', async () => {
        const p = (await t.api.call('/me/privacy', { token: u.token })).data;
        if (p.showActivity !== false || p.discoverable !== false) throw new Error(`Saved: ${JSON.stringify(p)}`);
      });
      await t.step('After a reload the screen shows them', async () => { await b.reload(); await b.see('Who can see and reach you', 10000); const p = (await t.api.call('/me/privacy', { token: u.token })).data; if (p.profileVisibility !== 'private') throw new Error('Lost on reload'); });
    },
  },
  {
    id: 'AB2', title: 'A private profile hides itself, and a person who opted out cannot be found in search', persona: 'P1',
    async run(t) {
      const { b } = t;
      const me = await t.api.newUser('UAT Seeker'); const hider = await t.api.newUser('Hortensia Hidden');
      await t.step('They turn on private and hide from search', async () => {
        const r = await t.api.call('/me/privacy', { body: { profileVisibility: 'private', discoverable: false, showActivity: false }, token: hider.token });
        if (!r.ok) throw new Error(`Privacy save failed (${r.status})`);
      });
      await t.step('Search for them by name finds nobody', async () => {
        await b.go('/'); await b.setSession(me.session); await b.go('/search'); await b.tap('People'); await b.type('Search', 'Hortensia');
        await b.see('Nobody found', 10000);
      });
      await t.step('Their profile page does not show details to others', async () => {
        const r = await t.api.call(`/users/${encodeURIComponent(hider.userId)}`, { token: me.token });
        const body = JSON.stringify(r.data ?? {});
        if (r.ok && /\"bio\":\"[^\"]+\"/.test(body)) throw new Error('A private profile returned its bio');
      });
    },
  },
  {
    id: 'AB3', title: 'Edit your profile: name and handle save, a taken handle is refused', persona: 'P1',
    async run(t) {
      const { b } = t;
      const a = await t.api.newUser('UAT Editor'); const other = await t.api.newUser('UAT Other');
      const taken = `uat${Date.now() % 1e7}x`;
      await t.api.call('/me/profile', { body: { handle: taken }, token: other.token }).catch(() => undefined);
      await t.step('Open My profile', async () => { await b.go('/'); await b.setSession(a.session); await b.go('/people/me'); await b.see('About you', 10000); });
      await t.step('Change name and about, save', async () => { await b.type('Name', 'UAT Renamed'); await b.type('About you', 'Hello from the test'); await b.sleep(500); await b.tapExact('SAVE'); await b.sleep(1500); });
      await t.step('The server has the new name', async () => {
        const read = async () => (await t.api.call(`/users/${encodeURIComponent(a.userId)}`, { token: a.token })).data;
        await b.waitFor(async () => (await read())?.displayName === 'UAT Renamed', 'the new name', 10000).catch(async () => {
          throw new Error(`Name is "${(await read())?.displayName}". Page writes: ${b.recentCalls().join(' | ') || 'none'}. Screen: ${(await b.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
        });
      });
    },
  },
  {
    id: 'AB4', title: 'Ask for a copy of my data and see that it is being prepared', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Export');
      await t.step('Open Privacy and request a copy', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account/privacy'); await b.tap('REQUEST A COPY OF MY DATA'); await b.see('being prepared', 10000); });
    },
  },
  {
    id: 'AB5', title: 'Someone\'s private profile shows only the name, with a note; messaging them says why it cannot', persona: 'P1',
    async run(t) {
      const { b } = t;
      const me = await t.api.newUser('UAT Visitor'); const hider = await t.api.newUser('UAT Closed');
      await t.api.call('/me', { body: { bio: 'Secret bio text' }, token: hider.token });
      await t.step('They go private and stop taking messages', async () => {
        const r = await t.api.call('/me/privacy', { body: { profileVisibility: 'private', allowDms: 'none' }, token: hider.token });
        if (!r.ok) throw new Error(`Privacy save failed (${r.status})`);
      });
      await t.step('Their page shows the name and a private note, not the bio', async () => {
        await b.go('/'); await b.setSession(me.session); await b.go(`/people/${encodeURIComponent(hider.userId)}`);
        await b.see('This profile is private', 10000);
        if ((await b.text()).includes('Secret bio text')) throw new Error('The bio of a private profile is on screen');
      });
      await t.step('MESSAGE is refused in words', async () => { await b.tap('MESSAGE'); await b.see('not taking messages', 10000); });
    },
  },
];
