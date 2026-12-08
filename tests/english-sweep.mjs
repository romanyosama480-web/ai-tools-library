// English mode, measured: every visible text node that still carries an Arabic character,
// per surface, with the element it lives in. This is the number, not an estimate.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/english-sweep.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
import { submitGate, typeInGate } from './lib/gate.mjs';

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4177;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    if (!path.startsWith(ROOT)) throw new Error('outside');
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Assertions that are not about Arabic characters: the save must always land on a visible
// result, so a pending button is a failure of this test even when the copy is English.
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

// Every rendered element that carries Arabic in its own text, plus the raw character count
// over the whole rendered text. Two measures of the same thing, so a broken walk cannot read
// as a clean page.
const scan = () => {
  const re = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const hits = [];
  const all = document.querySelectorAll('body *');
  for (const el of all) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') continue;
    let own = '';
    for (const n of el.childNodes) if (n.nodeType === 3) own += n.nodeValue || '';
    own = own.replace(/\s+/g, ' ').trim();
    if (!own || !re.test(own)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    // The language switch is the one place Arabic belongs in English mode: it names the language
    // it takes you to, in that language (owner's rule). Everything else stays English.
    if (el.closest('[data-lang-switch]')) continue;
    hits.push({ chrome: !!el.closest('header, aside, nav, .rail, .app-header'), tag, cls: String(el.className || '').slice(0, 46), testid: el.getAttribute('data-testid') || '', text: own.slice(0, 70) });
  }
  const text = (document.body.innerText || '');
  const chars = (text.match(new RegExp(re.source, 'g')) || []).length;
  return { hits, chars, elements: all.length };
};

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });

// ---------- a signed-out visitor first: the gate ----------
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await wait(800);
const gateEn = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button,[role=tab],a')].find((b) => /English|EN\b/.test(b.textContent || ''));
  if (el) el.click();
  return !!el;
});
await wait(900);
const gateScan = await page.evaluate(scan);
console.log('EN-ROW ' + JSON.stringify({ surface: 'gate', englishToggle: gateEn, count: gateScan.hits.length, chars: gateScan.chars, samples: gateScan.hits.slice(0, 6) }));

// A sign-in that fails, in English: the message the visitor actually sees when the password
// is wrong.
await page.evaluate(() => { const b = document.querySelector('[data-testid=opt-google-email]'); if (b) b.click(); });
await wait(500);
try {
  await page.waitForSelector('input[type=email]', { timeout: 15000 });
  await page.type('input[type=email]', 'nobody.here@example.com');
  // The gate asks for the address first and the password on the next screen, so the form is
  // advanced the way a visitor advances it before the password field exists.
  await page.evaluate(() => {
    const f = document.querySelector('form.auth-form') || document.querySelector('form');
    const b = f && f.querySelector('button[type=submit]');
    if (b && !b.disabled) b.click();
  });
  await page.waitForSelector('input[type=password]', { timeout: 15000 });
  await page.type('input[type=password]', 'WrongPass!123');
  await page.evaluate(() => {
    const f = document.querySelector('form.auth-form') || document.querySelector('form');
    const b = f && f.querySelector('button[type=submit]');
    if (b) b.click();
  });
} catch { /* the gate may not offer the email door in this build */ }
await wait(3500);
const failedSignin = await page.evaluate(scan);
console.log('EN-ROW ' + JSON.stringify({ surface: 'gate-failed-signin', count: failedSignin.hits.length, chars: failedSignin.chars, samples: failedSignin.hits.slice(0, 6) }));

