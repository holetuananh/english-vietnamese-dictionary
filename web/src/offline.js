// Optional offline mode. Nothing large is downloaded unless the user asks.
//
// The service worker (sw.js) answers HTTP Range requests for the database from
// Cache Storage once the user has downloaded it, so the same SQLite worker code
// runs online and offline.

export const DB_CACHE = 'evd-db';
const SHELL_CACHE_PREFIX = 'evd-shell-';

export const supported = 'serviceWorker' in navigator && 'caches' in window;

export async function register(swUrl) {
  if (!supported) return null;
  try {
    return await navigator.serviceWorker.register(swUrl);
  } catch (err) {
    console.warn('Service worker registration failed:', err);
    return null;
  }
}

const abs = (p) => new URL(p, document.baseURI).href;

export async function isDownloaded(dbPath) {
  if (!supported) return false;
  const cache = await caches.open(DB_CACHE);
  return Boolean(await cache.match(abs(dbPath)));
}

/**
 * Download the database (with progress) plus the application shell into
 * Cache Storage. `onProgress(loaded, total)` is called as bytes arrive.
 */
export async function download({ db, dbBytes, shell, version }, onProgress, signal) {
  const res = await fetch(abs(db), { cache: 'no-store', signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  // fetch() decompresses transparently and Content-Length may be the compressed
  // size, so measure progress against the known uncompressed size.
  const total = dbBytes;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }
  if (loaded !== dbBytes) throw new Error(`Incomplete download (${loaded} of ${dbBytes} bytes)`);

  const shellCache = await caches.open(SHELL_CACHE_PREFIX + version);
  await shellCache.addAll(shell.map(abs));

  const blob = new Blob(chunks, { type: 'application/octet-stream' });
  const cache = await caches.open(DB_CACHE);
  await cache.put(
    abs(db),
    new Response(blob, {
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(blob.size) },
    }),
  );
  // Ask the browser not to evict the data under storage pressure.
  await navigator.storage?.persist?.().catch(() => {});
}

export async function remove() {
  await caches.delete(DB_CACHE);
}
