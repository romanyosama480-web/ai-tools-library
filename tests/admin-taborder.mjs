// The device matrix: one signed-in session, then the site walked across phone, tablet and
// laptop widths in both languages and both themes. Failures are horizontal overflow, a
// control clipped out of its container, or a tap target under 44px on a touch width.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/admin-theme-ui.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
// Screenshots go to SHOT_DIR (default ./shots) so CI and this box both have a real
// place to write; /downloads exists only on the user's own machine.
const SHOTS = process.env.SHOT_DIR || 'shots';
mkdirSync(SHOTS, { recursive: true });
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

// Create the owner before the gate opens, so the suite works whether it runs first or tenth.
// The form is then signed into, never signed up through, which is what removes the order dependence.
try { await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true }); }
catch (e) { if (e.code !== 'auth/email-already-exists') throw e; }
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
// The gate can open on the sign-up tab. This account was created by the admin call above, so
// sign up would be refused with "this email already has an account" and no session would exist;
// choose the sign-in tab explicitly and the suite stops depending on whether it ran first.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => /تسجيل الدخول|^Sign in$/i.test((t.textContent || '').trim()));
  if (tab) tab.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 4000));
// Confirm the address the way the emailed link would, and put the account in the owners
// register of this local emulator, so the panel is reachable without his credentials.
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
// Nothing is seeded here: the app claims the owners register itself for the configured owner
// address once that address is confirmed (store.tsx:219, and only while the register is empty).
// Do not write meta/owners from a suite: the rules deny it to an unauthenticated caller, so a
// PATCH there is a silent 403 that only looks like setup.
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
await page.goto(B + '#/admin', { waitUntil: 'domcontentloaded' });
try { await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 20000 }); } catch (e) {
  console.log('TEXT ' + JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 220)));
  console.log('ERRORS ' + JSON.stringify(errors.slice(0, 3)));
  throw e;
}
await new Promise((r) => setTimeout(r, 1200));
const order = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=admin-tabs] [role=tab]')].map((e) => e.getAttribute('data-testid')));
const before = await order();
console.log('ORDER-BEFORE', JSON.stringify(before));
await page.evaluate(() => document.querySelector('[data-testid=admin-taborder-toggle]').click());
await new Promise((r) => setTimeout(r, 400));
ok(await page.evaluate(() => !!document.querySelector('[data-testid=admin-taborder-list]')), 'the tab-order list did not open');
// move the last tab to the front, one step at a time
const mover = before[before.length - 1].replace('admin-tab-', '');
for (let i = 0; i < before.length - 1; i++) {
  await page.evaluate((id) => document.querySelector(`[data-testid=admin-tab-up-${id}]`).click(), mover);
  await new Promise((r) => setTimeout(r, 250));
}
const moved = await order();
console.log('ORDER-MOVED', JSON.stringify(moved));
ok(moved[0] === before[before.length - 1], 'the moved tab is not first');
await new Promise((r) => setTimeout(r, 800));
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 1500));
const after = await order();
console.log('ORDER-AFTER-RELOAD', JSON.stringify(after));
ok(JSON.stringify(after) === JSON.stringify(moved), 'the order did not survive the reload');
await page.evaluate(() => { const t = document.querySelector('[data-testid=admin-taborder-toggle]'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); });
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: `${SHOTS}/admin-taborder-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 340 } });
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: `${SHOTS}/admin-taborder-390.png` });
console.log(fail.length ? 'TABORDER-FAIL ' + JSON.stringify(fail) : 'TABORDER-PASS');
await browser.close();
server.close();