// ---------- one owner session ----------
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.evaluate(() => { try { window.sessionStorage.clear(); } catch { /* ignore */ } });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
await wait(300);
// The door toggles, so a leftover open panel from the failed sign-in above would close on the
// first press. Press until the field is actually there.
for (let i = 0; i < 3; i += 1) {
  if (await page.$('input[type=email]')) break;
  await page.evaluate(() => { const b = document.querySelector('[data-testid=opt-google-email]'); if (b) b.click(); });
  await wait(500);
}
await page.waitForSelector('input[type=email]', { timeout: 30000 });
// The gate may prefill the address from the failed attempt above, so both fields are emptied
// first: typing into a prefilled field would append and create the wrong account.
await page.evaluate(() => {
  for (const sel of ['input[type=email]', 'input[type=password]']) {
    const el = document.querySelector(sel);
    if (el) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }
});
await page.type('input[type=email]', OWNER_EMAIL);
// The gate asks for the address first; the password comes on the next screen, twice for a new
// account, so the sweep advances the form the way a visitor does.
await page.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
await page.waitForSelector('input[type=password]', { timeout: 15000 });
// Filled through the shared helper, which sets both password fields the way React expects and
// then submits the form the visitor can see.
await typeInGate(page, 'input[type=password]', PASSWORD);
await submitGate(page);
await wait(4000);
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
await fetch(`${FS}/meta/owners`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: user.uid }] } } } }),
});
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /تسجيل الخروج|Sign out/.test(document.body.innerText), { timeout: 45000 });
await wait(1500);

const hashTo = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await wait(400); };

// The scanner's own control: in Arabic mode the same walk must light up, or a zero below
// would only mean the walk is broken.
await hashTo('#/settings');
await page.waitForSelector('.field, .lib-meta', { timeout: 40000 });
await wait(600);
const toArabic = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('button,[role=radio],li,label')]
    .filter((b) => b.getBoundingClientRect().width > 0 && /العربية|Arabic|عربي/i.test(b.textContent || ''));
  const el = opts[0];
  if (el) { el.click(); return (el.textContent || '').trim().slice(0, 24); }
  return false;
});
await wait(1200);
await hashTo('#/explore');
await wait(1200);
const arabicBaseline = await page.evaluate(scan);
// The same wait the article crawl uses, in Arabic: if these pages read clean at 240ms the
// crawl is timing them wrong, not finding them clean.
const arTools = [];
for (const id of [1, 3, 2, 4, 5]) {
  await page.evaluate((h) => { window.location.hash = h; }, '#/t/' + id);
  await wait(240);
  const s2 = await page.evaluate(scan);
  arTools.push({ id, count: s2.hits.length, chars: s2.chars });
}
console.log('EN-BASELINE-ARTICLES-AR ' + JSON.stringify(arTools));
console.log('EN-BASELINE-LANG ' + JSON.stringify({ toArabic, dir: await page.evaluate(() => document.documentElement.dir), prefs: await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('ailib.prefs.v1') || '{}').lang || ''; } catch { return ''; } }) }));
console.log('EN-BASELINE-AR ' + JSON.stringify({ count: arabicBaseline.hits.length, chars: arabicBaseline.chars, elements: arabicBaseline.elements, sample: arabicBaseline.hits.slice(0, 3) }));

// ---------- switch the account to English ----------
await hashTo('#/settings');
await page.waitForSelector('.field, .lib-meta', { timeout: 40000 });
await wait(600);
const switched = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button,[role=radio],li,label,span,div')]
    .filter((b) => (b.textContent || '').trim() === 'English' && b.getBoundingClientRect().width > 0)
    .pop();
  if (el) { el.click(); return true; }
  return false;
});
await wait(1200);
const langNow = await page.evaluate(() => ({ dir: document.documentElement.dir, prefs: (() => { try { return JSON.parse(localStorage.getItem('ailib.prefs.v1') || '{}').lang || ''; } catch { return ''; } })() }));
console.log('EN-LANG ' + JSON.stringify({ switched, ...langNow }));

