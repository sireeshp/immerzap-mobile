// M. Resilience: the network drops, the page is reloaded, the sign-in stops working.
import { Blocked } from '../lib.mjs';
import { playOut } from './d.mjs';

async function aGame(t) {
  const items = (await t.api.call('/game-shows/catalog')).data?.items ?? [];
  const g = items.filter(x => x.playNow && x.available && x.crossPlay !== 'headset_to_play' && x.family !== 'casino').sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
  if (!g) throw new Blocked('No game to play here');
  return g;
}
const inRoom = async b => (await b.path()).startsWith('/shows/room/');

export default [
  {
    id: 'M1', title: 'The network drops in the middle of a game and comes back: the game carries on', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Offline'); let g;
      await t.step('Start a game with AI players', async () => {
        g = await aGame(t); await b.go('/'); await b.setSession(u.session); await b.go(`/shows/${g.gameId}`);
        await b.tap('PLAY NOW WITH AI PLAYERS'); await b.waitFor(() => inRoom(b), 'the room', 15000);
        await b.see('Before you start', 15000); await b.tap('GOT IT');
      });
      await t.step('Go offline for a while: the page stays up and does not blank', async () => {
        await b.offline(true); await b.sleep(8000);
        const text = await b.text();
        if (text.trim().length < 50) throw new Error('The page went blank while offline');
        if (!(await inRoom(b))) throw new Error('The app left the room because the network dropped');
      });
      await t.step('Back online: play to the result', async () => {
        await b.offline(false);
        const r = await playOut(b, 4 * 60_000); if (!r.done) throw new Error('The game did not reach a result after the network came back');
      });
    },
  },
  {
    id: 'M2', title: 'Reload the page in the middle of a game: you are back in the same room', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Reload'); let url;
      await t.step('Start a game', async () => {
        const g = await aGame(t); await b.go('/'); await b.setSession(u.session); await b.go(`/shows/${g.gameId}`);
        await b.tap('PLAY NOW WITH AI PLAYERS'); await b.waitFor(() => inRoom(b), 'the room', 15000);
        await b.see('Before you start', 15000); await b.tap('GOT IT'); url = await b.path();
      });
      await t.step('Reload: same room, still signed in, still a player', async () => {
        await b.reload(); await b.waitFor(async () => (await b.path()) === url, 'the same room address', 10000);
        await b.waitFor(async () => /round \d+ of \d+|Results/i.test(await b.text()), 'the game to show again', 20000);
        if (/Sign in/.test(await b.text()) && !/Account/.test(await b.text())) throw new Error('Signed out by the reload');
      });
      await t.step('The game still plays to the result', async () => { const r = await playOut(b, 4 * 60_000); if (!r.done) throw new Error('No result after the reload'); });
    },
  },
  {
    id: 'M3', title: 'An expired or revoked sign-in: the app asks to sign in again and does not crash', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Expired');
      await t.step('Signed in, the Account page opens', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account'); await b.see('Play points', 10000); });
      await t.step('The sign-in stops working (token no longer valid)', async () => {
        await b.setSession({ ...u.session, token: `${u.token}x`, userToken: u.session.userToken ? `${u.session.userToken}x` : undefined });
        await b.go('/points');
      });
      await t.step('The page offers Sign in instead of an error wall', async () => {
        await b.waitFor(async () => /Sign in/i.test(await b.text()), 'a sign-in prompt', 10000);
        const text = await b.text();
        if (/Something went wrong|undefined|\[object/i.test(text)) throw new Error('A raw error is on screen');
      });
      await t.step('Signing in again with the password works and comes back', async () => {
        await b.go('/sign-in?via=email'); await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in');
        await b.waitFor(async () => !(await b.path()).startsWith('/sign-in'), 'leaving Sign in', 15000);
      });
    },
  },
];
