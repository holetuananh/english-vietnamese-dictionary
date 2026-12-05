// End-to-end smoke test in headless Chrome (puppeteer-core + an installed Chrome).
//
//   node scripts/test.mjs                 # builds nothing; serves web/dist locally, includes offline test
//   node scripts/test.mjs <site-url>      # test a deployed site (offline phase skipped)
//
// Set CHROME_PATH if Chrome is not in the default location.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH
  || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome');

const remote = process.argv[2];
const PORT = 8091;
let server = null;
const startServer = () => new Promise((resolve) => {
  server = spawn(process.execPath, [path.join(here, 'serve.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  server.stdout.once('data', () => resolve());
});
const stopServer = () => new Promise((resolve) => { server.once('exit', resolve); server.kill(); });

if (!remote) await startServer();
const SITE = remote || `http://localhost:${PORT}/`;

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });

const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));

// Database traffic, as counted by sql.js-httpvfs inside the worker (cumulative per page load).
let dbRequests = 0;
let dbBytes = 0;
let base = { totalRequests: 0, totalFetchedBytes: 0 };
const workerStats = () => page.evaluate(() => window.evdStats?.().catch(() => null) ?? null)
  .then((s) => s || { totalRequests: 0, totalFetchedBytes: 0 });
const resetNet = async () => { base = await workerStats(); };
const readNet = async () => {
  const s = await workerStats();
  dbRequests = s.totalRequests - base.totalRequests;
  dbBytes = s.totalFetchedBytes - base.totalFetchedBytes;
};

const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => '');
const waitEntry = () => page.waitForFunction(
  () => document.querySelector('#result .entry, #result .notfound') && !document.querySelector('#result[aria-busy]'),
  { timeout: 30000 },
);
async function timed(fn) {
  const t = performance.now();
  await fn();
  return Math.round(performance.now() - t);
}

try {
// 1. Cold load of a shared URL
await resetNet();
const coldMs = await timed(async () => {
  await page.goto(`${SITE}?q=beautiful`, { waitUntil: 'domcontentloaded' });
  await waitEntry();
});
check('Direct URL ?q=beautiful renders the entry', (await text('#result .hw')) === 'beautiful');
check('IPA shown', (await text('#result .ipa')) === '/ˈbjuːtɪfl/');
check('Vietnamese definition shown', (await text('#result .def')).startsWith('Đẹp; hay.'));
check('Example sentence shown with headword emphasised', (await text('#result .ex b')) === 'beautiful');
check('Part of speech label', (await text('#result .pos')).startsWith('adjective'));
check('Title updated', (await page.title()).startsWith('beautiful'));
await readNet();
results.push(`INFO  cold load + first lookup: ${coldMs} ms, ${dbRequests} DB range requests, ${(dbBytes / 1024).toFixed(1)} KiB of database transferred`);

// 2. Typing → autocomplete → keyboard selection
await resetNet();
await page.click('#q');
  await page.$eval('#q', (el) => el.select());
await page.keyboard.type('serend');
await page.waitForSelector('#suggestions li', { visible: true });
const sugs = await page.$$eval('#suggestions li', (els) => els.map((e) => e.textContent));
check('Autocomplete suggestions for "serend"', sugs.includes('serendipity'), sugs.join(', '));
await page.keyboard.press('ArrowDown');
check('ArrowDown highlights first suggestion',
  await page.$eval('#q', (el) => el.getAttribute('aria-activedescendant') === 'sug-0'));
await page.keyboard.press('Escape');
check('Escape closes suggestions', await page.$eval('#suggestions', (el) => el.hidden));
await page.keyboard.type('ipity');
await page.waitForSelector('#suggestions li', { visible: true });
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('#result .hw')?.textContent === 'serendipity');
check('Enter searches the typed word', (await text('#result .hw')) === 'serendipity');
check('URL updated with ?q=', new URL(page.url()).searchParams.get('q') === 'serendipity');
await readNet();
results.push(`INFO  autocomplete + lookup: ${dbRequests} DB range requests, ${(dbBytes / 1024).toFixed(1)} KiB`);

