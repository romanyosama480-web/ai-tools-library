// One tap opens a thing; the same tap on the same control closes it again. This walks every
// disclosure on the site that a tap opens, taps it twice, and proves the state came back.
// The gate is checked signed out (that is where it lives), then one owner session covers the
// library, my list, the admin panel and the theme editor.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/toggle-sweep.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4174;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    // The Telegram door asks the server for a link before it opens. Answering here is what a
    // configured deployment does, so the panel can be opened and closed in a local run.
    if (url === '/api/tg/start' && req.method === 'POST') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, token: 'toggle-test-token', link: 'https://t.me/eai_world_test' }));
      return;
    }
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
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
const cerrors = [];
page.on('console', (m) => { if (m.type() === 'error') cerrors.push(m.text().slice(0, 160)); });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };
const rows = [];
const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error('no control ' + s); el.click(); }, sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const exp = (sel) => page.evaluate((s) => { const el = document.querySelector(s); const v = el ? el.getAttribute('aria-expanded') : null; return v === null ? 'missing' : String(v); }, sel);
// Whether the thing the control opens is showing: a panel that is only mounted when open, a
// block that is only laid out when open, or a native fold.
const stateOf = async (spec) => {
  if (spec.startsWith('visible:')) return page.evaluate((s) => { const el = document.querySelector(s); return !!el && el.getBoundingClientRect().height > 0; }, spec.slice(8));
  if (spec.startsWith('open:')) return page.evaluate((s) => { const el = document.querySelector(s); return !!el && el.open === true; }, spec.slice(5));
  return has(spec);
};

// The proof this file exists for: one control, tapped twice, back where it started, with
// aria-expanded telling the truth both times.
const twice = async (name, sel, panelSel) => {
  const before = await stateOf(panelSel);
  const a0 = await exp(sel);
  await click(sel); await wait(550);
  const mid = await stateOf(panelSel);
  const a1 = await exp(sel);
  await click(sel); await wait(550);
  const after = await stateOf(panelSel);
  const a2 = await exp(sel);
  rows.push({ name, panel: [before, mid, after], aria: [a0, a1, a2] });
  console.log('ROW ' + JSON.stringify(rows[rows.length - 1]));
  ok(mid !== before, `${name}: the same control did not open/close its panel (${before} -> ${mid})`);
  ok(after === before, `${name}: the second tap did not put it back (${before} -> ${mid} -> ${after})`);
  // A native <details> carries no aria-expanded; the fold state is its own proof.
  if (a0 !== 'missing') {
    ok(a0 === String(before), `${name}: aria-expanded was ${a0} while the panel was ${before}`);
    ok(a1 === String(mid), `${name}: aria-expanded was ${a1} while the panel was ${mid}`);
    ok(a2 === String(after), `${name}: aria-expanded was ${a2} while the panel was ${after}`);
  }
};

// ---------- the gate, signed out ----------
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await wait(600);

await twice('gate: the Google mail row', '[data-testid=opt-google-email]', '#gate-google-email-panel');
// It must still open after being closed, and only one door is ever open.
await click('[data-testid=opt-google-email]'); await wait(400);
ok(await has('#gate-google-email-panel'), 'gate: the Google row did not open on the tap after a close');
await click('[data-testid=opt-microsoft-email]'); await wait(400);
ok(!(await has('#gate-google-email-panel')), 'gate: opening the Microsoft row left the Google panel open');
ok(await has('#gate-microsoft-email-panel'), 'gate: the Microsoft row did not open its panel');
await page.screenshot({ path: '/downloads/toggle-gate-open.png' });
await click('[data-testid=opt-microsoft-email]'); await wait(400);
ok(!(await has('#gate-microsoft-email-panel')), 'gate: the Microsoft row did not close on its own second tap');
ok((await exp('[data-testid=opt-microsoft-email]')) === 'false', 'gate: the Microsoft row still says it is open after closing');
await page.screenshot({ path: '/downloads/toggle-gate-closed.png' });

await twice('gate: the Microsoft note row', '[data-testid=opt-microsoft-link]', '#ms-link-note');
await twice('gate: the phone door', '[data-testid=phone-option]', '#gate-phone-panel');
await twice('gate: the Telegram door', '[data-testid=tg-option]', '#gate-tg-panel');

// A tab set is the one thing that must not close: something is always selected. Tapping the
// selected tab again keeps it selected instead of leaving the gate with no panel at all.
const tabsBefore = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((t) => t.getAttribute('aria-selected')));
await page.evaluate(() => { const t = [...document.querySelectorAll('[role=tab]')].find((x) => x.getAttribute('aria-selected') === 'true'); if (t) t.click(); });
await wait(400);
const tabsAfter = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((t) => t.getAttribute('aria-selected')));
ok(tabsAfter.filter((x) => x === 'true').length === 1, `gate: the tab set ended with ${tabsAfter.filter((x) => x === 'true').length} selected tabs`);
ok(JSON.stringify(tabsAfter) === JSON.stringify(tabsBefore), 'gate: tapping the selected tab moved the selection');
rows.push({ name: 'gate: the sign-in / create-account tabs', panel: ['n/a', 'kept', 'kept'], aria: tabsBefore });

