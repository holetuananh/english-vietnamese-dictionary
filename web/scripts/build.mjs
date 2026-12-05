// Build the static site into web/dist.
//
//   pnpm run build:db  (python) derive the web database from ../dictionary_en_vi.db
//   pnpm run build     bundle JS/CSS, copy assets, render HTML, sitemap and service worker
//   EVD_DEV=1          used by scripts/dev.mjs: unminified bundle with inline source maps
//
// All URLs are relative, so the site also works under a sub-path or on a local server.
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');
const dist = path.join(root, 'dist');
const dataDir = path.join(root, '.cache', 'data');

const SITE = 'https://tudienenvi.vercel.app/';
const REPO = 'https://github.com/skypediacode/english-vietnamese-dictionary';
const DB_DOWNLOAD = `${REPO}/raw/main/dictionary_en_vi.db`;

const metaPath = path.join(dataDir, 'dict-meta.json');
if (!fs.existsSync(metaPath)) {
  console.error('Missing web database. Run `pnpm run build:db` first.');
  process.exit(1);
}
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const { stats } = meta;

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const fmt = (n) => n.toLocaleString('en-US');
const write = (rel, content) => {
  const file = path.join(dist, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

// Bundle and style first: if this fails, the previous dist/ is left in place (the dev server keeps serving it).
const dev = process.env.EVD_DEV === '1';
const js = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.js')],
  bundle: true,
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  format: 'esm',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
});
const appJs = js.outputFiles[0].contents;
const css = (await esbuild.transform(fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8'), {
  loader: 'css',
  minify: true,
})).code.trim();

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });

// 1. Database (hashed filename from build_web_db.py → long-lived cache key)
fs.mkdirSync(path.join(dist, 'data'), { recursive: true });
fs.copyFileSync(path.join(dataDir, meta.file), path.join(dist, 'data', meta.file));
const dbPath = `data/${meta.file}`;

// 2. sql.js-httpvfs worker + wasm, renamed with content hashes
const httpvfs = path.join(root, 'node_modules', 'sql.js-httpvfs', 'dist');
function copyHashed(src, base, ext, transform = (b) => b) {
  const buf = transform(fs.readFileSync(src));
  const name = `assets/${base}-${hash(buf)}${ext}`;
  write(name, buf);
  return name;
}
// Two small, asserted patches to the pinned sql.js-httpvfs 0.8.12 worker:
// 1. Static hosts (Vercel, GitHub Pages) gzip the database for plain requests, so the HEAD request the
//    worker uses to learn the file size reports the *compressed* length. Let the
//    "full" server mode accept a known `databaseLengthBytes`, as "chunked" mode
//    already does. Range requests are unaffected: browsers send them with
//    `Accept-Encoding: identity`, as the Fetch standard requires.
// 2. The worker logs every HTTP request with console.log; silence that (worker
//    scope only; warnings and errors are kept).
const LENGTH_FROM = 'fileLength:"chunked"===e.serverMode?e.databaseLengthBytes:void 0';
const workerPath = copyHashed(path.join(httpvfs, 'sqlite.worker.js'), 'sqlite.worker', '.js', (b) => {
  const src = b.toString('utf8');
  if (!src.includes(LENGTH_FROM)) throw new Error('sql.js-httpvfs worker changed: fileLength patch does not apply');
  return Buffer.from(`console.log=function(){};\n${src.replace(LENGTH_FROM, 'fileLength:e.databaseLengthBytes')}`);
});
const wasmPath = copyHashed(path.join(httpvfs, 'sql-wasm.wasm'), 'sql-wasm', '.wasm');

// 3. Application bundle (computed above)
const appPath = `assets/app-${hash(appJs)}.js`;
write(appPath, appJs);

// 4. Static files
for (const f of fs.readdirSync(path.join(root, 'public'))) {
  fs.copyFileSync(path.join(root, 'public', f), path.join(dist, f));
}

// 5. Version / dates
let dataDate = new Date().toISOString().slice(0, 10);
try {
  dataDate = execSync('git log -1 --format=%cs -- dictionary_en_vi.db', { cwd: repoRoot }).toString().trim() || dataDate;
} catch { /* not a git checkout */ }
const buildDate = new Date().toISOString().slice(0, 10);
const version = hash(appJs + css + meta.file + workerPath + wasmPath);

