import * as db from './db.js';
import * as speech from './speech.js';
import * as offline from './offline.js';

const config = JSON.parse(document.getElementById('app-config').textContent);
const $ = (id) => document.getElementById(id);

const form = $('search');
const input = $('q');
const clearBtn = $('clear');
const list = $('suggestions');
const statusEl = $('status');
const result = $('result');
const intro = $('intro');
const baseTitle = document.title;
const coarsePointer = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Small DOM helper: h('p', { class: 'x' }, 'text', child)
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const icon = (path) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = path;
  return svg;
};
const SPEAKER = '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';

// ---------------------------------------------------------------------------
// Parts of speech. The database uses single-letter codes inherited from the
// upstream data plus a few spelled-out labels added by later enrichments.
const POS = {
  N: ['noun', 'danh từ'], noun: ['noun', 'danh từ'], n: ['noun', 'danh từ'],
  V: ['verb', 'động từ'], verb: ['verb', 'động từ'],
  A: ['adjective', 'tính từ'], adj: ['adjective', 'tính từ'],
  D: ['adverb', 'phó từ'], adv: ['adverb', 'phó từ'],
  E: ['preposition', 'giới từ'],
  C: ['conjunction', 'liên từ'],
  P: ['pronoun', 'đại từ'], pron: ['pronoun', 'đại từ'],
  O: ['interjection', 'thán từ'],
  M: ['numeral', 'số từ'],
  Z: ['affix', 'phụ tố'], prefix: ['prefix', 'tiền tố'],
  S: ['phrase', 'cụm từ'], phrase: ['phrase', 'cụm từ'],
  idiom: ['idiom', 'thành ngữ'],
  name: ['proper noun', 'danh từ riêng'],
  abbrev: ['abbreviation', 'từ viết tắt'],
  X: ['other', 'khác'],
};
const posLabel = (code) => POS[code] || (code ? [code, ''] : ['other', 'khác']);

const REGION = { uk: 'UK', UK: 'UK', BrE: 'UK', 'Received-Pronunciation': 'UK', US: 'US', NAmE: 'US', 'General-American': 'US' };

