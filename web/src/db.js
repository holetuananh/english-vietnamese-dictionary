// Thin wrapper around sql.js-httpvfs. SQLite runs inside a dedicated Web Worker
// and reads 4 KiB pages of the database on demand with HTTP Range requests.
import { createDbWorker } from 'sql.js-httpvfs';

const PAGE_SIZE = 4096; // must equal PRAGMA page_size of the web database

let workerPromise = null;

/** Case-fold and normalise user input. Mirrors fold() in scripts/build_web_db.py. */
export function fold(text) {
  return text
    .normalize('NFC')
    .replace(/[‘’]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Smallest string that sorts after every string starting with `prefix`. */
function prefixEnd(prefix) {
  const cps = [...prefix];
  const last = cps.pop().codePointAt(0);
  return cps.join('') + String.fromCodePoint(Math.min(last + 1, 0x10ffff));
}

export function open(config) {
  if (!workerPromise) {
    const abs = (p) => new URL(p, document.baseURI).href;
    workerPromise = createDbWorker(
      [{
        from: 'inline',
        config: {
          serverMode: 'full',
          url: abs(config.db),
          requestChunkSize: PAGE_SIZE,
          // Known size: the server's HEAD response may report a gzip-compressed length.
          databaseLengthBytes: config.dbBytes,
        },
      }],
      abs(config.worker),
      abs(config.wasm),
    ).catch((err) => {
      workerPromise = null; // allow a retry
      throw err;
    });
  }
  return workerPromise;
}

async function query(sql, params) {
  const { db } = await workerPromise;
  return db.query(sql, params);
}

/** All entries whose case-folded headword equals the folded query. */
export async function lookup(text) {
  const key = fold(text);
  if (!key) return [];
  const rows = await query(
    `SELECT e.word AS word, e.data AS data
       FROM lookup l JOIN entry e ON e.id = l.id
      WHERE l.key = ?
      ORDER BY l.word = ? DESC, l.word DESC`,
    [key, text.trim()],
  );
  return rows.map((r) => ({ word: r.word, ...JSON.parse(r.data) }));
}

/** Headwords starting with `text` (index range scan, alphabetical). */
export async function suggest(text, limit = 8) {
  const key = fold(text);
  if (!key) return [];
  const rows = await query(
    `SELECT max(word) AS word FROM lookup
      WHERE key >= ? AND key < ?
      GROUP BY key ORDER BY key LIMIT ?`,
    [key, prefixEnd(key), limit],
  );
  return rows.map((r) => r.word);
}

/** Multi-word or hyphenated headwords that begin with the given headword. */
export async function related(word, limit = 40) {
  const key = fold(word);
  const rows = await query(
    `SELECT max(word) AS word FROM lookup
      WHERE (key > ? AND key < ?) OR (key > ? AND key < ?)
      GROUP BY key ORDER BY key LIMIT ?`,
    [key + ' ', key + '!', key + '-', key + '.', limit],
  );
  return rows.map((r) => r.word);
}

/** Which of the given candidate keys exist as headwords. */
export async function existing(candidates) {
  const keys = [...new Set(candidates.map(fold).filter(Boolean))];
  if (!keys.length) return [];
  const rows = await query(
    `SELECT key, max(word) AS word FROM lookup
      WHERE key IN (${keys.map(() => '?').join(',')})
      GROUP BY key`,
    keys,
  );
  const found = new Map(rows.map((r) => [r.key, r.word]));
  return keys.filter((k) => found.has(k)).map((k) => found.get(k));
}

export async function stats() {
  const { worker } = await workerPromise;
  return worker.getStats();
}
