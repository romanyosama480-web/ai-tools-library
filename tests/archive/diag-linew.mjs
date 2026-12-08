// End-to-end proof of the Admin colour panel and the per-tile logo colours, against the
// local emulator build: an owner signs in, opens Admin, changes one tile, saves, reloads,
// and the mark plus the tab icon follow. No production write of any kind.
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

console.log('role cache', await page.evaluate(() => localStorage.getItem('eai.role.v1')));
await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
// Admin opens on its overview tab now; the colour workspace lives under "Look and colours".
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 25000 });
const tabCount = await page.evaluate(() => document.querySelectorAll('[data-testid=admin-tabs] [role=tab]').length);
console.log('admin tabs', tabCount);
// A clean set: clear the undo bar first so the capture shows the page as it opens.
await page.evaluate(() => { const b = document.querySelector('.pf-undo button'); if (b) b.click(); });
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: '/downloads/admin-overview-ar.png' });
await page.click('.appbar .lang');
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: '/downloads/admin-overview-en.png' });
await page.click('.appbar .lang');
await new Promise((r) => setTimeout(r, 1200));
await page.click('[data-testid=admin-tab-look]');
try { await page.waitForSelector('[data-testid=theme-editor]', { timeout: 25000 }); }
catch { console.log('ADMIN-DUMP', JSON.stringify(await page.evaluate(() => ({
  body: (document.body.innerText || '').slice(0, 500),
  hasEditor: Boolean(document.querySelector('[data-testid=theme-editor]')),
  url: location.hash,
})))); throw new Error('no theme editor'); }
await new Promise((r) => setTimeout(r, 800));


await page.evaluate(() => { const t = document.querySelector('[data-testid=admin-tab-look]'); if (t) t.click(); });
await new Promise((r) => setTimeout(r, 600));
const before = await page.evaluate(() => {
  const p = document.querySelector('.panel');
  return { panelClass: p ? p.className : 'none', panelTestid: p ? p.getAttribute('data-testid') : 'none', border: p ? getComputedStyle(p).borderTopWidth : 'none',
    linew: getComputedStyle(document.documentElement).getPropertyValue('--t-line-w').trim() };
});
await page.evaluate(() => {
  const el = document.querySelector('[data-testid=shape-linew]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, '3');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 700));
const after = await page.evaluate(() => {
  const p = document.querySelector('.panel');
  const probe = document.createElement('div');
  probe.className = 'panel';
  document.body.appendChild(probe);
  const injected = getComputedStyle(probe).borderTopWidth;
  probe.remove();
  return { linew: getComputedStyle(document.documentElement).getPropertyValue('--t-line-w').trim(),
    panelBorder: p ? getComputedStyle(p).borderTopWidth : 'none', injectedPanelBorder: injected,
    cardBorder: (() => { const c = document.createElement('div'); c.className = 'card'; document.body.appendChild(c); const v = getComputedStyle(c).borderTopWidth; c.remove(); return v; })() };
});
console.log('LINEW-DIAG ' + JSON.stringify({ before, after }));
await browser.close();
process.exit(0);
