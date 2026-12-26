// Serves the site's page with this match's title, description and picture in its head, so a link shared
// to chat apps, search engines and other bots shows the match. People get the same page and the app draws on top.
const { app } = require('@azure/functions');

const API = process.env.API_URL || 'https://api.immerzap.com';
const SITE = process.env.SITE_URL || '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WORDS = { live: 'Live now', pre: 'Coming up', scheduled: 'Coming up', completed: 'Full time', finished: 'Full time' };

async function get(url) {
  const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
  return r.ok ? r.json() : null;
}

app.http('seo', {
  methods: ['GET'], authLevel: 'anonymous', route: 'seo',
  handler: async req => {
    const original = new URL(req.headers.get('x-ms-original-url') || req.url);
    const origin = SITE || original.origin;
    const shell = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(4000) }).then(r => r.text()).catch(() => '');
    const id = decodeURIComponent(original.pathname.split('/')[2] || '');
    let meta = null;
    if (/^[A-Za-z0-9_-]+$/.test(id)) {
      // The light scores call, not the whole match page: bots will not wait for that.
      const res = await get(`${API}/sports/matches/scores?ids=${encodeURIComponent(id)}`).catch(() => null);
      const m = res?.items?.[0];
      if (m?.teams?.length) {
        const names = m.teams.map(t => t.name).join(' v ');
        const venue = m.live?.where;
        meta = {
          title: names,
          description: [WORDS[m.status], m.summary, venue].filter(Boolean).join(' · ') + '. Free picks with points, live scores, stats and fan chat on Immerzap.',
          image: m.teams[0].flagUrl || m.teams[0].logoUrl || `${origin}/icon-512.png`,
          ld: { '@context': 'https://schema.org', '@type': 'SportsEvent', name: names, location: venue ? { '@type': 'Place', name: venue } : undefined },
        };
      }
    }
    if (!shell) return { status: 302, headers: { location: `${origin}/index.html` } };
    let html = shell;
    if (meta) {
      const url = `${origin}${original.pathname}`;
      const full = `${meta.title} · Immerzap`;
      const head = `<title>${esc(full)}</title><meta name="description" content="${esc(meta.description)}"><link rel="canonical" href="${esc(url)}">`
        + `<meta property="og:site_name" content="Immerzap"><meta property="og:type" content="website"><meta property="og:title" content="${esc(full)}">`
        + `<meta property="og:description" content="${esc(meta.description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(meta.image)}">`
        + `<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify(meta.ld).replace(/</g, '\\u003c')}</script>`;
      html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/g, '').replace(/<meta[^>]+(?:name="description"|property="og:[^"]*")[^>]*>/g, '').replace('</head>', () => `${head}</head>`);
    }
    // The screens are drawn by the browser, so it must not try to take over built markup.
    html = html.replace(/<script[^>]*>\s*globalThis\.__EXPO_ROUTER_HYDRATE__\s*=\s*true;?\s*<\/script>/g, '');
    return { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60, s-maxage=300' }, body: html };
  },
});
