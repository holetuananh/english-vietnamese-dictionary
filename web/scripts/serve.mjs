// Minimal static server for web/dist that mimics GitHub Pages:
// - the site lives under /english-vietnamese-dictionary/
// - HTTP Range requests return 206 on the raw bytes
// - other requests (including HEAD) are gzip-encoded when the client accepts it,
//   so Content-Length is the compressed size, exactly like GitHub Pages
//   (images are left uncompressed)
//   node scripts/serve.mjs [port]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const gzCache = new Map();
const gzipped = (file) => {
  if (!gzCache.has(file)) gzCache.set(file, zlib.gzipSync(fs.readFileSync(file), { level: 6 }));
  return gzCache.get(file);
};

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const BASE = '/english-vietnamese-dictionary/';
const port = Number(process.argv[2]) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain',
  '.sqlite3': 'application/octet-stream',
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/') return res.writeHead(302, { Location: BASE }).end();
  let file = null;
  if (url.pathname.startsWith(BASE)) {
    const rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
    file = path.join(dist, rel);
    if (!file.startsWith(dist)) file = null;
    else if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  }
  let status = 200;
  if (!file || !fs.existsSync(file)) {
    file = path.join(dist, '404.html');
    status = 404;
  }
  const size = fs.statSync(file).size;
  const headers = {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'max-age=600',
  };
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (m && status === 200) {
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  if (/\bgzip\b/.test(req.headers['accept-encoding'] || '') && !/\.png$/.test(file)) {
    const body = gzipped(file);
    res.writeHead(status, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': body.length });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  res.writeHead(status, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}${BASE}`));
