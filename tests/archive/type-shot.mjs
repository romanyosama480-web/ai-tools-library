// One picture of the type controls, for the report. Owner session against the emulator build.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/type-shot.mjs"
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
await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
await page.waitForSelector('[data-testid=type-body]', { timeout: 40000 });
await wait(1500);
await page.evaluate(() => document.querySelector('[data-testid=type-body]').scrollIntoView({ block: 'center' }));
await wait(600);
await page.screenshot({ path: '/downloads/type-roles-panel.png' });
console.log('SHOT-OK ' + (await page.evaluate(() => {
  const ids = ['type-body', 'type-small', 'type-label', 'type-button', 'type-badge', 'w-body', 'w-small', 'w-label', 'w-head', 'w-button', 'w-badge', 'track-head', 'track-badge'];
  return ids.filter((x) => document.querySelector(`[data-testid=${x}]`)).length + '/' + ids.length + ' controls, resets ' + ids.filter((x) => document.querySelector(`[data-testid=${x}-reset]`)).length;
})));
await browser.close();
server.close();
