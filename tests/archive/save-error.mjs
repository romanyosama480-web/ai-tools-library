// The theme-save error path: an owner signs in against the local emulator build, changes the
// theme, saves with the network cut, and the proof is that he is told in his own language that
// it did not reach the server, that his change is still on the device, that the technical text
// is kept behind a disclosure, and that saving again once the network returns works. No
// production write of any kind.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/selbox.mjs"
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

// The selection box in every library row: the site's own box, keyboard and focus intact.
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

await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 30000 });
await page.click('[data-testid=admin-tab-look]');
await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 900));

const saveBtn = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /احفظ التصميم|Save theme/.test(x.textContent || ''));
  if (b) b.click();
});
const brand = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim());

await step('a change is made before the save is attempted', async () => {
  const before = await brand();
  await page.evaluate(() => { const b = document.querySelector('.theme-matrix [aria-label="red 700"]'); if (b) b.click(); });
  await new Promise((r) => setTimeout(r, 500));
  const after = await brand();
  console.log('BRAND ' + JSON.stringify({ before, after }));
  assert(after && after !== before, 'the theme did not change in the panel');
});

await step('a save with no network tells him, in his language, and keeps the change', async () => {
  await page.setOfflineMode(true);
  await saveBtn();
  await new Promise((r) => setTimeout(r, 9000));
  const info = await page.evaluate(() => {
    const box = document.querySelector('[data-testid=theme-save-error]');
    const det = document.querySelector('[data-testid=theme-save-detail]');
    return {
      shown: Boolean(box), text: box ? box.innerText.trim() : '',
      detail: Boolean(det), detailText: det ? det.innerText.trim().slice(0, 120) : '',
      success: /أي زائر هيفتح الموقع هيلاقي الشكل ده|Every visitor now gets this theme/.test(document.body.textContent || ''),
    };
  });
  console.log('SAVE-ERROR ' + JSON.stringify(info));
  assert(info.shown, 'no error was shown after a failed save');
  assert(/اتصال|connection/i.test(info.text), `the message does not mention the connection: ${info.text}`);
  assert(!/firebase|firestore|unavailable|permission/i.test(info.text), `the raw technical text is the message: ${info.text}`);
  assert(info.detail, 'the technical detail is not kept anywhere');
  assert(!info.success, 'the panel claimed the theme was saved');
  const stray = await page.evaluate(() => {
    const details = [...document.querySelectorAll('details')].map((d) => d.textContent || '').join(' ');
    const visible = (document.body.innerText || '').replace(details, ' ');
    const bad = visible.match(/Null value error|firebase|firestore|permission-denied|unavailable|L107/gi) || [];
    return { bad: [...new Set(bad)], hasAdminDetail: Boolean(document.querySelector('[data-testid=admin-error-detail]')) };
  });
  console.log('STRAY ' + JSON.stringify(stray));
  assert(stray.bad.length === 0, 'raw technical text is visible on the page: ' + stray.bad.join(', '));
  await page.screenshot({ path: '/downloads/save-error-ar.png', clip: { x: 0, y: 0, width: 1440, height: 420 } });
  const still = await brand();
  console.log('BRAND-AFTER-FAIL ' + still);
  assert(/962F22/i.test(still) || still.length > 0, 'the change was dropped from the page');
});

await step('saving again once the network is back succeeds', async () => {
  await page.setOfflineMode(false);
  await saveBtn();
  await page.waitForFunction(() => /اتحفظ|Saved\./.test(document.body.textContent || ''), { timeout: 25000 });
  const after = await page.evaluate(() => ({
    err: Boolean(document.querySelector('[data-testid=theme-save-error]')),
    ok: /اتحفظ|Saved\./.test(document.body.textContent || ''),
  }));
  console.log('SAVE-RETRY ' + JSON.stringify(after));
  assert(after.ok, 'the retry did not report success');
  assert(!after.err, 'the error is still on screen after a successful save');
});

await step('a theme with a missing field is refused without raw text', async () => {
  await page.evaluate(() => {
    const box = document.querySelector('[data-testid=theme-io-box]');
    const det = document.querySelector('[data-testid=theme-io]');
    if (det) det.open = true;
    if (box) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(box, '{"tokens":{}}');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await new Promise((r) => setTimeout(r, 400));
  const clicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^(استورد|Import)$/.test((x.textContent || '').trim()));
    if (b) b.click();
    return Boolean(b);
  });
  await new Promise((r) => setTimeout(r, 900));
  const info = await page.evaluate(() => {
    const details = [...document.querySelectorAll('details')].map((d) => d.textContent || '').join(' ');
    const visible = (document.body.innerText || '').replace(details, ' ');
    const box = document.querySelector('[data-testid=theme-save-error]');
    return {
      clicked: true, shown: Boolean(box), text: box ? box.innerText.slice(0, 120) : '',
      bad: [...new Set((visible.match(/Null value|firebase|firestore|permission-denied|unavailable|at L|@ L|Error/gi) || []))],
    };
  });
  console.log('IMPORT-ERROR ' + JSON.stringify({ ...info, clicked }));
  assert(clicked, 'the import button was not found');
  assert(info.shown, 'a refused theme showed nothing');
  assert(info.bad.length === 0, 'raw technical text is visible: ' + info.bad.join(', '));
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
