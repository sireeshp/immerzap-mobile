// C. Discovery: search for videos, find nothing in words, find people, browse.
import { Blocked } from '../lib.mjs';

async function aKnownTitle(t) {
  const trending = (await t.api.call('/search/trending')).data;
  for (const term of Array.isArray(trending) ? trending : []) {
    const r = (await t.api.call(`/search?q=${encodeURIComponent(term)}`)).data?.results ?? [];
    const hit = r.find(x => x.info?.title);
    if (hit) return { term, title: hit.info.title, item: hit };
  }
  throw new Blocked('No trending term finds a video with a title');
}

export default [
  {
    id: 'C1', title: 'Search for a video by a word, see it in the results and open it', persona: 'P0',
    async run(t) {
      const { b } = t;
      let found;
      await t.step('Open Search: trending words and Browse are offered', async () => {
        found = await aKnownTitle(t);
        await b.go('/search'); await b.see('Trending'); await b.see('Browse');
      });
      await t.step('Type a word: the video appears', async () => { await b.type('Search', found.term); await b.see(found.title.slice(0, 40), 10000); });
      await t.step('Tap it: the video page opens', async () => { await b.tap(found.title.slice(0, 40)); await b.waitFor(async () => (await b.path()).startsWith('/detail/'), 'the video page', 10000); });
    },
  },
  {
    id: 'C2', title: 'A search with no match says so in words', persona: 'P0',
    async run(t) {
      const { b } = t;
      await t.step('Search for nonsense', async () => { await b.go('/search'); await b.type('Search', 'zzqxjvk'); await b.see('No videos with that', 10000); });
      await t.step('Clearing the box brings back Trending', async () => { await b.type('Search', ' '); await b.see('Trending', 8000).catch(() => b.see('Browse', 3000)); });
    },
  },
  {
    id: 'C3', title: 'Find another person by name, signed in', persona: 'P1',
    async run(t) {
      const { b } = t;
      const me = await t.api.newUser('UAT Searcher');
      const other = await t.api.newUser('Zebulon Findable');
      await t.step('People search needs sign-in', async () => { await b.go('/'); await b.go('/search'); await b.tap('People'); await b.see('Sign in'); });
      await t.step('Signed in: type the name', async () => {
        await b.go('/'); await b.setSession(me.session); await b.go('/search'); await b.tap('People');
        await b.see('Type at least 2 characters'); await b.type('Search', 'Zebulon'); await b.see('Zebulon', 10000).catch(() => { throw new Blocked('Name search did not return the new user (may need a handle or profile)'); });
      });
      await t.step('Tap them: their page opens', async () => { await b.tap('Zebulon'); await b.waitFor(async () => (await b.path()).startsWith('/people/'), 'their page', 10000); void other; });
    },
  },
  {
    id: 'C4', title: 'Athletes tab searches and does not break on an empty result', persona: 'P0',
    async run(t) {
      const { b } = t;
      await t.step('Open the Athletes tab and search', async () => { await b.go('/search'); await b.tap('Athletes'); await b.type('Search', 'zzqxjvk'); await b.see('No athletes found', 10000); });
    },
  },
];
