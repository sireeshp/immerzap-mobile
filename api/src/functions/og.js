// /api/og?match=ID: the share picture for a match, as a PNG a chat app can fetch.
const { app } = require('@azure/functions');
const { matchImage } = require('../share');
const API = process.env.API_URL || 'https://api.immerzap.com';

app.http('og', {
  methods: ['GET'], authLevel: 'anonymous', route: 'og',
  handler: async req => {
    const id = new URL(req.url).searchParams.get('match') || '';
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return { status: 404, body: 'Not found' };
    const res = await fetch(`${API}/sports/matches/scores?ids=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(8000) }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const m = res?.items?.[0];
    if (!m?.teams?.length) return { status: 404, body: 'Not found' };
    const png = await matchImage(m);
    // A live score changes, so the picture is kept only briefly; a finished match keeps it for an hour.
    const live = m.isLive || m.status === 'live';
    return { status: 200, headers: { 'content-type': 'image/png', 'cache-control': `public, max-age=${live ? 30 : 3600}` }, body: png };
  },
});
