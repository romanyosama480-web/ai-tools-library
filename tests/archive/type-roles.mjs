// Per-role type: every control moves its own target and its Default puts it back. A size is a
// percentage of what the role already is, a weight is absolute, a tracking is a delta; the
// site at rest must measure exactly what it measured before any of them existed.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/type-roles.mjs"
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
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };

// ---------- one owner session ----------
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
await wait(300);
await page.evaluate(() => { const b = document.querySelector('[data-testid=opt-google-email]'); if (b) b.click(); });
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
await page.waitForFunction(() => /تسجيل الخروج|Sign out/.test(document.body.innerText), { timeout: 45000 });
await wait(1500);

// A tool in the list, so my list has the status chips the badge role lives on.
await page.goto(B + '#/explore', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lib-item', { timeout: 60000 });
await wait(1200);
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /أضف لقائمتي/.test(x.textContent || '')); if (b) b.click(); });
await wait(600);

// Hash navigation, not a reload: the app is one page, and a full load per step turns this
// harness into a three-minute crawl.
const hashTo = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await wait(300); };
const openEditor = async () => {
  await hashTo('#/admin');
  await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
  if (!(await page.evaluate(() => !!document.querySelector('[data-testid=type-body]')))) {
    await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  }
  await page.waitForSelector('[data-testid=type-body]', { timeout: 40000 });
  await wait(250);
};

const HEAD = '.file-group-heading';
const read = (sel, prop) => page.evaluate((s, p) => {
  const el = document.querySelector(s);
  if (!el) return 'absent';
  const cs = getComputedStyle(el);
  return cs[p];
}, sel, prop);

const gotoPage = async (where) => {
  if (where === 'admin') { await openEditor(); return; }
  await hashTo('#/' + where);
  await page.waitForSelector(where === 'explore' ? '.lib-item' : '.pf-tag', { timeout: 60000 });
  await wait(350);
};

// End takes a slider to its maximum in one press, which is a change for every control here.
// The key is dispatched on the control itself so a re-render between focus and press cannot
// swallow it.
const nudge = async (testId) => {
  await openEditor();
  const before = await page.evaluate((x) => {
    const el = document.querySelector(`[data-testid=${x}]`);
    if (!el) return 'absent';
    const b = el.getAttribute('aria-valuenow');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    return b;
  }, testId);
  await wait(400);
  const now = await page.evaluate((x) => { const el = document.querySelector(`[data-testid=${x}]`); return el ? el.getAttribute('aria-valuenow') : 'absent'; }, testId);
  if (before === now) throw new Error(`${testId} did not move (${before})`);
};
const reset = async (testId) => {
  await openEditor();
  await page.evaluate((x) => document.querySelector(`[data-testid=${x}-reset]`).click(), testId);
  await wait(350);
};

const ROLES = [
  ['body size', 'type-body', 'explore', 'body', 'fontSize'],
  ['body weight', 'w-body', 'explore', 'body', 'fontWeight'],
  ['small size', 'type-small', 'explore', '.lib-meta', 'fontSize'],
  ['small weight', 'w-small', 'explore', '.lib-meta', 'fontWeight'],
  ['label size', 'type-label', 'admin', '.field > span', 'fontSize'],
  ['label weight', 'w-label', 'admin', '.field > span', 'fontWeight'],
  ['heading weight', 'w-head', 'explore', HEAD, 'fontWeight'],
  ['heading tracking', 'track-head', 'explore', HEAD, 'letterSpacing'],
  ['button size', 'type-button', 'explore', '[data-testid=select-toggle]', 'fontSize'],
  ['button weight', 'w-button', 'explore', '[data-testid=select-toggle]', 'fontWeight'],
  ['badge size', 'type-badge', 'mine', '.pf-tag', 'fontSize'],
  ['badge weight', 'w-badge', 'mine', '.pf-tag', 'fontWeight'],
  ['badge tracking', 'track-badge', 'mine', '.pf-tag', 'letterSpacing'],
];

const rows = [];
for (const [name, control, where, sel, prop, steps] of ROLES) {
  await gotoPage(where);
  const before = await read(sel, prop);
  if (before === 'absent') { ok(false, `${name}: the target ${sel} is not on ${where}`); rows.push({ name, before, after: 'absent' }); continue; }
  await nudge(control);
  await gotoPage(where);
  const after = await read(sel, prop);
  await reset(control);
  await gotoPage(where);
  const back = await read(sel, prop);
  rows.push({ name, control, target: sel, prop, before, after, back });
  console.log('TYPE-ROW ' + JSON.stringify(rows[rows.length - 1]));
  ok(after !== before, `${name}: ${control} did not move ${sel} ${prop} (${before} -> ${after})`);
  ok(back === before, `${name}: the Default left ${sel} at ${back}, not ${before}`);
}

// The panel itself, so the controls can be looked at rather than only measured.
await openEditor();
await page.screenshot({ path: '/downloads/type-roles-editor.png', fullPage: false });
ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(fail.length ? 'TYPE-FAIL ' + JSON.stringify(fail, null, 1) : 'TYPE-PASS');
await browser.close();
server.close();
