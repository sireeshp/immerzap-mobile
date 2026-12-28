// Finishes the website build for search engines: a page for every video in the catalogue,
// titles and descriptions for the main pages, sitemap.xml and robots.txt.
//   node scripts/web/seo.mjs [folder]     SITE_URL and API_URL override the defaults.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));

export const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Ids become file names and addresses, so anything odd is left out.
const safe = id => /^[A-Za-z0-9_-]+$/.test(id ?? '');

/** The videos in one screen's answer: not adverts, not games, each once. */
export function videos(containers) {
  const seen = new Map();
  for (const c of containers) {
    for (const module of c.modules ?? []) {
      for (const item of module.items ?? []) {
        const moduleId = item.moduleId ?? module.moduleId;
        if (item.ad || item.gameId || !item.info?.title || !item.info.primaryUrl) continue;
        if (safe(moduleId) && safe(item.contentId)) seen.set(item.contentId, { moduleId, contentId: item.contentId, info: item.info });
      }
    }
  }
  return [...seen.values()];
}

/**
 * The screens are drawn by the browser, not built in, so it must draw the page afresh
 * instead of trying to take over the built markup (React would report a mismatch).
 */
export const redraw = html => html.replace(/<script[^>]*>\s*globalThis\.__EXPO_ROUTER_HYDRATE__\s*=\s*true;?\s*<\/script>/g, '');

/** Sets a page's title, description and share tags, and adds text a crawler can read without scripts. */
export function page(html, { title, description, url, image, body = '', data }) {
  const full = title === 'Immerzap' ? title : `${title} · Immerzap`;
  const head = [
    `<title>${escape(full)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${escape(url)}">`,
    `<meta property="og:site_name" content="Immerzap">`,
    `<meta property="og:type" content="${data ? 'video.other' : 'website'}">`,
    `<meta property="og:title" content="${escape(full)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:url" content="${escape(url)}">`,
    image ? `<meta property="og:image" content="${escape(image)}"><meta name="twitter:card" content="summary_large_image">` : '',
    // "<" is escaped so catalogue text cannot close the script tag.
    data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : '',
  ].join('');
  return html
    .replace(/<title[^>]*>[\s\S]*?<\/title>/g, '')
    .replace(/<meta[^>]+(?:name="(?:description|robots)"|property="og:[^"]*")[^>]*>/g, '')
    .replace('</head>', () => `${head}</head>`)
    .replace('</body>', () => `${body ? `<noscript>${body}</noscript>` : ''}</body>`);
}

async function main() {
  const out = process.argv[2] ?? join(root, 'dist');
  const site = (process.env.SITE_URL ?? 'https://app.immerzap.com').replace(/\/$/, '');
  const api = (process.env.API_URL ?? json('app.json').expo.extra.apiBaseUrl).replace(/\/$/, '');
  const pages = json('src/web/pages.json');
  const get = async path => {
    const res = await fetch(api + path, { headers: { 'X-App-Platform': 'web', 'X-App-Store': 'web' } });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  };

  const layout = await get('/app/layout');
  const ids = (layout.navigation?.items ?? []).map(i => i.containerId).filter(Boolean);
  const containers = await Promise.all(ids.map(id => get(`/containers/${encodeURIComponent(id)}`).catch(() => ({}))));
  const list = videos(containers);
  // An empty catalogue means the API was wrong or down: better to fail than publish a bare site.
  if (!list.length) throw new Error(`No videos found at ${api}`);

  const template = readFileSync(join(out, 'detail/[moduleId]/[contentId].html'), 'utf8');
  // A page with no script would be an empty screen for everyone: never publish that.
  if (!/<script[^>]+src=/.test(template)) throw new Error('The exported pages load no script. Check app/+html.tsx renders bodyNodes.');
  const links = list.map(v => `<li><a href="/detail/${v.moduleId}/${v.contentId}">${escape(v.info.title)}</a></li>`).join('');

  for (const [path, [title, description]] of Object.entries(pages)) {
    const file = join(out, path === '/' ? 'index.html' : `${path.slice(1)}.html`);
    if (!existsSync(file)) continue;
    const body = `<h1>${escape(title)}</h1><p>${escape(description)}</p>${path === '/' ? `<ul>${links}</ul>` : ''}`;
    writeFileSync(file, page(readFileSync(file, 'utf8'), { title, description, url: site + path, image: `${site}/og-default.png`, body }));
  }

  for (const v of list) {
    const url = `${site}/detail/${v.moduleId}/${v.contentId}`;
    const description = v.info.description || `Watch ${v.info.title} on Immerzap.`;
    const image = v.info.posterUrl || v.info.thumbnailUrl;
    const dir = join(out, 'detail', v.moduleId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${v.contentId}.html`), page(template, {
      title: v.info.title, description, url, image,
      body: `<h1>${escape(v.info.title)}</h1><p>${escape(description)}</p>${image ? `<img src="${escape(image)}" alt="${escape(v.info.title)}">` : ''}<p><a href="/">Home</a></p>`,
      data: { '@context': 'https://schema.org', '@type': 'VideoObject', name: v.info.title, description, url, ...(image ? { thumbnailUrl: image } : {}) },
    }));
  }

  const urls = [...Object.keys(pages), ...list.map(v => `/detail/${v.moduleId}/${v.contentId}`)];
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${escape(site + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  const closed = ['/account', '/sign-in', '/wallet', '/billing', '/shop/cart', '/shop/checkout', '/shop/orders', '/shot'];
  // A test copy (NOINDEX=1) keeps search engines out entirely.
  writeFileSync(join(out, 'robots.txt'), process.env.NOINDEX ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\n${closed.map(p => `Disallow: ${p}`).join('\n')}\nSitemap: ${site}/sitemap.xml\n`);
  for (const file of readdirSync(out, { recursive: true })) {
    if (file.endsWith('.html')) writeFileSync(join(out, file), redraw(readFileSync(join(out, file), 'utf8')));
  }
  console.log(`SEO: ${list.length} video pages, ${urls.length} addresses in sitemap.xml for ${site}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e.message); process.exit(1); });