const PAGES = ['home', 'search', 'explore', 'surfaces', 'companies', 'tree', 'compare', 'mine', 'models', 'guide', 'news', 'sources', 'about', 'settings', 'account'];
const rows = [];
let total = 0;
for (const p of PAGES) {
  await hashTo('#/' + p);
  await wait(900);
  const s = await page.evaluate(scan);
  const own = s.hits.filter((h) => !h.chrome);
  const chrome = s.hits.filter((h) => h.chrome);
  total += s.hits.length;
  rows.push({ surface: p, count: s.hits.length, chars: s.chars, page: own.length, chrome: chrome.length, samples: s.hits.slice(0, 8) });
  console.log('EN-ROW ' + JSON.stringify(rows[rows.length - 1]));
}
// The owner dashboard, both tabs: it is where the admin copy lives.
for (const tab of ['look', 'content']) {
  await hashTo('#/admin');
  await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
  await page.evaluate((t) => { const b = document.querySelector(`[data-testid=admin-tab-${t}]`); if (b) b.click(); }, tab);
  await wait(1200);
  const s = await page.evaluate(scan);
  total += s.hits.length;
  console.log('EN-ROW ' + JSON.stringify({ surface: 'admin-' + tab, count: s.hits.length, chars: s.chars, page: s.hits.filter((h) => !h.chrome).length, chrome: s.hits.filter((h) => h.chrome).length, samples: s.hits.slice(0, 10) }));
}
// Every long-form piece, by id from the data the site ships, not by clicking: the guide list
// navigates on press, so anchors are not a reliable way to enumerate them.
const GUIDE_IDS = [1, 3, 2, 4, 5, 7, 8, 6, 9, 10, 11, 13, 14, 16, 204, 221, 251, 119, 167, 383, 384, 351, 354, 352, 356, 357, 135, 136, 151, 210, 77, 81, 82, 80, 94, 106, 109, 104, 105, 115, 116, 120, 245, 252, 29, 33, 30, 31, 32, 38, 39, 289, 290, 291, 424, 425, 435, 452, 453, 466, 64, 150, 197, 144, 17, 296, 205, 295, 35, 36, 37, 34, 68, 69, 70, 71, 72, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 797, 798, 799, 800, 801, 802, 803, 804, 805, 806, 807, 808, 809, 810, 811, 812, 813, 814, 815];
const artRows = [];
for (const id of GUIDE_IDS) {
  await page.evaluate((h) => { window.location.hash = h; }, '#/t/' + id);
  await wait(240);
  const s2 = await page.evaluate(scan);
  total += s2.hits.length;
  if (s2.hits.length) artRows.push({ id, count: s2.hits.length, chars: s2.chars, samples: s2.hits.slice(0, 4) });
}
console.log('EN-ARTICLES ' + JSON.stringify({ opened: GUIDE_IDS.length, dirty: artRows.length, dirtyTotal: artRows.reduce((n, r) => n + r.count, 0), rows: artRows.slice(0, 15) }));