// 3. Warm lookups
async function lookup(word) {
  await page.click('#q');
  await page.$eval('#q', (el) => el.select());
  await page.keyboard.type(word);
  const ms = await timed(async () => {
    await page.keyboard.press('Enter');
    await page.waitForFunction((w) => {
      const r = document.querySelector('#result');
      return !r.hasAttribute('aria-busy') && (r.querySelector('.notfound') || [...r.querySelectorAll('.hw')].some((h) => h.textContent.toLowerCase() === w.toLowerCase()));
    }, { timeout: 30000 }, word);
  });
  return ms;
}
await resetNet();
const runMs = await lookup('run');
const runSenses = await page.$$eval('#result .senses li', (els) => els.length);
const runGroups = await page.$$eval('#result .pos', (els) => els.map((e) => e.firstChild.textContent));
check('"run": all 69 senses rendered', runSenses === 69, String(runSenses));
check('"run": grouped by part of speech', runGroups.length >= 2, runGroups.join(', '));
check('"run": related expressions listed', (await page.$$('#result .related li')).length > 0);
await readNet();
results.push(`INFO  warm lookup "run": ${runMs} ms, ${dbRequests} requests, ${(dbBytes / 1024).toFixed(1)} KiB`);

await resetNet();
const repeatMs = await lookup('beautiful');
await readNet();
results.push(`INFO  repeated lookup "beautiful": ${repeatMs} ms, ${dbRequests} requests (0 expected: pages cached in worker)`);

await lookup('give up');
check('Multi-word expression "give up"', (await text('#result .hw')) === 'give up');
check('"give up" has 7 senses', (await page.$$('#result .senses li')).length === 7);

await lookup('may');
const mayHw = await page.$$eval('#result .hw', (els) => els.map((e) => e.textContent));
check('Case-insensitive: "may" shows "may" and "May"', mayHw.length === 2 && mayHw[0] === 'may' && mayHw.includes('May'), mayHw.join(', '));

await lookup('MONDAY');
const mon = await page.$$eval('#result .hw', (els) => els.map((e) => e.textContent));
check('Case-insensitive: "MONDAY" finds "Monday" and "monday"', mon.includes('Monday') && mon.includes('monday'), mon.join(', '));

const multiIpa = await (async () => {
  await lookup('computer');
  return page.$$eval('#result .pron', (els) => els.map((e) => e.textContent));
})();
check('Multiple IPA pronunciations with regions ("computer")', multiIpa.length === 2 && multiIpa.some((t) => t.startsWith('US')) && multiIpa.some((t) => t.startsWith('UK')), multiIpa.join(' | '));

await lookup('happier');
check('Missing word shows "Không có mục từ"', (await text('#result .notfound h2')).startsWith('Không có mục từ'));
const alts = await page.$$eval('#result .alts a', (els) => els.map((e) => e.textContent));
check('Suggests existing base form for "happier"', alts.includes('happy'), alts.join(', '));

await lookup('pop-up');
check('Duplicate IPA rows shown once ("pop-up")', (await page.$$('#result .pron')).length === 1);

await lookup('qzxv');
check('Nonsense input handled', (await text('#result .notfound h2')).startsWith('Không có mục từ'));

// 4. History navigation
await page.goBack();
await page.waitForFunction(() => document.querySelector('#q').value === 'pop-up' && document.querySelector('#result .hw')?.textContent === 'pop-up');
check('Back restores previous entry', true);
await page.goBack();
await page.waitForFunction(() => document.querySelector('#q').value === 'happier' && document.querySelector('#result .notfound'));
await page.goForward();
await page.waitForFunction(() => document.querySelector('#q').value === 'pop-up' && document.querySelector('#result .hw'));
check('Forward works', true);

// 5. Related link navigation
await lookup('give');
await page.click('#result .related a');
await waitEntry();
check('Related expression link opens entry', (await text('#result .hw')).startsWith('give '));

