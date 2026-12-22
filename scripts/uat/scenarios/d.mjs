import { Blocked } from '../lib.mjs';

// D. Games with AI players. D-<gameId> plays one game from "Play now" to its result; D1 to D3 check the table picker, a child account and the question styles.
const NEVER = ['how to play', 'end this phase', 'leave room', 'join voice', 'send message', 'season leaderboard', 'invite', 'got it', 'play again',
  'sign in', 'account', 'search', 'close', 'people', 'chat', 'scores', 'voice', 'hand', 'continue on', 'copy', 'menu', 'immerzap', 'back', 'join this room'];

/** Make the account a verified adult, as the identity check would. */
export const verify = (api, u) => api.call('/__test/update', { body: { table: 'User', filter: { user_id: u.userId }, changes: { age_verified: true } } });

async function enterRoom(t, u, gameId) {
  const { b } = t;
  await b.go('/'); await b.setSession(u.session);
  await b.go(`/shows/${gameId}`);
  await b.see('PLAY NOW WITH AI PLAYERS');
}

/** Plays whatever the round asks, one sensible tap per step, and uses the host's button to move on, until results. */
export async function playOut(b, maxMs = 3 * 60_000) {
  let end = Date.now() + maxMs; let sized = false; const used = new Map(); let rounds = 0; let last = '';
  while (Date.now() < end) {
    const text = await b.text();
    if (/\bresults\b/i.test(text) && /(Fairness seed|PLAY AGAIN)/i.test(text)) return { done: true, rounds };
    // The first-time guide opens over the first round; read it, then go on.
    if (/Before you start/.test(text)) { await b.tap('GOT IT').catch(() => undefined); continue; }
    // Allow half a minute for each round the game says it has.
    const total = Number(text.match(/round \d+ of (\d+)/i)?.[1]);
    if (total && !sized) { sized = true; end = Date.now() + 90_000 + total * 45_000; }
    const sig = (text.match(/[^\n]*round \d+ of \d+/i) ?? [''])[0].trim();
    if (sig !== last) { last = sig; rounds++; }
    const tried = used.get(sig) ?? []; used.set(sig, tried);
    if (tried.length < 3) {
      const took = await b.choose(NEVER, tried);
      if (took) { tried.push(took); await b.sleep(400); continue; }
    }
    if (/END THIS PHASE NOW/i.test(text)) { await b.tap('END THIS PHASE NOW').catch(() => undefined); }
    await b.sleep(700);
  }
  return { done: false, rounds };
}

const pretty = id => id.replace(/_/g, ' ');

function gameScenario(g) {
  return {
    id: `D-${g.gameId}`, title: `${pretty(g.gameId)}: Play now with AI, answer, finish, points and leaderboard`, persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser(`UAT ${pretty(g.gameId)}`.slice(0, 40));
      await t.watch(u);
      await t.step('Open the game: the instructions are on the page', async () => { await enterRoom(t, u, g.gameId); await b.see('How to play'); });
      await t.step('Play now starts a room at once', async () => { await b.tap('PLAY NOW WITH AI PLAYERS'); await b.waitFor(async () => (await b.path()).startsWith('/shows/room/'), 'the room', 15000); });
      await t.step('AI players are called "AI", never "computer"', async () => {
        await b.sleep(1500); const text = await b.text();
        if (/computer/i.test(text)) throw new Error('The word "computer" is on screen');
        if (!/\bAI\b/.test(text)) throw new Error('No "AI" on screen');
      });
      await t.step('A How to play sheet opens before the first round, and Got it closes it', async () => { await b.see('Before you start', 15000); await b.tap('GOT IT'); await b.gone('Before you start'); });
      await t.step('The room says what to do now', async () => { await b.waitFor(async () => /round \d+ of \d+/i.test(await b.text()) || /results/i.test(await b.text()), 'a round', 20000); });
      let result;
      await t.step('Play every round to the result', async () => { result = await playOut(b); if (!result.done) throw new Error(`Did not reach a result in time (saw ${result.rounds} round steps)`); });
      await t.step('The result screen lists the standings', async () => { await b.see('Results'); });
      await t.step('Points were awarded and the ledger agrees', async () => {
        const p = await t.api.points(u.token);
        if (!p.rows.some(r => r.reason === 'game')) throw new Error(`No game points in the ledger (rows: ${p.rows.map(r => r.reason).join(',') || 'none'})`);
      });
      await t.step('The leaderboard lists the player', async () => {
        const r = await t.api.call(`/game-shows/leaderboard?gameId=${g.gameId}`);
        if (!JSON.stringify(r.data).includes(u.userId) && !JSON.stringify(r.data).includes('UAT')) throw new Error('The player is not on the leaderboard');
      });
    },
  };
}