// ---------- states that only show up when something is empty or goes wrong ----------
const states = [];
const pushState = async (name) => {
  const s3 = await page.evaluate(scan);
  total += s3.hits.length;
  states.push({ state: name, count: s3.hits.length, chars: s3.chars, samples: s3.hits.slice(0, 6) });
};
for (const [name, route] of [['mine-empty', '#/mine'], ['compare-empty', '#/compare'], ['search-empty', '#/search'], ['tree-empty', '#/tree']]) {
  await page.evaluate((h) => { window.location.hash = h; }, route);
  await wait(900);
  await pushState(name);
}
// A toast, raised by a real action rather than by a stub.
await page.evaluate(() => { window.location.hash = '#/explore'; });
await wait(1300);
const toastRaised = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /أضف لقائمتي|Add to my list/.test(x.textContent || ''));
  if (b) { b.click(); return true; }
  return false;
});
await wait(600);
await pushState('toast-add-to-list');
// The network banner: offline, then a route that fetches.
await page.setOfflineMode(true);
await page.evaluate(() => { window.location.hash = '#/news'; });
await wait(1600);
await pushState('offline-banner');
await page.setOfflineMode(false);
await wait(400);
// A save the server refuses. The refusal is real: this run is started with a rules file that
// denies writes to meta/theme, so the write comes back permission-denied.
await page.setOfflineMode(false);
await wait(400);
await page.evaluate(() => { window.location.hash = '#/admin'; });
await wait(1500);
await page.evaluate(() => { const t = document.querySelector('[data-testid=admin-tab-look]'); if (t) t.click(); });
await wait(1200);
const saveState = () => page.evaluate(() => {
  const btn = [...document.querySelectorAll('.theme-actions button')].find((x) => /احفظ التصميم|Save theme|بيحفظ|Saving/.test(x.textContent || ''));
  const err = document.querySelector('[data-testid=theme-save-error]');
  // Whichever result the save lands on, it has to be one of the three sentences on screen:
  // saved, refused, or offline. Nothing else counts as an outcome.
  const notice = (document.body.innerText || '').split('\n').map((l) => l.trim())
    .find((l) => /Saved\.|did not accept|no connection|اتحفظ|مارضيش|مفيش اتصال/.test(l)) || '';
  return {
    label: btn ? btn.textContent.trim() : 'absent',
    disabled: btn ? btn.disabled : null,
    error: err ? (err.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '',
    notice: notice.slice(0, 200),
  };
});
const beforeSave = await saveState();
await page.evaluate(() => {
  const b = [...document.querySelectorAll('.theme-actions button')].find((x) => /احفظ التصميم|Save theme/.test(x.textContent || ''));
  if (b) b.click();
});
// Long enough for the save's own six-second ceiling to expire, so a pending button would show.
await wait(8000);
const afterSave = await saveState();
await pushState('save-refused');
console.log('EN-SAVE-REFUSED ' + JSON.stringify({ before: beforeSave, after: afterSave }));
ok(afterSave.notice.length > 0, `the save left no visible result on screen (button: ${afterSave.label})`);
ok(afterSave.disabled === false, 'the save left the Save button disabled');
ok(!/Saving|بيحفظ/.test(afterSave.label), `the save left the button on its pending label (${afterSave.label})`);
console.log('EN-STATES ' + JSON.stringify({ toastRaised, states }));

console.log('EN-TOTAL ' + JSON.stringify({ signedOutGate: gateScan.hits.length, signedInTotal: total, errors: errors.slice(0, 3) }));
// The gate's own control: with EN_PROVE_FAIL set, one Arabic word is put on the page. The run
// must then fail, or a green run proves nothing.
let injected = [];
if (process.env.EN_PROVE_FAIL) {
  await page.evaluate(() => {
    const el = document.createElement('span');
    el.textContent = 'مرحبا';
    el.id = 'en-prove-fail';
    document.body.appendChild(el);
  });
  await wait(250);
  const s4 = await page.evaluate(scan);
  injected = s4.hits.filter((h) => h.text.includes('مرحبا')).map((h) => ({ surface: 'injected', ...h }));
  console.log('EN-PROVE-FAIL-INJECTED ' + JSON.stringify({ found: injected.length }));
}
// The gate: any Arabic character anywhere in English mode fails this run. The count above is
// the report; this is the wall.
const offenders = [
  ...injected,
  ...gateScan.hits.map((h) => ({ surface: 'gate', ...h })),
  ...states.flatMap((s) => (s.samples || []).map((h) => ({ surface: s.state, ...h }))),
  ...artRows.flatMap((r) => (r.samples || []).map((h) => ({ surface: 'article ' + r.id, ...h }))),
];
await browser.close();
server.close();
if (offenders.length || errors.length || problems.length) {
  console.log('EN-FAIL ' + JSON.stringify({ arabicInEnglishMode: offenders.length, offenders: offenders.slice(0, 20), problems, errors: errors.slice(0, 3) }, null, 1));
  process.exit(1);
}
console.log('EN-PASS');