// 6. Theme persistence
await page.goto(SITE, { waitUntil: 'networkidle0' });
check('Home page shows intro', await page.$eval('#intro', (el) => !el.hidden));
const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
await page.click('#theme');
const after = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
await page.reload({ waitUntil: 'networkidle0' });
const persisted = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
check('Theme toggle changes colours and persists', before !== after && after === persisted, `${before} → ${after}`);
await page.click('#theme');

// 6b. Home page language: Vietnamese by default, one language at a time, persisted
const shown = (sel) => page.$eval(sel, (el) => el.getClientRects().length > 0); // false if any ancestor is display:none
check('Home page defaults to Vietnamese intro', (await shown('#vi-h')) && !(await shown('#about-h')));
await page.click('[data-set-lang="en"]');
check('English switch hides Vietnamese copy', !(await shown('#vi-h')) && (await shown('#about-h')) && !(await shown('.brand-vi')));
await page.reload({ waitUntil: 'networkidle0' });
check('Language choice persists after reload', (await shown('#about-h')) && !(await shown('#vi-h')));
await page.click('[data-set-lang="vi"]');
check('Vietnamese switch restores Vietnamese copy', (await shown('#vi-h')) && !(await shown('#about-h')) && (await shown('.brand-vi')));

// 7. Static SEO essentials
const seo = await page.evaluate(() => ({
  canonical: document.querySelector('link[rel=canonical]')?.href,
  desc: document.querySelector('meta[name=description]')?.content,
  og: document.querySelector('meta[property="og:image"]')?.content,
  h1: document.querySelectorAll('h1').length,
  jsonld: (() => { try { return JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].map((n) => n['@type']); } catch { return null; } })(),
}));
check('Canonical URL', seo.canonical === 'https://tudienenvi.vercel.app/');
check('Meta description', (seo.desc || '').length > 100);
check('Single h1', seo.h1 === 1);
check('JSON-LD parses', Array.isArray(seo.jsonld), (seo.jsonld || []).join(', '));

// 8. Mobile layout: no horizontal overflow
await page.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true });
await page.goto(`${SITE}?q=run`, { waitUntil: 'domcontentloaded' });
await waitEntry();
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check('No horizontal overflow at 360px', overflow <= 0, `${overflow}px`);
await page.setViewport({ width: 1280, height: 900 });

// 9. Offline mode (local only: we can stop the server)
if (!remote) {
  await page.goto(SITE, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#offline:not([hidden]) #offline-btn:not([hidden])');
  const dlMs = await timed(async () => {
    await page.click('#offline-btn');
    await page.waitForSelector('#offline[data-ready="true"]', { timeout: 120000 });
  });
  await readNet();
results.push(`INFO  offline download: ${dlMs} ms`);
  check('Offline download completes', true);
  await page.reload({ waitUntil: 'networkidle0' });
  await stopServer();
  await page.goto(`${SITE}?q=photon`, { waitUntil: 'domcontentloaded' });
  await waitEntry();
  check('Works with the server stopped (offline)', (await text('#result .hw')) === 'photon');
  const offlineMs = await lookup('entropy');
  check('Offline lookup of another word', (await text('#result .hw')) === 'entropy', `${offlineMs} ms`);
  await startServer();
  await page.reload({ waitUntil: 'networkidle0' });
  await page.click('#offline-remove');
  await page.waitForSelector('#offline[data-ready="false"]');
  check('Remove offline data', true);
}

} catch (err) {
  check('Test run completed', false, `${err.message.split('\n')[0]} | url=${page.url()} | q=${await page.$eval('#q', (e) => e.value).catch(() => '?')} | result=${(await text('#result')).slice(0, 80)}`);
}

const relevantErrors = consoleErrors.filter((e) => !/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED/.test(e));
check('No console errors', relevantErrors.length === 0, relevantErrors.slice(0, 3).join(' | '));

await browser.close();
if (server) await stopServer();
console.log(results.join('\n'));
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
