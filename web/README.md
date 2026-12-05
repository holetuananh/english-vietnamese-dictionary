# Website: English–Vietnamese online dictionary

Source of **https://tudienenvi.vercel.app/**, a static, client-side dictionary hosted on Vercel. There is no backend, API key or account, and no framework: just HTML, CSS and vanilla JavaScript modules.

```text
web/
├── index.html            page template (static, indexable content + JSON-LD)
├── 404.html              not-found page (served for unknown URLs)
├── src/
│   ├── main.js           UI: search, autocomplete, entry rendering, history, theme, offline UI
│   ├── db.js             SQL queries (runs through the SQLite worker)
│   ├── speech.js         pronunciation with the Web Speech API
│   ├── offline.js        optional offline download (Cache Storage)
│   ├── sw.js             service worker (offline pages + Range responses from cache)
│   └── styles.css        light/dark theme, responsive layout
├── public/               favicon, icons, social image, manifest, robots.txt
└── scripts/
    ├── build_web_db.py   derive the web database from ../dictionary_en_vi.db
    ├── build.mjs         bundle (esbuild), hash assets, render HTML/sitemap/SW
    ├── serve.mjs         local server that mimics a static host (Range, gzip)
    ├── test.mjs          end-to-end checks in headless Chrome
    └── make_images.py    regenerate icons and og-image.png (Pillow)
```

## Build and run locally

Requires Node.js 20+, pnpm 10 and Python 3.9+. The repo pins pnpm through the `packageManager` field, so Corepack (`corepack enable`) picks the right version automatically.

```bash
cd web
pnpm install --frozen-lockfile
pnpm run build:db  # → .cache/data/dict-<hash>.sqlite3 (~2 s)
pnpm run build     # → dist/
pnpm run dev       # http://localhost:8080/ with rebuild on save and live reload (unminified, source maps)
pnpm run serve     # http://localhost:8080/
pnpm test          # headless Chrome; set CHROME_PATH if Chrome is not in the default location
node scripts/test.mjs https://tudienenvi.vercel.app/   # test the live site
```

Hosting is on Vercel. The root [`vercel.json`](../vercel.json) runs `build:db` and `build` and publishes `web/dist`, so nothing generated is committed. The Vercel project is `tudienenvi`, served at https://tudienenvi.vercel.app/.

## Architecture

### Data: a derived, read-only web database

`dictionary_en_vi.db` stays the authoritative, unmodified dataset. At build time `build_web_db.py` opens it read-only and writes a compact copy optimised for remote access:

| Table | Purpose |
| --- | --- |
| `entry(id, word, data)` | One row per headword. `data` is JSON with the pronunciations (`i`) and senses (`s`: POS, definition, example) **in source order** (`pronunciations.id`, `word_definitions.id`). |
| `lookup(key, word, id)` `WITHOUT ROWID` | `key` is the case-folded, NFC-normalised headword. Used for exact lookup, prefix autocomplete and related expressions. |

Why the extra step:

- The source file uses **WAL journal mode**, which the WASM VFS cannot open. The web copy uses `journal_mode=DELETE`.
- Headwords are **mixed-case** (`May`/`may`, `Monday`). The source index is case-sensitive, so a case-insensitive `LIKE` scans the whole table. `lookup.key` gives index range scans instead.
- A lookup in the normalised schema touches four tables (and their indexes) on scattered pages. In the web copy it touches two B-trees, so fewer HTTP requests are needed.
- The derived file is smaller: 27.7 MiB, versus 42.9 MiB for the source.

Every query is a primary-key search (checked with `EXPLAIN QUERY PLAN`):

| Query | Plan |
| --- | --- |
| exact lookup | `SEARCH l USING PRIMARY KEY (key=?)` → `SEARCH e USING INTEGER PRIMARY KEY` |
| autocomplete `key >= ? AND key < ?` | `SEARCH lookup USING PRIMARY KEY (key>? AND key<?)` |
| related expressions (`give ` … `give!`) | `SEARCH lookup USING PRIMARY KEY (key>? AND key<?)` |

All queries are parameterised.

### SQLite in the browser: HTTP Range requests

