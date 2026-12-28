// The share picture (1200x630 PNG): the two teams, the score and where the match stands. Chat apps need a real
// image file (not SVG) at a public address, so it is drawn here from the same scores call the page title uses.
const path = require('node:path');

const FONTS = ['Inter_800ExtraBold.ttf', 'Inter_500Medium.ttf'].map(f => path.join(__dirname, '..', 'assets', 'fonts', f));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

/** A picture as a data address so the renderer needs no network. PNG and JPEG only (what the renderer reads). */
async function inline(url) {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!r.ok) return null;
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!/^image\/(png|jpe?g)$/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  } catch { return null; }
}

/** The words for where a match stands. */
function status(m) {
  if (m.isLive || m.status === 'live') return { text: m.clock ? `LIVE · ${m.clock}` : 'LIVE', color: '#EF4D5E' };
  if (/complet|finish/.test(m.status || '')) return { text: 'FULL TIME', color: '#7C8AA5' };
  const at = m.startsAt || (m.startsInSeconds > 0 ? new Date(Date.now() + m.startsInSeconds * 1000).toISOString() : null);
  return { text: at ? `STARTS ${new Date(at).toUTCString().slice(5, 22)} UTC` : 'COMING UP', color: '#5B8BFF' };
}

async function matchImage(m) {
  const [a, b] = m.teams ?? [];
  const [ia, ib] = await Promise.all([inline(a?.logoUrl || a?.flagUrl), inline(b?.logoUrl || b?.flagUrl)]);
  const st = status(m);
  // Each side's own score ("247 & 83/2") reads better than one number when both are sent.
  const perTeam = !!(a?.score && b?.score);
  const showScore = m.isLive || /complet|finish/.test(m.status || '');
  const centre = showScore && !!m.score && !perTeam;
  const side = (t, img, cx) => `
    ${img ? `<image href="${img}" x="${cx - 90}" y="150" width="180" height="180" preserveAspectRatio="xMidYMid meet"/>` : `<circle cx="${cx}" cy="240" r="85" fill="${esc(t?.color || '#5B8BFF')}"/><text x="${cx}" y="262" font-size="64" font-weight="800" text-anchor="middle" fill="#fff">${esc((t?.shortName || t?.name || '').slice(0, 3).toUpperCase())}</text>`}
    <text x="${cx}" y="390" font-size="44" font-weight="800" text-anchor="middle" fill="#fff">${esc(clip(t?.name ?? '', 18))}</text>
    ${showScore && t?.score ? `<text x="${cx}" y="455" font-size="${perTeam ? 56 : 40}" font-weight="${perTeam ? 800 : 500}" text-anchor="middle" fill="${perTeam ? '#fff' : '#C9D3E8'}">${esc(clip(t.score, 16))}</text>` : ''}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Inter">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B1020"/><stop offset="1" stop-color="#141B34"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <rect x="48" y="44" width="${40 + st.text.length * 17}" height="48" rx="24" fill="${st.color}"/>
    <text x="${48 + (40 + st.text.length * 17) / 2}" y="77" font-size="26" font-weight="800" text-anchor="middle" fill="#fff">${esc(st.text)}</text>
    <text x="1152" y="78" font-size="32" font-weight="800" text-anchor="end" fill="#8EA2D8">IMMERZAP</text>
    ${side(a, ia, 270)}
    <text x="600" y="262" font-size="${centre ? 76 : 56}" font-weight="800" text-anchor="middle" fill="${centre ? '#fff' : '#5B6B93'}">${esc(centre ? m.score.replace('-', ' – ') : 'v')}</text>
    ${side(b, ib, 930)}
    <text x="600" y="560" font-size="30" font-weight="500" text-anchor="middle" fill="#9FB0D6">${esc(clip(m.summary || m.competition || 'Free picks with points, live scores and fan chat', 70))}</text>
  </svg>`;
  const { Resvg } = require('@resvg/resvg-js'); // loaded here so a missing native build cannot stop the other functions
  return new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
}

module.exports = { matchImage, status };
