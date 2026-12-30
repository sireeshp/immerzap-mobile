/*
 * Keeps the website usable offline: its own files and the pictures already seen, in the
 * browser's private cache for this site (nothing appears in the person's files).
 * Videos are never kept. What the API says is kept by the app itself, in IndexedDB.
 */
const SHELL = 'immerzap-shell-v1';
const PICTURES = 'immerzap-pictures-v1';
const MOST_PICTURES = 150;

const isPicture = (url, request) => request?.destination === 'image' || /\.(png|jpe?g|webp|gif|svg)$/i.test(url.pathname);
const isOwnFile = url => url.origin === self.location.origin && (/^\/(_expo\/static|assets)\//.test(url.pathname) || /\.(png|ico|webmanifest)$/.test(url.pathname));

async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MOST_PICTURES)).map(k => cache.delete(k)));
}

async function keptFirst(name, request) {
  const cache = await caches.open(name);
  const kept = await cache.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  // A picture from another site arrives "opaque": it can be shown and kept, not read.
  if (fresh.ok || fresh.type === 'opaque') {
    await cache.put(request, fresh.clone());
    if (name === PICTURES) await trim(cache);
  }
  return fresh;
}

async function page(request) {
  const cache = await caches.open(SHELL);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) await cache.put(request, fresh.clone());
    return fresh;
  } catch {
    // Any saved page will do: the app draws whatever the address asks for.
    return (await cache.match(request)) || (await cache.match('/')) || Response.error();
  }
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n !== SHELL && n !== PICTURES).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (isOwnFile(url)) event.respondWith(keptFirst(SHELL, request));
  else if (isPicture(url, request)) event.respondWith(keptFirst(PICTURES, request));
});

// What the first visit loaded before this worker was in charge.
self.addEventListener('message', event => {
  for (const address of event.data?.keep ?? []) {
    const url = new URL(address);
    const name = isOwnFile(url) ? SHELL : isPicture(url) ? PICTURES : null;
    if (name) keptFirst(name, new Request(address, { mode: url.origin === self.location.origin ? 'cors' : 'no-cors' })).catch(() => {});
  }
});

// Browser alerts. The server sends {title, body, data, kind, icon, tag, image?, opens}; `opens` says where a tap goes.
self.addEventListener('push', event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch { m = { title: 'Immerzap', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(m.title || 'Immerzap', {
    body: m.body || '',
    icon: m.icon || '/icon-192.png',
    badge: '/icon-192.png',
    image: m.image || undefined,
    // The same tag replaces the alert already on screen (a new score for the same match).
    tag: m.tag || undefined,
    renotify: !!m.tag,
    data: { opens: m.opens || null },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const opens = event.notification.data && event.notification.data.opens;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = tabs.find(c => new URL(c.url).origin === self.location.origin);
    if (mine) {
      await mine.focus();
      if (opens) mine.postMessage({ type: 'open', opens });
      return;
    }
    await self.clients.openWindow(opens ? '/?open=' + encodeURIComponent(JSON.stringify(opens)) : '/account/alerts');
  })());
});