// ---------- sign in as the local owner ----------
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
await wait(300);
await click('[data-testid=opt-google-email]');
await page.waitForSelector('input[type=email]', { timeout: 30000 });
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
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
// Signed in: the gate is gone and the account page is what stands in its place.
await page.waitForFunction(() => /تسجيل الخروج|Sign out/.test(document.body.innerText), { timeout: 45000 }).catch(async (e) => {
  console.log('SIGNIN-TEXT ' + JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 500)));
  console.log('SIGNIN-ERRORS ' + JSON.stringify(errors.slice(0, 4)));
  throw e;
});
await wait(2500);

// ---------- the library ----------
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
await page.goto(B + '#/explore', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lib-item', { timeout: 60000 });
await wait(1200);

await twice('library: the filters fold', '[data-testid=filters-toggle]', 'visible:#pf-filters-block');
await twice('library: the select toggle', '[data-testid=select-toggle]', '#pf-bulk-toolbar');
// Ticking a card opens the toolbar on its own; the same button then closes it.
await page.evaluate(() => { const b = document.querySelector('.pf-selbox input'); if (b) b.click(); });
await wait(500);
ok(await has('#pf-bulk-toolbar'), 'library: ticking a card did not open the selection toolbar');
await click('[data-testid=select-toggle]'); await wait(400);
ok(!(await has('#pf-bulk-toolbar')), 'library: the select button did not close a toolbar a ticked card opened');
await twice('library: the tag and note fold', '.pf-tne button.pf-bb', '.pf-tne-edit');

// Put one tool in the list so my list has a category to reorder.
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /أضف لقائمتي/.test(x.textContent || '')); if (b) b.click(); });
await wait(600);
console.log('STAR-DIAG ' + JSON.stringify(await page.evaluate(() => ({ starred: document.querySelectorAll('.tact[aria-pressed=true]').length, addBtns: [...document.querySelectorAll('button')].filter((b) => /أضف لقائمتي/.test(b.textContent || '')).length }))));
await page.goto(B + '#/mine', { waitUntil: 'domcontentloaded' });
await wait(1800);
// The reorder control changes its own label once open, so it is reached by position in its
// row (second button) and the same element is tapped again.
const clickAt = (sel, i) => page.evaluate((s, n) => { const el = document.querySelectorAll(s)[n]; if (!el) throw new Error('no control ' + s + ' #' + n); el.click(); }, sel, i);
console.log('MYLIST-DIAG ' + JSON.stringify(await page.evaluate(() => ({ cats: document.querySelectorAll('button.pf-bb-cat').length, rows: document.querySelectorAll('.lib-list li').length, txt: document.body.innerText.slice(0, 260) }))));
const reorderFound = await page.evaluate(() => document.querySelectorAll('button.pf-bb-cat').length >= 2);
ok(reorderFound, 'my list: no reorder control found');
await clickAt('button.pf-bb-cat', 1); await wait(600);
const roOpen = await has('.pf-ro-row');
await clickAt('button.pf-bb-cat', 1); await wait(600);
const roClosed = await has('.pf-ro-row');
rows.push({ name: 'my list: drag to reorder', panel: [false, roOpen, roClosed], aria: ['n/a', 'n/a', 'n/a'] });
console.log('ROW ' + JSON.stringify(rows[rows.length - 1]));
ok(roOpen, 'my list: the reorder control did not open');
ok(!roClosed, 'my list: the same reorder control did not close it again');

// ---------- admin and the theme editor ----------
await page.goto(B + '#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
await wait(1200);
await twice('admin: the tab order fold', '[data-testid=admin-taborder-toggle]', '#admin-taborder-list');
await click('[data-testid=admin-tab-look]');
await page.waitForSelector('[data-testid=theme-editor]', { timeout: 40000 });
await wait(1500);
await twice('theme editor: the colour pop', '[data-testid=theme-free-color]', '.theme-color-pop');
await twice('theme editor: the theme transfer fold', 'details.theme-io summary', 'open:details.theme-io');

// ---------- native folds on the library pages ----------
await page.goto(B + '#/tree', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('details.pf-det', { timeout: 40000 });
await wait(800);
await twice('companies: the company fold', 'details.pf-det summary', 'open:details.pf-det');

console.log('TOGGLE-ROWS ' + JSON.stringify(rows));
ok(errors.length === 0, `uncaught page errors: ${JSON.stringify(errors.slice(0, 3))}`);
if (cerrors.length) console.log('CONSOLE-ERRORS ' + JSON.stringify(cerrors.slice(0, 4)));
console.log(fail.length ? 'TOGGLE-FAIL ' + JSON.stringify(fail, null, 1) : 'TOGGLE-PASS');
await browser.close();
server.close();