// ---------------------------------------------------------------------------
// Interface strings written by the script. The language is the one chosen on
// the page (data-lang on <html>), so the same keys serve both languages.
const STR = {
  vi: {
    placeholder: 'Tra cứu từ hoặc cụm từ tiếng Anh…',
    searching: 'Đang tra cứu…',
    loading: 'Đang tải từ điển…',
    related: (w) => `Cụm từ bắt đầu bằng “${w}”`,
    notFound: (q) => `Không có mục từ “${q}”`,
    notFoundDesc: 'Không tìm thấy từ này trong từ điển.',
    didYouMean: 'Có phải bạn muốn tìm:',
    checkSpelling: 'Hãy kiểm tra lại chính tả hoặc thử một từ ngắn hơn.',
    offlineTitle: 'Bạn đang ngoại tuyến',
    loadFailTitle: 'Không thể tải từ điển',
    offlineHint: 'Hãy kết nối internet, hoặc tải từ điển để dùng ngoại tuyến khi đang có mạng.',
    loadFailHint: 'Vui lòng kiểm tra kết nối và thử lại.',
    tryAgain: 'Thử lại',
    listen: 'Nghe',
    listenWord: (w) => `Nghe “${w}”`,
    listenAccent: (w, accent) => `Nghe “${w}” giọng ${accent}`,
    british: 'Anh (UK)',
    american: 'Mỹ (US)',
    switchTheme: (next) => (next === 'dark' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'),
    titleMeaning: 'nghĩa tiếng Việt',
    offlineReady: (size) => `Đã sẵn sàng dùng ngoại tuyến. Từ điển (${size}) đã được lưu trên thiết bị này, nên tra cứu vẫn hoạt động khi không có internet.`,
    offlinePrompt: (download, size) => `Tải toàn bộ từ điển một lần (khoảng ${download} tải về, ${size} trên thiết bị) để tra cứu khi không có internet. Chưa tải gì cho đến khi bạn chọn.`,
    downloading: (pct) => `Đang tải… ${pct}%`,
    downloadFailed: (msg) => `Tải thất bại (${msg}). Vui lòng thử lại.`,
  },
  en: {
    placeholder: 'Look up an English word or phrase…',
    searching: 'Searching…',
    loading: 'Loading dictionary…',
    related: (w) => `Expressions starting with “${w}”`,
    notFound: (q) => `No entry for “${q}”`,
    notFoundDesc: 'This word is not in the dictionary.',
    didYouMean: 'Did you mean:',
    checkSpelling: 'Check the spelling, or try a shorter word.',
    offlineTitle: 'You are offline',
    loadFailTitle: 'The dictionary could not be loaded',
    offlineHint: 'Reconnect to the internet, or download the dictionary for offline use while you are online.',
    loadFailHint: 'Please check your connection and try again.',
    tryAgain: 'Try again',
    listen: 'Listen',
    listenWord: (w) => `Listen to “${w}”`,
    listenAccent: (w, accent) => `Listen to “${w}” in ${accent} English`,
    british: 'British',
    american: 'American',
    switchTheme: (next) => `Switch to ${next} theme`,
    titleMeaning: 'Vietnamese meaning',
    offlineReady: (size) => `Offline ready. The dictionary (${size}) is stored on this device, so look-ups work without an internet connection.`,
    offlinePrompt: (download, size) => `Download the full dictionary once (about ${download} download, ${size} on your device) to look up words without an internet connection. Nothing is downloaded until you choose to.`,
    downloading: (pct) => `Downloading… ${pct}%`,
    downloadFailed: (msg) => `Download failed (${msg}). Please try again.`,
  },
};
const lang = () => (document.documentElement.dataset.lang === 'en' ? 'en' : 'vi');
const tr = (key, ...args) => {
  const v = STR[lang()][key];
  return typeof v === 'function' ? v(...args) : v;
};
let currentQuery = null; // query shown in the result pane; re-run when the language changes
let refreshOffline = null; // redraws the offline box text
let offlineBusy = false; // a download is running

// ---------------------------------------------------------------------------
// Status line and database loading

function setStatus(text, kind = '') {
  statusEl.textContent = text || '';
  statusEl.dataset.kind = kind;
}

let dbOpened = false;
function ensureDb() {
  return db.open(config).then((w) => {
    dbOpened = true;
    return w;
  });
}

// ---------------------------------------------------------------------------
// Autocomplete

let suggestions = [];
let active = -1;
let suggestSeq = 0;
let debounceTimer = 0;

function closeList() {
  list.hidden = true;
  list.replaceChildren();
  suggestions = [];
  active = -1;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function renderList(items, typed) {
  suggestions = items;
  active = -1;
  input.removeAttribute('aria-activedescendant');
  if (!items.length) return closeList();
  const n = db.fold(typed).length;
  list.replaceChildren(
    ...items.map((word, i) =>
      h('li', {
        id: `sug-${i}`,
        role: 'option',
        'aria-selected': 'false',
        onmousedown: (e) => e.preventDefault(),
        onclick: () => search(word),
      }, h('strong', null, word.slice(0, n)), word.slice(n)),
    ),
  );
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}

function highlight(i) {
  const items = list.children;
  if (!items.length) return;
  active = (i + items.length) % items.length;
  [...items].forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
  input.setAttribute('aria-activedescendant', items[active].id);
  items[active].scrollIntoView({ block: 'nearest' });
}

async function updateSuggestions() {
  const typed = input.value;
  const seq = ++suggestSeq;
  if (!db.fold(typed)) return closeList();
  try {
    await ensureDb();
    const items = await db.suggest(typed, 8);
    if (seq === suggestSeq && input.value === typed) renderList(items, typed);
  } catch {
    if (seq === suggestSeq) closeList();
  }
}

input.addEventListener('input', () => {
  clearBtn.hidden = !input.value;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(updateSuggestions, 120);
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (list.hidden) updateSuggestions();
    else highlight(active + 1);
  } else if (e.key === 'ArrowUp') {
    if (list.hidden) return;
    e.preventDefault();
    highlight(active - 1);
  } else if (e.key === 'Escape') {
    if (!list.hidden) {
      e.preventDefault();
      closeList();
    }
  } else if (e.key === 'Enter' && active >= 0 && suggestions[active]) {
    e.preventDefault();
    search(suggestions[active]);
  }
});

input.addEventListener('blur', () => setTimeout(closeList, 100));
for (const ev of ['focus', 'pointerenter', 'touchstart']) {
  input.addEventListener(ev, () => ensureDb().catch(() => {}), { once: true, passive: true });
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (db.fold(input.value)) search(input.value);
});

