// A shared link (/l/{code}): the server's own preview page, passed through so the address stays on the website.
const { app } = require('@azure/functions');
const API = process.env.API_URL || 'https://api.immerzap.com';

app.http('link', {
  methods: ['GET'], authLevel: 'anonymous', route: 'link',
  handler: async req => {
    const original = new URL(req.headers.get('x-ms-original-url') || req.url);
    const code = original.pathname.split('/')[2] || '';
    if (!/^[A-Za-z0-9_-]+$/.test(code)) return { status: 404, body: 'Not found' };
    const r = await fetch(`${API}/l/${encodeURIComponent(code)}`, { redirect: 'manual', headers: { 'user-agent': req.headers.get('user-agent') || '' }, signal: AbortSignal.timeout(4000) }).catch(() => null);
    if (!r) return { status: 502, body: 'Try again shortly.' };
    if (r.status >= 300 && r.status < 400) return { status: 302, headers: { location: r.headers.get('location') || '/' } };
    return { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' }, body: await r.text() };
  },
});
