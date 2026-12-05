// Dev server for web/: rebuilds dist/ when sources change and reloads open pages.
//   pnpm run dev [port]
// Each rebuild is scripts/build.mjs with EVD_DEV=1 (unminified bundle, inline source maps).
// Needs the web database first: pnpm run build:db
// Range requests and uncompressed responses are kept, so the database worker works as in production.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const port = Number(process.argv[2]) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain',
  '.sqlite3': 'application/octet-stream',
};
const RELOAD = '<script>new EventSource("/__dev/events").onmessage=function(){location.reload()};</script>';

// Rebuilds run one at a time; a change during a build queues exactly one more build.
const clients = new Set();
let child = null;
let again = false;
let timer = null;

const notify = () => {
  for (const res of clients) res.write('data: reload\n\n');
};

function build() {
  if (child) {
    again = true;
    return;
  }
  const started = Date.now();
  let log = '';
  console.log('[dev] building…');
  child = spawn(process.execPath, [path.join(root, 'scripts', 'build.mjs')], {
    cwd: root,
    env: { ...process.env, EVD_DEV: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  child.on('exit', (code) => {
    child = null;
    if (code === 0) {
      console.log(`[dev] built in ${Date.now() - started} ms`);
      notify();
    } else {
      console.error(`[dev] build failed:\n${log}`);
    }
    if (again) {
      again = false;
      build();
    }
  });
}

// Editing a file often fires several events; wait for them to settle before building.
function onChange(target, file) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`[dev] changed: ${file ? path.join(path.basename(target), file) : target}`);
    build();
  }, 150);
}

function watch(target, recursive, keep = () => true) {
  fs.watch(target, { recursive }, (_, file) => {
    if (file && !keep(String(file))) return;
    onChange(target, file && String(file));
  });
}

watch(path.join(root, 'src'), true);
watch(path.join(root, 'public'), true);
watch(root, false, (f) => f === 'index.html' || f === '404.html');
watch(path.join(root, 'scripts'), false, (f) => f === 'build.mjs');

function serve(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__dev/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  let file = path.join(dist, decodeURIComponent(url.pathname.slice(1)) || 'index.html');
  if (!file.startsWith(dist)) file = null;
  else if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  let status = 200;
  if (!file || !fs.existsSync(file)) {
    file = path.join(dist, '404.html');
    status = 404;
  }
  if (!fs.existsSync(file)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Building… reload in a moment.');
  }

  const ext = path.extname(file);
  const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (ext === '.html') {
    const body = Buffer.from(fs.readFileSync(file, 'utf8').replace('</body>', `${RELOAD}</body>`));
    res.writeHead(status, { ...headers, 'Content-Length': body.length });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }

  const size = fs.statSync(file).size;
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (m && status === 200) {
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    return stream.pipe(res);
  }
  res.writeHead(status, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  try {
    serve(req, res);
  } catch (err) {
    // A rebuild can remove a file between the existence check and the read.
    console.error('[dev] request failed:', err.message);
    if (!res.headersSent) res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Building… reload in a moment.');
  }
});
server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `[dev] port ${port} is busy. Try: pnpm run dev <port>` : err);
  process.exit(1);
});
server.listen(port, () => {
  console.log(`[dev] http://localhost:${port}/ — saving a file in src/ or public/ rebuilds and reloads the page`);
});

build();