clearBtn.addEventListener('click', () => {
  input.value = '';
  clearBtn.hidden = true;
  closeList();
  input.focus();
});

// ---------------------------------------------------------------------------
// Entry rendering

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Example sentence with occurrences of the headword emphasised. */
function exampleNode(text, word) {
  const p = h('p', { class: 'ex', lang: 'en' });
  let re = null;
  try {
    re = new RegExp(`(?<![\\p{L}])(${escapeRe(word)})(?![\\p{L}])`, 'giu');
  } catch {
    /* lookbehind unsupported: plain text */
  }
  if (!re) {
    p.textContent = text;
    return p;
  }
  let last = 0;
  for (const m of text.matchAll(re)) {
    p.append(text.slice(last, m.index), h('b', null, m[0]));
    last = m.index + m[0].length;
  }
  p.append(text.slice(last));
  return p;
}

function speakButtons(word) {
  const wrap = h('div', { class: 'speak' });
  const fill = () => {
    wrap.replaceChildren(
      ...speech.accents().map((a) =>
        h('button', {
          type: 'button',
          class: 'speak-btn',
          'aria-label': a.id === 'EN' ? tr('listenWord', word) : tr('listenAccent', word, tr(a.id === 'UK' ? 'british' : 'american')),
          onclick: () => speech.speak(word, a.voice),
        }, icon(SPEAKER), a.id === 'EN' ? tr('listen') : a.label),
      ),
    );
  };
  fill();
  speech.onVoicesChanged(fill);
  return wrap;
}

function wordLink(word) {
  const href = `?${new URLSearchParams({ q: word })}`;
  return h('a', {
    href,
    onclick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      search(word);
      window.scrollTo({ top: 0 });
    },
  }, word);
}