[sql.js-httpvfs](https://github.com/phiresky/sql.js-httpvfs) 0.8.12 runs SQLite (WASM) in a **dedicated Web Worker**. The worker fetches 4 KiB database pages with synchronous Range requests, so the main thread never blocks. The engine (82 KiB worker + 1.2 MiB WASM, 0.5 MiB gzipped) loads lazily, when the search box gets focus or a `?q=` URL is opened.

**Alternatives evaluated**

| | HTTP Range (chosen) | Full download (sql.js) |
| --- | --- | --- |
| Data before the first result | **~32 KiB** | 8.7 MiB gzip (27.7 MiB in memory) |
| Warm lookup latency | 100–210 ms (network round trips) | ~5 ms |
| Memory | small page cache | whole DB in the WASM heap |
| Offline | optional download (below) | after the first visit |

For a dictionary, most visits are a handful of lookups, so the Range approach wins clearly. The optional offline download covers heavy and offline users. Note that sql.js-httpvfs has not been updated since 2022. It works in all modern browsers, but if it ever needs replacing, the query layer (`src/db.js`) is the only module that talks to it.

**Static host behaviour (verified on the live Vercel site):**

- `Accept-Ranges: bytes`; Range requests return `206 Partial Content` with a correct `Content-Range` on the **raw** bytes. Browsers send Range requests with `Accept-Encoding: identity`.
- Requests without a Range header, including HEAD, are **gzip-encoded**. `Content-Length` is then the compressed size (9.1 MB instead of 29 MB). sql.js-httpvfs learns the file size from a HEAD request, so the deployed site first failed with "database could not be loaded". The fix: the known size is passed in the config (`databaseLengthBytes`), with a small, asserted build-time patch so "full" server mode accepts it (see `scripts/build.mjs`). `serve.mjs` reproduces this gzip behaviour so local tests catch regressions.
- `.wasm` is served as `application/wasm` (gzip), enabling streaming compilation.
- Every file has `Cache-Control: max-age=600`. Assets and the database have **content-hashed filenames**, so a new database or code version always gets a new URL and stale caches are never used.

### Offline mode (optional)

Nothing large is downloaded unless the user presses **Download for offline use**. The page then fetches the database once (about 8.7 MiB over the network, since fetch transparently decompresses the gzip) and stores it in Cache Storage. It also asks the browser for persistent storage.

The service worker answers the worker's HEAD and Range requests by slicing the cached file, so the same SQLite code path works online and offline. Pages are network-first with a cached fallback, so `?q=` links open offline, and hashed assets are cache-first. When a new database version is deployed, the service worker deletes the outdated offline copy; the panel then offers the download again. **Remove offline data** deletes the copy.

### Search behaviour

- Input is NFC-normalised, curly apostrophes are mapped to `'`, whitespace is collapsed and the text is lower-cased, so `MONDAY` finds both `Monday` and `monday`.
- Autocomplete is debounced (120 ms) with a sequence guard, so a slow response never replaces a newer one.
- Keyboard: ↑/↓ move through suggestions, Enter searches, Escape closes. It is an ARIA combobox/listbox.
- No exact match: suggests **existing** base forms (simple suffix rules such as *-ies → -y*, *-ing*, *-er/-est*), then headwords that share the longest prefix. Nothing is invented; every suggestion is a real headword.
- Senses are grouped by part of speech in order of first appearance; within a group the source order is kept. Identical duplicate IPA rows are shown once. No definitions, IPA or translations are generated; the database has no example translations, so none are shown.

## Measurements (live site, December 2026)

Headless Chrome on a home connection in Vietnam (CDN edge: Hong Kong):

| Metric | Result |
| --- | --- |
| Initial HTML+JS (gzip) | ~17 KiB (`index.html` 8 KiB with inlined CSS, app JS 9 KiB) |
| Cold `?q=beautiful`: entry visible after DOMContentLoaded | 0.4–1.1 s (includes the 0.5 MiB engine download) |
| DB data for the first lookup | 7 Range requests, 32 KiB |
| Autocomplete + lookup | 4 requests, 16 KiB |
| Warm lookup of a new word | 100–210 ms |
| Repeated lookup (pages cached in the worker) | ~30 ms, 0 requests |
| Repeat visit with HTTP cache | entry visible in ~0.3 s |
| Offline download | 29,052,928 bytes stored; offline lookup ~40 ms |
| Lighthouse (mobile and desktop) | Performance 100 · Accessibility 100 · Best Practices 100 · SEO 100 |
| Lighthouse mobile | FCP 0.8 s, LCP 0.8 s, TBT 0 ms, CLS 0 |

## SEO notes

- The homepage contains meaningful static HTML in English and Vietnamese (features, database, use cases), so it is indexable without running JavaScript.
- Metadata: title, description, canonical URL, Open Graph, Twitter card, `robots.txt`, `sitemap.xml`, web app manifest and icons.
- JSON-LD: `WebSite` (with `SearchAction` for `?q=`), `WebApplication`, `Dataset` (licence, creator, `isBasedOn`, `DataDownload`) and `SoftwareSourceCode`. Counts are computed from the database at build time; there are no ratings or reviews.
- `?q=` URLs are for **sharing**, not indexing. They render with JavaScript and keep the homepage as canonical, so search engines are not offered thousands of thin, near-duplicate pages.

### Individual word pages: recommended strategy (not implemented yet)

Static, crawlable entry pages (`/word/beautiful/`) are the main remaining SEO opportunity. They were deferred deliberately:

- **No popularity data.** The database has no frequency information to choose "high-value" words. Picking words arbitrarily, or adding a frequency list with different licensing, would be guesswork.
- **Scale.** All 106,555 entries at ~3–5 KiB each is ~400 MiB and over 100,000 files. That is a very large static deployment, slow to build and deploy, and it is a lot of near-duplicate content for a new site.

Recommended path:

1. Add a CC-compatible word-frequency list (or use Search Console query data once the site has traffic) and generate pages for the **top 5,000–10,000** headwords in `build.mjs`. Each page would have a unique title (`beautiful – nghĩa tiếng Việt, phát âm IPA, ví dụ`), static entry HTML, `DefinedTerm` JSON-LD and a self-referencing canonical.
2. Make `?q=` hydrate those pages (or redirect to them) so there is a single canonical URL per word.
3. Split the sitemap (`sitemap-index.xml` + 5,000-URL files), and grow the set only if the pages are being indexed and visited.