// 6. Structured data (only verifiable facts)
const description = 'Free English–Vietnamese online dictionary with Vietnamese definitions, IPA pronunciation, parts of speech and example sentences, backed by an open-source SQLite database.';
const creator = { '@type': 'Organization', name: 'Skypedia', url: 'https://github.com/skypediacode' };
const license = 'https://creativecommons.org/licenses/by-sa/4.0/';
const jsonld = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE}#website`,
      url: SITE,
      name: 'English–Vietnamese Dictionary',
      alternateName: ['Từ điển Anh–Việt', 'EV Dictionary'],
      description,
      inLanguage: ['en', 'vi'],
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${SITE}?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE}#app`,
      name: 'English–Vietnamese Dictionary',
      url: SITE,
      description,
      applicationCategory: 'ReferenceApplication',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires JavaScript and WebAssembly',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      inLanguage: ['en', 'vi'],
      creator,
    },
    {
      '@type': 'Dataset',
      '@id': `${SITE}#dataset`,
      name: 'English–Vietnamese Dictionary SQLite Database',
      alternateName: 'Cơ sở dữ liệu từ điển Anh–Việt',
      description: `Open-source English–Vietnamese dictionary database in SQLite 3 format with ${fmt(stats.words)} English headwords (including phrasal verbs and idioms), ${fmt(stats.senses)} word senses with Vietnamese definitions and English example sentences, and ${fmt(stats.pronunciations)} IPA pronunciations.`,
      url: REPO,
      sameAs: SITE,
      license,
      isAccessibleForFree: true,
      creator,
      isBasedOn: 'https://github.com/minhqnd/dictionary',
      inLanguage: ['en', 'vi'],
      keywords: ['English Vietnamese dictionary', 'Từ điển Anh Việt', 'SQLite', 'IPA', 'dictionary database', 'vocabulary'],
      dateModified: dataDate,
      distribution: {
        '@type': 'DataDownload',
        contentUrl: DB_DOWNLOAD,
        encodingFormat: 'application/vnd.sqlite3',
        contentSize: `${(stats.sourceBytes / 1048576).toFixed(1)} MB`,
      },
    },
    {
      '@type': 'SoftwareSourceCode',
      '@id': `${REPO}#code`,
      name: 'english-vietnamese-dictionary',
      codeRepository: REPO,
      programmingLanguage: ['SQL', 'JavaScript', 'Python'],
      license,
      creator,
      targetProduct: { '@id': `${SITE}#app` },
    },
  ],
};

// 7. HTML
const config = {
  db: dbPath,
  dbBytes: meta.bytes,
  dbGzipBytes: meta.gzipBytes,
  worker: workerPath,
  wasm: wasmPath,
  sw: 'sw.js',
  version,
  shell: ['./', appPath, workerPath, wasmPath, 'favicon.svg', 'icon-192.png', 'manifest.webmanifest'],
};
const vars = {
  SITE,
  REPO,
  DB_DOWNLOAD,
  CSS: css,
  APP_JS: appPath,
  JSONLD: JSON.stringify(jsonld).replace(/</g, '\\u003c'),
  CONFIG: JSON.stringify(config),
  WORDS: fmt(stats.words),
  WORDS_SHORT: `${Math.floor(stats.words / 1000)},000+`,
  SENSES: fmt(stats.senses),
  EXAMPLES: fmt(stats.examples),
  PRONS: fmt(stats.pronunciations),
  MULTIWORD: fmt(stats.multiWord),
  SOURCE_MB: `${(stats.sourceBytes / 1048576).toFixed(1)} MB`,
  DATA_DATE: dataDate,
};
const render = (tpl) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`Unknown template variable ${k}`);
  return vars[k];
});
write('index.html', render(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
write('404.html', render(fs.readFileSync(path.join(root, '404.html'), 'utf8')));

// 8. Service worker (must live at the site root to control the whole scope)
write('sw.js', fs.readFileSync(path.join(root, 'src', 'sw.js'), 'utf8')
  .replace('__VERSION__', version)
  .replace('__DB__', dbPath));

// 9. Sitemap
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc><lastmod>${buildDate}</lastmod></url>
</urlset>
`);

// 10. Report
const size = (rel) => fs.statSync(path.join(dist, rel)).size;
console.log(`version ${version}`);
for (const rel of ['index.html', appPath, workerPath, wasmPath, dbPath]) {
  console.log(`${rel.padEnd(42)} ${(size(rel) / 1024).toFixed(1).padStart(9)} KiB`);
}
