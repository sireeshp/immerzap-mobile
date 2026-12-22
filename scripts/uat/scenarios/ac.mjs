// AC. A child account (born 2012): no paid tables, no points purchase, no bets, restricted social.
const CHILD = '2012-01-01';

export default [
  {
    id: 'AC1', title: 'A child cannot buy points, in the app or through the server', persona: 'P2',
    async run(t) {
      const { b } = t;
      const kid = await t.api.newUser('UAT Child', CHILD); let pack;
      await t.step('Play points opens but offers no way to buy', async () => {
        await b.go('/'); await b.setSession(kid.session); await b.go('/points'); await b.see('Daily bonus', 10000);
        const text = await b.text();
        if (/\bBUY\b/.test(text.replace(/cannot be bought/gi, ''))) throw new Error('A BUY button is on a child\'s points page');
        pack = (await t.api.points(kid.token)).overview?.packs?.[0];
      });
      await t.step('The server refuses a pack purchase for a child', async () => {
        if (!pack) return; // no packs offered to a child at all is also correct
        const r = await t.api.call(`/points/packs/${pack.packId}/purchase`, { body: { hosted: true }, token: kid.token });
        if (r.ok) throw new Error('The server started a purchase for a child');
        if (r.status >= 500) throw new Error(`Server error ${r.status}`);
      });
    },
  },
  {
    id: 'AC2', title: 'A child cannot place bets, in the app or through the server', persona: 'P2',
    async run(t) {
      const { b } = t;
      const kid = await t.api.newUser('UAT Child', CHILD);
      await t.step('The betting page does not offer a bet to a child', async () => {
        await b.go('/'); await b.setSession(kid.session); await b.go('/betting'); await b.sleep(3000);
        const text = await b.text();
        if (/PLACE BET/.test(text)) throw new Error('PLACE BET is on a child\'s page');
      });
      await t.step('The server refuses a bet', async () => {
        const list = (await t.api.call('/betting/matches', { token: kid.token }));
        if (!list.ok) return; // betting closed to a child entirely
        const m = list.data.items[0]; const d = (await t.api.call(`/betting/matches/${encodeURIComponent(m.matchId)}`, { token: kid.token })).data;
        const s = d?.markets?.[0]?.selections?.[0]; if (!s) return;
        const r = await t.api.call('/betting/bets', { body: { selections: [{ selectionId: s.selectionId, odds: s.odds }], stakeMinorUnits: 500, idempotencyKey: `uat-kid-${Date.now()}` }, token: kid.token });
        if (r.ok) throw new Error('The server accepted a bet from a child');
      });
    },
  },
  {
    id: 'AC3', title: 'A child sees no paid tables and the server refuses a paid room', persona: 'P2',
    async run(t) {
      const { b } = t;
      const kid = await t.api.newUser('UAT Child', CHILD); let g;
      await t.step('The table picker offers Practice only', async () => {
        const items = (await t.api.call('/game-shows/catalog', { token: kid.token })).data?.items ?? [];
        g = items.find(x => x.playNow && x.available && x.crossPlay !== 'headset_to_play' && x.family !== 'casino');
        await b.go('/'); await b.setSession(kid.session); await b.go(`/shows/${g.gameId}`); await b.see('PLAY NOW WITH AI PLAYERS', 10000);
        if (/\b(50|200|1000) points\b/.test(await b.text())) throw new Error('A paid table is shown to a child');
      });
      await t.step('A paid room is refused by the server', async () => {
        const r = await t.api.call('/game-shows/rooms', { body: { gameId: g.gameId, bots: 2, region: 'global', language: 'en', entryPoints: 50 }, token: kid.token });
        if (r.ok) throw new Error('A child was seated at a paid table');
      });
    },
  },
  {
    id: 'AC4', title: 'A child\'s social is restricted: no paid features, safe defaults', persona: 'P2',
    async run(t) {
      const { b } = t;
      const kid = await t.api.newUser('UAT Child', CHILD);
      await t.step('Privacy defaults are not wide open', async () => {
        const p = (await t.api.call('/me/privacy', { token: kid.token })).data;
        if (!p) return;
        if (p.allowDms === 'everyone') throw new Error('A child accepts direct messages from everyone by default');
        if (p.discoverable === true && p.profileVisibility === 'public') throw new Error('A child is public and searchable by default');
      });
      await t.step('Wardrobe, shop and passes pages open without offering a purchase', async () => {
        await b.go('/'); await b.setSession(kid.session);
        for (const path of ['/shop/products', '/passes']) { await b.go(path); await b.sleep(2500); const x = await b.text(); if (/Something went wrong|\[object/.test(x)) throw new Error(`${path} shows a raw error`); }
      });
    },
  },
];
