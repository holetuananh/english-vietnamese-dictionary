/* Service worker for the English–Vietnamese Dictionary.
 *
 * - Static assets have content-hashed names and are cached on first use.
 * - Pages are network-first with a cached fallback, so ?q= links work offline.
 * - The dictionary database is only served from Cache Storage after the user
 *   explicitly downloaded it; Range and HEAD requests are answered by slicing
 *   the cached file. Otherwise database requests go straight to the network.
 */
const VERSION = '__VERSION__';
const SHELL_CACHE = 'evd-shell-' + VERSION;
const DB_CACHE = 'evd-db';
const SCOPE = self.registration.scope;
const DB_URL = new URL('__DB__', SCOPE).href;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('evd-shell-') && name !== SHELL_CACHE) await caches.delete(name);
    }
    // Drop offline copies of older database versions.
    const db = await caches.open(DB_CACHE);
    for (const req of await db.keys()) {
      if (req.url !== DB_URL) await db.delete(req);
    }
    await self.clients.claim();
  })());
});

let dbBlob = null;

async function cachedDb() {
  if (dbBlob) return dbBlob;
  const res = await (await caches.open(DB_CACHE)).match(DB_URL);
  if (!res) return null;
  dbBlob = await res.blob();
  return dbBlob;
}

async function serveDb(request) {
  const blob = await cachedDb();
  if (!blob) return fetch(request);
  const size = blob.size;
  const base = { 'Accept-Ranges': 'bytes', 'Content-Type': 'application/octet-stream' };
  if (request.method === 'HEAD') {
    return new Response(null, { headers: { ...base, 'Content-Length': String(size) } });
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (!m) return new Response(blob, { headers: { ...base, 'Content-Length': String(size) } });
  let start = m[1] === '' ? size - Number(m[2]) : Number(m[1]);
  let end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start < 0) start = 0;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      ...base,
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`,
    },
  });
}

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    // Every ?q= URL is served by the same index.html, so cache it under the scope URL.
    if (res.ok && new URL(request.url).pathname === new URL(SCOPE).pathname) {
      cache.put(SCOPE, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(SCOPE);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !request.url.startsWith(SCOPE)) return;

  if (url.href === DB_URL) {
    event.respondWith(serveDb(request));
    return;
  }
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
  } else if (url.pathname.includes('/assets/') || /\.(svg|png|webmanifest)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

self.addEventListener('message', (event) => {
  if (event.data === 'db-changed') dbBlob = null;
});