function renderEntry(entry) {
  // Identical (IPA, region) pairs can occur twice in the source data; show each once.
  const seen = new Set();
  const uniq = (entry.i || []).filter(([ipa, region]) => {
    const k = `${ipa}|${REGION[region] || region || ''}`;
    return !seen.has(k) && seen.add(k);
  });
  const prons = uniq.map(([ipa, region]) =>
    h('span', { class: 'pron' },
      region ? h('span', { class: 'region', title: region }, REGION[region] || region.replace(/-/g, ' ')) : null,
      h('span', { class: 'ipa' }, ipa)),
  );

  // Group senses by part of speech, in order of first appearance, keeping the
  // source order of senses within each group.
  const groups = new Map();
  for (const s of entry.s) {
    const [en, vi] = posLabel(s.p);
    if (!groups.has(en)) groups.set(en, { en, vi, senses: [] });
    groups.get(en).senses.push(s);
  }

  return h('article', { class: 'entry' },
    h('header', { class: 'entry-head' },
      h('h2', { class: 'hw', lang: 'en' }, entry.word),
      prons.length ? h('div', { class: 'prons' }, prons) : null,
      speech.supported ? speakButtons(entry.word) : null,
    ),
    [...groups.values()].map((g) =>
      h('section', { class: 'pos-group' },
        h('h3', { class: 'pos' }, g.en, g.vi ? h('span', { lang: 'vi' }, g.vi) : null),
        h('ol', { class: 'senses' },
          g.senses.map((s) =>
            h('li', null,
              h('p', { class: 'def', lang: 'vi' }, s.d, s.sp ? h('span', { class: 'subpos' }, ` (${s.sp})`) : null),
              s.e ? exampleNode(s.e, entry.word) : null,
            ),
          ),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------
// "Did you mean" candidates when there is no exact match (no fuzzy guessing:
// every suggestion shown is an existing headword).

function baseForms(w) {
  const out = [];
  const add = (x) => x && x.length > 1 && x !== w && out.push(x);
  const cut = (n, tail = '') => w.slice(0, -n) + tail;
  if (/ies$/.test(w)) add(cut(3, 'y'));
  if (/es$/.test(w)) add(cut(2));
  if (/[^s]s$/.test(w)) add(cut(1));
  if (/ied$/.test(w)) add(cut(3, 'y'));
  if (/ed$/.test(w)) { add(cut(2)); add(cut(1)); if (/(.)\1ed$/.test(w)) add(cut(3)); }
  if (/ing$/.test(w)) { add(cut(3)); add(cut(3, 'e')); if (/(.)\1ing$/.test(w)) add(cut(4)); }
  if (/ier$/.test(w)) add(cut(3, 'y'));
  if (/(.)er$/.test(w)) add(cut(3));
  if (/(.)est$/.test(w)) add(cut(4));
  if (/iest$/.test(w)) add(cut(4, 'y'));
  if (/er$/.test(w)) { add(cut(2)); add(cut(1)); }
  if (/est$/.test(w)) { add(cut(3)); add(cut(2)); }
  if (/ly$/.test(w)) add(cut(2));
  return out;
}

async function alternatives(text) {
  const key = db.fold(text);
  const found = new Set(await db.existing(baseForms(key)));
  // Back off one character at a time until some headwords share the prefix.
  for (let n = key.length - 1, tries = 0; n >= 2 && tries < 4 && found.size < 6; n--, tries++) {
    for (const w of await db.suggest(key.slice(0, n), 6)) found.add(w);
  }
  return [...found].slice(0, 10);
}

// ---------------------------------------------------------------------------
// Search and navigation

let searchSeq = 0;

function showIntro(show) {
  intro.hidden = !show;
  document.body.classList.toggle('has-result', !show);
}

async function search(text, { push = true } = {}) {
  const query = text.trim().replace(/\s+/g, ' ');
  currentQuery = query;
  const seq = ++searchSeq;
  clearTimeout(debounceTimer);
  suggestSeq++;
  closeList();
  input.value = query;
  clearBtn.hidden = !query;
  if (coarsePointer) input.blur();

  if (push) {
    const url = `?${new URLSearchParams({ q: query })}`;
    if (new URLSearchParams(location.search).get('q') !== query) history.pushState({ q: query }, '', url);
  }
  document.title = `${query} – ${tr('titleMeaning')} | ${baseTitle.split(' | ')[0]}`;
  showIntro(false);
  result.setAttribute('aria-busy', 'true');
  setStatus(tr(dbOpened ? 'searching' : 'loading'), 'busy');

  try {
    await ensureDb();
    const entries = await db.lookup(query);
    if (seq !== searchSeq) return;
    if (entries.length) {
      const nodes = entries.map(renderEntry);
      result.replaceChildren(...nodes);
      setStatus('');
      const more = await db.related(entries[0].word);
      if (seq !== searchSeq) return;
      if (more.length) {
        result.append(
          h('section', { class: 'related' },
            h('h3', null, tr('related', entries[0].word)),
            h('ul', null, more.map((w) => h('li', null, wordLink(w))))),
        );
      }
    } else {
      const alts = await alternatives(query);
      if (seq !== searchSeq) return;
      result.replaceChildren(
        h('div', { class: 'notfound' },
          h('h2', null, tr('notFound', query)),
          h('p', null, tr('notFoundDesc')),
          alts.length
            ? [h('p', null, tr('didYouMean')), h('ul', { class: 'alts' }, alts.map((w) => h('li', null, wordLink(w))))]
            : h('p', null, tr('checkSpelling')),
        ),
      );
      setStatus('');
    }
  } catch (err) {
    if (seq !== searchSeq) return;
    console.error(err);
    const offlineNow = !navigator.onLine;
    result.replaceChildren(
      h('div', { class: 'notfound' },
        h('h2', null, offlineNow ? tr('offlineTitle') : tr('loadFailTitle')),
        h('p', null, offlineNow ? tr('offlineHint') : tr('loadFailHint')),
        h('button', { type: 'button', class: 'btn', onclick: () => search(query, { push: false }) }, tr('tryAgain')),
      ),
    );
    setStatus('');
  } finally {
    if (seq === searchSeq) result.removeAttribute('aria-busy');
  }
}

function showHome() {
  searchSeq++;
  currentQuery = null;
  input.value = '';
  clearBtn.hidden = true;
  result.replaceChildren();
  document.title = baseTitle;
  setStatus('');
  showIntro(true);
}

function route() {
  const q = new URLSearchParams(location.search).get('q');
  if (q && q.trim()) search(q, { push: false });
  else showHome();
}

window.addEventListener('popstate', route);

// Example links in the static page content
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-q]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  search(a.dataset.q);
  window.scrollTo({ top: 0 });
});

// ---------------------------------------------------------------------------
// Theme

const themeBtn = $('theme');
function currentTheme() {
  return document.documentElement.dataset.theme
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function syncThemeButton() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  themeBtn.setAttribute('aria-label', tr('switchTheme', next));
  themeBtn.title = tr('switchTheme', next);
}
themeBtn.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage unavailable */ }
  syncThemeButton();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeButton);
