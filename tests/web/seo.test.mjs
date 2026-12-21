import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, redraw, videos } from '../../scripts/web/seo.mjs';

const item = (contentId, info, extra = {}) => ({ contentId, info, ...extra });

test('lists each playable video once, without adverts, games or odd ids', () => {
  const info = { title: 'A', primaryUrl: 'u' };
  const found = videos([{ modules: [{ moduleId: 'm', items: [
    item('a', info), item('a', info), item('ad', info, { ad: {} }), item('g', info, { gameId: 'x' }),
    item('../etc', info), item('locked', { title: 'B' }),
  ] }] }, {}]);
  assert.deepEqual(found.map(v => [v.moduleId, v.contentId]), [['m', 'a']]);
});

test('sets one title and description and lets no catalogue text break out', () => {
  const out = page('<head><title>old</title><meta name="robots" content="noindex"/></head><body></body>', {
    title: 'A "<b>"', description: 'd', url: 'https://x/a', data: { name: '</script><i>' },
  });
  assert.equal(out.match(/<title>/g).length, 1);
  assert.match(out, /<title>A &quot;&lt;b&gt;&quot; · Immerzap<\/title>/);
  assert.doesNotMatch(out, /noindex|<\/script><i>/);
});

test('has the browser draw the page afresh', () => {
  assert.equal(redraw('<script id="_R_">globalThis.__EXPO_ROUTER_HYDRATE__=true;</script><p>'), '<p>');
});
