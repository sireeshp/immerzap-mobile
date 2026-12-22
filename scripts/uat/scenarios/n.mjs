// N. Alerts: what triggers one, what the Alerts page shows, tapping opens the right place, preferences, phone registration.
// A real push to a phone (banner, sound, tap from the lock screen) cannot be driven from a browser: that stays on the manual list.
import { Blocked } from '../lib.mjs';

async function aGame(t) {
  const items = (await t.api.call('/game-shows/catalog')).data?.items ?? [];
  const g = items.find(x => x.playNow && x.available && x.crossPlay !== 'headset_to_play' && x.family !== 'casino' && x.maxPlayers >= 2);
  if (!g) throw new Blocked('No game to invite to');
  return g;
}
const mine = async (t, u) => (await t.api.call('/me/notifications', { token: u.token })).data;

export default [
  {
    id: 'N1', title: 'A game invite makes an alert; tapping it opens the room and marks it read', persona: 'P1',
    async run(t) {
      const { b } = t;
      const host = await t.api.newUser('UAT Inviter'); const guest = await t.api.newUser('UAT Invited');
      let room;
      await t.step('The host makes a room and invites the guest', async () => {
        const g = await aGame(t);
        room = await t.api.call('/game-shows/rooms', { body: { gameId: g.gameId, bots: 0, region: 'global', language: 'en' }, token: host.token });
        if (!room.ok) throw new Error(`Room failed (${room.status})`);
        const r = await t.api.call(`/game-shows/rooms/${encodeURIComponent(room.data.roomId)}/invite`, { body: { userIds: [guest.userId] }, token: host.token });
        if (!r.ok) throw new Blocked(`Invite refused (${r.status}): ${JSON.stringify(r.data).slice(0, 100)}`);
      });
      await t.step('The server keeps one unread alert with where it opens', async () => {
        const n = await mine(t, guest); const a = n.items.find(x => x.type === 'game_invite');
        if (!a) throw new Error('No game_invite alert stored');
        if (a.read) throw new Error('A new alert is already read');
        if (a.open?.action !== 'JoinGameRoom' || !a.open?.roomId) throw new Error(`open is ${JSON.stringify(a.open)}`);
        if (a.data?.code !== room.data.code) throw new Error('The alert does not carry the room code');
      });
      await t.step('The Alerts page lists it as unread', async () => { await b.go('/'); await b.setSession(guest.session); await b.go('/account/alerts'); await b.see('invited you to play', 10000); await b.see('1 unread'); });
      await t.step('Tap it: the room opens', async () => { await b.tapWords('UAT Inviter invited you to play'); await b.waitFor(async () => (await b.path()).startsWith('/shows/room/'), 'the room', 10000); });
      await t.step('It is now read', async () => { const a = (await mine(t, guest)).items.find(x => x.type === 'game_invite'); if (!a.read) throw new Error('Still unread after opening'); });
    },
  },
  {
    id: 'N2', title: 'A direct message makes an alert with the sender and the start of the text; Mark all as read clears the count', persona: 'P1',
    async run(t) {
      const { b } = t;
      const from = await t.api.newUser('UAT Sender'); const to = await t.api.newUser('UAT Receiver');
      await t.step('One person messages the other', async () => {
        const th = await t.api.call('/dms/group', { body: { member_ids: [to.userId], name: 'UAT chat' }, token: from.token });
        if (!th.ok) throw new Error(`Thread failed (${th.status}) ${JSON.stringify(th.data).slice(0, 100)}`);
        const m = await t.api.call(`/dms/${encodeURIComponent(th.data.id)}/messages`, { body: { text: 'Are you coming to the match?' }, token: from.token });
        if (!m.ok) throw new Error(`Message failed (${m.status})`);
      });
      await t.step('The receiver sees the alert with sender and text', async () => { await b.go('/'); await b.setSession(to.session); await b.go('/account/alerts'); await b.see('UAT Sender', 10000); await b.see('Are you coming to the match?'); });
      await t.step('Mark all as read: the unread count goes', async () => {
        await b.tap('MARK ALL AS READ'); await b.gone('unread', 8000);
        const n = await mine(t, to); if (n.items.some(x => !x.read)) throw new Error('Something is still unread on the server');
      });
    },
  },
  {
    id: 'N3', title: 'Registering a phone for push: the server takes it, refuses a wrong platform, and forgets it on removal', persona: 'P1',
    async run(t) {
      const u = await t.api.newUser('UAT Phone');
      const dev = `uat-device-${Date.now()}`;
      await t.step('An Expo token is registered with its device id', async () => {
        const r = await t.api.call('/me/push-tokens', { body: { platform: 'expo', token: `ExponentPushToken[uat${Date.now()}]`, device_id: dev }, token: u.token });
        if (r.status !== 204) throw new Error(`Status ${r.status}`);
      });
      await t.step('Registering the same device again does not break', async () => {
        const r = await t.api.call('/me/push-tokens', { body: { platform: 'expo', token: `ExponentPushToken[uat2${Date.now()}]`, device_id: dev }, token: u.token });
        if (r.status !== 204) throw new Error(`Status ${r.status}`);
      });
      await t.step('A wrong platform is refused', async () => {
        const r = await t.api.call('/me/push-tokens', { body: { platform: 'carrier-pigeon', token: 'x' }, token: u.token });
        if (r.status !== 400) throw new Error(`Status ${r.status}, wanted 400`);
      });
      await t.step('Registering needs sign-in', async () => {
        const r = await t.api.call('/me/push-tokens', { body: { platform: 'expo', token: 'x' } });
        if (r.status !== 401 && r.status !== 403) throw new Error(`Status ${r.status}, wanted 401`);
      });
      await t.step('Removing without a token or device id is refused; with the device id it works', async () => {
        const bad = await t.api.call('/me/push-tokens', { method: 'DELETE', token: u.token });
        if (bad.status !== 400) throw new Error(`Bare delete gave ${bad.status}`);
        const ok = await t.api.call(`/me/push-tokens?device_id=${encodeURIComponent(dev)}`, { method: 'DELETE', token: u.token });
        if (ok.status !== 204) throw new Error(`Delete gave ${ok.status}`);
      });
    },
  },
  {
    id: 'N4', title: 'Alert preferences: marketing starts off, switches save and stay after a reload', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Prefs');
      await t.step('Defaults: marketing off, the rest on', async () => {
        const p = (await t.api.call('/me/notification-preferences', { token: u.token })).data;
        if (p.marketing !== false || p.social !== true || p.wallet !== true) throw new Error(`Defaults: ${JSON.stringify(p)}`);
      });
      await t.step('Turn on Offers and news, turn off Wallet in the app', async () => {
        await b.go('/'); await b.setSession(u.session); await b.go('/account/alerts'); await b.see('Send me alerts about', 10000);
        await b.tapExact('Offers and news'); await b.sleep(1200); await b.tapExact('Wallet'); await b.sleep(1200);
        await b.waitFor(async () => { const p = (await t.api.call('/me/notification-preferences', { token: u.token })).data; return p.marketing === true && p.wallet === false; }, 'both switches on the server', 8000);
      });
      await t.step('After a reload they are still set, and the rest are untouched', async () => {
        await b.reload(); await b.see('Send me alerts about', 10000);
        const p = (await t.api.call('/me/notification-preferences', { token: u.token })).data;
        if (p.marketing !== true || p.wallet !== false || p.social !== true) throw new Error(`After reload: ${JSON.stringify(p)}`);
      });
      await t.step('An unknown switch cannot be written', async () => {
        await t.api.call('/me/notification-preferences', { body: { isAdmin: true, social: false }, token: u.token });
        const p = (await t.api.call('/me/notification-preferences', { token: u.token })).data;
        if ('isAdmin' in p) throw new Error('An unknown field was stored'); if (p.social !== false) throw new Error('A known switch was not saved');
      });
    },
  },
];