syncThemeButton();

// ---------------------------------------------------------------------------
// Language of the home page (Vietnamese by default). CSS shows only the copy
// marked data-lang="vi" or data-lang="en"; the initial value is set in <head>.

function setLang(next) {
  document.documentElement.dataset.lang = next;
  input.placeholder = tr('placeholder');
  for (const el of document.querySelectorAll('[data-vi-label]')) {
    el.setAttribute('aria-label', next === 'en' ? el.dataset.enLabel : el.dataset.viLabel);
  }
  for (const el of document.querySelectorAll('[data-vi-title]')) {
    el.title = next === 'en' ? el.dataset.enTitle : el.dataset.viTitle;
  }
  for (const b of document.querySelectorAll('[data-set-lang]')) {
    b.setAttribute('aria-pressed', String(b.dataset.setLang === next));
  }
  try { localStorage.setItem('lang', next); } catch { /* storage unavailable */ }
  syncThemeButton();
  if (refreshOffline && !offlineBusy) refreshOffline();
  // Re-render the open result so its messages follow the new language too.
  const typed = input.value.trim();
  if (currentQuery && (!typed || typed === currentQuery)) search(currentQuery, { push: false });
}
for (const b of document.querySelectorAll('[data-set-lang]')) {
  b.addEventListener('click', () => setLang(b.dataset.setLang));
}
setLang(document.documentElement.dataset.lang === 'en' ? 'en' : 'vi');

// ---------------------------------------------------------------------------
// Offline download

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

async function initOffline() {
  const box = $('offline');
  if (!offline.supported) return;
  const text = $('offline-text');
  const btn = $('offline-btn');
  const removeBtn = $('offline-remove');
  const progress = $('offline-progress');
  box.hidden = false;
  await offline.register(config.sw);

  const refresh = async () => {
    const done = await offline.isDownloaded(config.db).catch(() => false);
    btn.hidden = done;
    removeBtn.hidden = !done;
    progress.hidden = true;
    btn.disabled = false;
    text.textContent = done
      ? tr('offlineReady', mb(config.dbBytes))
      : tr('offlinePrompt', mb(config.dbGzipBytes), mb(config.dbBytes));
    box.dataset.ready = String(done);
  };
  refreshOffline = refresh;

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    progress.hidden = false;
    progress.value = 0;
    offlineBusy = true;
    try {
      await offline.download(config, (loaded, total) => {
        progress.value = Math.round((loaded / total) * 100);
        text.textContent = tr('downloading', progress.value);
      });
      navigator.serviceWorker.controller?.postMessage('db-changed');
    } catch (err) {
      console.error(err);
      await offline.remove().catch(() => {});
      offlineBusy = false;
      await refresh();
      text.textContent = tr('downloadFailed', err.message);
      return;
    }
    offlineBusy = false;
    await refresh();
  });

  removeBtn.addEventListener('click', async () => {
    await offline.remove();
    navigator.serviceWorker.controller?.postMessage('db-changed');
    await refresh();
  });

  await refresh();
}

function connectivity() {
  document.body.classList.toggle('is-offline', !navigator.onLine);
  $('net').hidden = navigator.onLine;
}
window.addEventListener('online', connectivity);
window.addEventListener('offline', connectivity);

// ---------------------------------------------------------------------------
// Start

// Exposed for diagnostics and the automated test (network statistics of the SQLite worker).
window.evdStats = () => db.stats();

connectivity();
route();
if (!location.search && !coarsePointer) input.focus({ preventScroll: true });
initOffline();
