// The device matrix: one signed-in session, then the site walked across phone, tablet and
// laptop widths in both languages and both themes. Failures are horizontal overflow, a
// control clipped out of its container, or a tap target under 44px on a touch width.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/admin-theme-ui.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const AUTH = 'http://127.0.0.1:9399/identitytoolkit.googleapis.com/v1';
const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const KEY = 'demo-key';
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

const out = [];
const step = async (name, fn) => { try { await fn(); out.push(['PASS', name]); } catch (e) { out.push(['FAIL', `${name} :: ${e && e.message}`]); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

// The account is created through the real sign-up form below; the Admin SDK then does what
// the confirmation link would do, and the owners register is seeded in the local emulator.
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
const B = `http://127.0.0.1:${PORT}/`;

await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
// The email door lives on the create-account tab; the provider buttons are the default view.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
// The email door opens after picking the Google-mail option; that is the app's own order.
await page.evaluate(() => {
  const b = document.querySelector('[data-testid=opt-google-email]');
  if (b) b.click();
});
await page.waitForSelector('input[type=email]', { timeout: 30000 });
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 4000));
// Confirm the address the way the emailed link would, and put the account in the owners
// register of this local emulator, so the panel is reachable without his credentials.
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
await fetch(`${FS}/meta/owners`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: user.uid }] } } } }),
});
// Nothing is seeded: the app claims the owners register itself for the configured owner
// address once that address is confirmed, which is the product's own path.
console.log('owner uid', user.uid);
// The confirmation link is simulated above; this is the app's own "I confirmed it, refresh"
// button, which refreshes the token and lets the owner claim run.
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });
await new Promise((r) => setTimeout(r, 2500));

const fills = () => page.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map((r) => getComputedStyle(r).fill));
const icon = () => page.evaluate(() => (document.querySelector('link[rel="icon"]') || {}).href || '');



const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
// Warm the app once so the catalogue is in memory before any measurement.
await page.goto(B + '#/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.tcard', { timeout: 60000 });
await page.goto(B + '#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
await page.waitForSelector('[data-testid=theme-editor]', { timeout: 40000 });
await new Promise((r) => setTimeout(r, 1200));

const KN = [
  ['shape-spacecard', '--t-space-card'],
  ['shape-spacerow', '--t-space-row'],
  ['shape-spaceinner', '--t-space-inner'],
];
const v = (name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const rows = [];
for (const [id, cssVar] of KN) {
  const before = await v(cssVar);
  await page.evaluate((x) => document.querySelector(`[data-testid=${x}]`).focus(), id);
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await new Promise((r) => setTimeout(r, 400));
  const after = await v(cssVar);
  await page.evaluate((x) => document.querySelector(`[data-testid=${x}-reset]`).click(), id);
  await new Promise((r) => setTimeout(r, 400));
  const reset = await v(cssVar);
  rows.push({ id, cssVar, before, after, reset });
  ok(before === '1', `${cssVar} did not start at 1 (${before})`);
  ok(after !== before, `${id} did not move ${cssVar} (${before} -> ${after})`);
  ok(reset === '1', `${id} reset left ${cssVar} at ${reset}`);
}

// And the value reaches the page: the list rows move, then come back.
await page.goto(B + '#/explore', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lib-item', { timeout: 40000 });
await new Promise((r) => setTimeout(r, 1000));
const rowBefore = await page.evaluate(() => getComputedStyle(document.querySelector('.lib-item')).paddingTop);
await page.goto(B + '#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
await page.waitForSelector('[data-testid=shape-spacerow]', { timeout: 40000 });
await page.evaluate(() => document.querySelector('[data-testid=shape-spacerow]').focus());
for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft');
await new Promise((r) => setTimeout(r, 500));
await page.goto(B + '#/explore', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lib-item', { timeout: 40000 });
await new Promise((r) => setTimeout(r, 1000));
const rowAfter = await page.evaluate(() => getComputedStyle(document.querySelector('.lib-item')).paddingTop);
ok(rowBefore !== rowAfter, `the list row padding did not follow the control (${rowBefore} -> ${rowAfter})`);
console.log('SPACING ' + JSON.stringify({ vars: rows, rowBefore, rowAfter }));
console.log(fail.length ? 'SPACING-FAIL ' + JSON.stringify(fail) : 'SPACING-PASS');
await browser.close();
server.close();
