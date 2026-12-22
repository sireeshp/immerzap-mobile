// D (two people). Two real browsers: one hosts, one joins with the code.
import { Blocked } from '../lib.mjs';
import { playOut } from './d.mjs';

async function pickGame(t, wantMax) {
  const items = (await t.api.call('/game-shows/catalog')).data?.items ?? [];
  const ok = items.filter(g => g.playNow && g.available && g.crossPlay !== 'headset_to_play' && g.family !== 'casino' && g.minPlayers <= 2 && g.maxPlayers >= 2);
  if (!ok.length) throw new Blocked('No game can be played by two people here');
  return wantMax ? ok.sort((a, b) => a.maxPlayers - b.maxPlayers)[0] : ok.sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
}
const room = (t, host, g) => t.api.call('/game-shows/rooms', { body: { gameId: g.gameId, bots: 0, region: 'global', language: 'en' }, token: host.token });

async function open(b, u, path) { await b.go('/'); await b.setSession(u.session); await b.go(path); }
async function joinByCode(b, u, code) {
  await open(b, u, '/shows'); await b.type('Join a room with its code', code); await b.tap('JOIN');
  await b.waitFor(async () => (await b.path()).startsWith('/shows/room/'), 'the room', 15000);
}

export default [
  {
    id: 'D-two-play', title: 'Two people: one hosts, the other joins with the code, both play to the result', persona: 'P1',
    async run(t) {
      const host = await t.api.newUser('UAT Host'); const guest = await t.api.newUser('UAT Guest');
      const hb = t.b; const gb = await t.second();
      let g; let r;
      await t.step('The host makes a room with no AI players', async () => {
        g = await pickGame(t, false); r = await room(t, host, g);
        if (!r.ok) throw new Error(`Room failed (${r.status}) ${JSON.stringify(r.data).slice(0, 120)}`);
        await open(hb, host, `/shows/room/${encodeURIComponent(r.data.roomId)}`); await hb.see(r.data.code);
      });
      await t.step('The guest types the code on the Games page and lands in the same room', async () => { await joinByCode(gb, guest, r.data.code); await gb.see('UAT Host', 10000); });
      await t.step('The host sees the guest arrive', async () => { await hb.tap('People').catch(() => undefined); await hb.see('UAT Guest', 10000); });
      await t.step('The guest cannot start it; the host can', async () => { await gb.see('Waiting for the host to start'); await hb.tap('START'); });
      await t.step('Both reach a result', async () => {
        const [a, c] = await Promise.all([playOut(hb, 4 * 60_000), playOut(gb, 4 * 60_000)]);
        if (!a.done || !c.done) throw new Error(`Result not reached (host ${a.done}, guest ${c.done})`);
      });
      await t.step('Both are on the standings', async () => {
        for (const b of [hb, gb]) { const text = await b.text(); if (!/UAT Host/.test(text) || !/UAT Guest/.test(text)) throw new Error('Standings are missing a person'); }
      });
      await t.step('Both were paid game points', async () => {
        for (const u of [host, guest]) if (!(await t.api.points(u.token)).rows.some(x => x.reason === 'game')) throw new Error(`${u.email} got no game points`);
      });
    },
  },
  {
    id: 'D-two-leave', title: 'Two people: the guest leaves mid-game; the host is not stuck', persona: 'P1',
    async run(t) {
      const host = await t.api.newUser('UAT Host'); const guest = await t.api.newUser('UAT Guest');
      const hb = t.b; const gb = await t.second();
      let r;
      await t.step('Host starts a room, guest joins', async () => {
        const g = await pickGame(t, false); r = await room(t, host, g);
        await open(hb, host, `/shows/room/${encodeURIComponent(r.data.roomId)}`); await joinByCode(gb, guest, r.data.code);
        await hb.tap('People').catch(() => undefined); await hb.see('UAT Guest', 10000); await hb.tap('START');
      });
      await t.step('The guest leaves in the middle', async () => {
        await gb.waitFor(async () => /round \d+ of \d+/i.test(await gb.text()), 'a round', 20000);
        await gb.tap('GOT IT').catch(() => undefined); await gb.tap('People').catch(() => undefined); await gb.tap('LEAVE ROOM');
        await gb.waitFor(async () => !(await gb.path()).startsWith('/shows/room/'), 'leaving the room', 10000);
      });
      await t.step('The host\'s game goes on to a result', async () => { const a = await playOut(hb, 4 * 60_000); if (!a.done) throw new Error('The host never reached a result'); });
      await t.step('The guest is not left holding the room', async () => {
        const rr = await t.api.call(`/game-shows/rooms/${encodeURIComponent(r.data.code)}`, { token: guest.token });
        const youStill = (rr.data?.players ?? []).some(p => p.userId === guest.userId && !p.left);
        if (youStill && rr.data?.status === 'playing') throw new Error('Guest still seated in a playing room');
      });
    },
  },
  {
    id: 'D-two-full', title: 'A full room turns the next person away in words', persona: 'P1',
    async run(t) {
      const host = await t.api.newUser('UAT Host'); const late = await t.api.newUser('UAT Late');
      let r;
      await t.step('Fill every seat', async () => {
        const g = await pickGame(t, true); r = await room(t, host, g);
        for (let i = 1; i < g.maxPlayers; i++) { const u = await t.api.newUser(`UAT Seat ${i}`); const j = await t.api.call(`/game-shows/rooms/${encodeURIComponent(r.data.code)}/join`, { body: {}, token: u.token }); if (!j.ok) throw new Error(`Seat ${i} refused (${j.status})`); }
      });
      await t.step('The late person types the code and is told it is full', async () => {
        await open(t.b, late, '/shows'); await t.b.type('Join a room with its code', r.data.code); await t.b.tap('JOIN');
        await t.b.see('full', 10000).catch(() => t.b.see('watching', 5000));
      });
    },
  },
];