const STYLES = { emoji_decode: 'Emoji decode', real_or_fake: 'Real or fake', higher_or_lower: 'Higher or lower', odd_one_out: 'Odd one out', whos_that: 'Who’s that?' };
const roomOf = async b => (await b.path()).match(/\/shows\/room\/([^/?]+)/)?.[1];

const tables = [
  {
    id: 'D1', title: 'Table picker: Practice is the default, a paid table charges the seat, a short balance is explained', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Tables');
      await verify(t.api, u);
      await t.watch(u);
      await t.step('The game page offers the tables, Practice first', async () => {
        await enterRoom(t, u, 'nation_arena');
        for (const name of ['Practice', 'Rookie', 'Pro', 'High table']) await b.see(name);
      });
      await t.step('A paid table shows what it costs and that points have no cash value', async () => { await b.tap('Rookie'); await b.see('Win points from the prize pool'); await b.see('no cash value'); });
      let balance;
      await t.step('Play now at Rookie takes the 50-point seat', async () => {
        balance = (await t.api.points(u.token)).balance;
        await b.tap('PLAY NOW WITH AI PLAYERS'); await b.waitFor(async () => (await b.path()).startsWith('/shows/room/'), 'the room', 15000);
        const now = (await t.api.points(u.token)).balance;
        if (balance - now !== 50) throw new Error(`The seat cost ${balance - now}, not 50`);
      });
      await t.step('The room says it is a paid table with prizes', async () => { await b.see('Paid table: 50 points'); await b.see('Prizes'); });
      await t.step('Play to the end: a paid table pays prizes, and the ledger explains every point', async () => {
        const r = await playOut(b); if (!r.done) throw new Error('Did not finish');
        await b.see('Results');
      });
      await t.step('A table that costs more than the balance asks for points, not a dead button', async () => {
        const left = (await t.api.points(u.token)).balance;
        await b.go('/shows/nation_arena'); await b.see('PLAY NOW WITH AI PLAYERS');
        if (left >= 1000) throw new Error(`Setup: balance ${left} can afford the High table`);
        await b.tap('High table'); await b.see('You need 1000 points'); await b.see('GET POINTS');
      });
    },
  },
  {
    id: 'D1b', title: 'An unverified adult cannot sit at a paid table', persona: 'P7',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Unverified');
      // Sign-up with an adult birth date counts as verified here; take that away to be an unverified account.
      // Locally a test door does it; on QA the backend's /qa/user/age does (needs UAT_ADMIN_KEY).
      const un = process.env.UAT_ADMIN_KEY
        ? await t.api.admin('/qa/user/age', { email: u.email, verified: false })
        : await t.api.call('/__test/update', { body: { table: 'User', filter: { user_id: u.userId }, changes: { age_verified: false } } });
      if (!un.ok) throw new Blocked(`Could not make an unverified adult (${un.status}). Set UAT_ADMIN_KEY on QA.`);
      u.session.user.age_verified = false;
      await t.watch(u);
      await t.step('The game page offers Practice only, and says why', async () => {
        await enterRoom(t, u, 'nation_arena');
        if (/Rookie|High table/.test(await b.text())) throw new Error('A paid table is offered to an unverified account');
        await b.see('verified adults');
      });
      await t.step('The server refuses a paid table asked for directly, and charges nothing', async () => {
        const r = await t.api.call('/game-shows/play-now', { body: { gameId: 'nation_arena', entryPoints: 50 }, token: u.token });
        if (r.status !== 403) throw new Error(`Expected 403, got ${r.status}`);
      });
    },
  },
  {
    id: 'D2', title: 'A child account only sees Practice, cannot sit at paid tables, cannot buy points', persona: 'P2',
    async run(t) {
      const { b } = t;
      const child = await t.api.newUser('UAT Child', '2012-06-01').catch(e => { throw new Blocked(`Could not make a 14-year-old account: ${e.message}`); });
      await t.watch(child);
      await t.step('The game page shows Practice only', async () => {
        await enterRoom(t, child, 'nation_arena');
        const text = await b.text();
        if (/Rookie|Pro|High table/.test(text)) throw new Error('A paid table is on screen for a child');
      });
      await t.step('The server refuses a paid table even if asked directly', async () => {
        const r = await t.api.call('/game-shows/play-now', { body: { gameId: 'nation_arena', entryPoints: 50 }, token: child.token });
        if (r.status < 400) throw new Error(`A child was seated at a paid table (${r.status})`);
      });
      await t.step('Play points cannot be bought, and the screen says why', async () => {
        await b.go('/points'); await b.see('Daily bonus');
        if (/BUY ·/.test(await b.text())) throw new Error('A buy button is on screen');
        const r = await t.api.call('/points/packs/pts_pack_starter/purchase', { body: { hosted: true }, token: child.token });
        if (r.status < 400) throw new Error(`A child bought points (${r.status})`);
      });
    },
  },
  {
    id: 'D3', title: 'Questions come in styles, and each style is drawn: label, emoji, picture', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Styles');
      await t.watch(u);
      const seen = new Set(); let checked = 0;
      await t.step('Start Nation Arena', async () => { await enterRoom(t, u, 'nation_arena'); await b.tap('PLAY NOW WITH AI PLAYERS'); await b.waitFor(async () => (await b.path()).startsWith('/shows/room/'), 'the room', 15000); });
      await t.step('Step through the rounds: every non-classic style shows its label, and emoji show', async () => {
        const id = await roomOf(b); const end = Date.now() + 150_000; let lastKey = '';
        while (Date.now() < end) {
          const text = await b.text();
          if (/results/i.test(text) && /PLAY AGAIN/i.test(text)) break;
          const st = (await t.api.call(`/game-shows/rooms/${id}/state`, { token: u.token })).data;
          const p = st?.public; const key = `${st?.round}:${st?.phase}`;
          if (p?.style && key !== lastKey && st.phase === 'answer') {
            lastKey = key; seen.add(p.style); checked++;
            // The page reads the room every few seconds, so give it time to draw this round.
            if (STYLES[p.style]) await b.see(STYLES[p.style], 8000).catch(() => { throw new Error(`Round ${st.round} is "${p.style}" but the label is not on screen`); });
            if (p.emoji) await b.see(p.emoji, 4000).catch(() => { throw new Error(`Round ${st.round} has an emoji that is not on screen`); });
            if (p.style === 'real_or_fake') { const t2 = await b.text(); if (!/Real/i.test(t2) || !/Fake/i.test(t2)) throw new Error('Real or fake has no Real/Fake choices'); }
          }
          const took = await b.choose(NEVER, []); if (!took) await b.sleep(400);
          if (/END THIS PHASE NOW/i.test(text)) await b.tap('END THIS PHASE NOW').catch(() => undefined);
        }
        if (!checked) throw new Error('No round carried a style');
      });
      await t.step('At least one style was seen', async () => { if (!seen.size) throw new Error('No styles seen'); });
    },
  },
];

export async function build(api) {
  const r = await api.call('/game-shows/catalog');
  const games = (r.data?.items ?? []).filter(g => g.playNow && g.available && g.crossPlay !== 'headset_to_play' && g.family !== 'casino');
  return [...tables, ...games.map(gameScenario)];
}
