// Item 4, batch 1: every colour token in the customisation section, driven through its own
// control, and the page must take the value. A control that writes nothing fails the run.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/theme-tokens.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const PORT = 4178;
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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

try {
  await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true });
} catch (e) {
  if (e.code !== 'auth/email-already-exists') throw e;
  const u = await admin.auth().getUserByEmail(OWNER_EMAIL);
  await admin.auth().updateUser(u.uid, { emailVerified: true, password: PASSWORD });
}

const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 40000 });
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /بريد جوجل الإلكتروني|Google email/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForSelector('input[type=email]', { timeout: 30000 });
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await page.waitForFunction(() => document.body.innerText.includes('استكشاف'), { timeout: 40000 });
await page.evaluate(() => localStorage.setItem('eai.admin.tab', 'look'));

const toAdmin = async () => {
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
  await wait(250);
};

await toAdmin();
const keys = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="token-"]')]
  .map((el) => el.getAttribute('data-testid').replace('token-', '')));
console.log(`the customisation section carries ${keys.length} colour tokens: ${keys.join(', ')}`);

// every custom property the document defines, as a plain object
const rootVars = () => page.evaluate(() => {
  const out = {};
  const cs = getComputedStyle(document.documentElement);
  for (const name of Array.from(cs)) if (name.startsWith('--')) out[name] = cs.getPropertyValue(name).trim();
  return out;
});

const setHex = (hex) => page.evaluate((value) => {
  const el = document.querySelector('[data-testid=theme-hex]');
  if (!el) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}, hex);

let proven = 0; const dead = []; const skipped = [];
for (let i = 0; i < keys.length; i += 1) {
  const key = keys[i];
  const hex = `#${(0x101010 + i * 0x030507).toString(16).slice(-6).padStart(6, '0')}`;
  await toAdmin();
  const before = await rootVars();
  const picked = await page.evaluate((k) => {
    const b = document.querySelector(`[data-testid="token-${k}"]`);
    if (!b) return false;
    b.click();
    return true;
  }, key);
  if (!picked) { skipped.push(`${key} (no control)`); continue; }
  await wait(120);
  const wrote = await setHex(hex);
  if (!wrote) { skipped.push(`${key} (no hex field: it follows the logo ink)`); continue; }
  await wait(200);
  const after = await rootVars();
  const changed = Object.keys(after).filter((n) => after[n] !== before[n]);
  const took = changed.filter((n) => after[n].toLowerCase() === hex.toLowerCase() || after[n].toLowerCase().startsWith(hex.toLowerCase()));
  if (took.length) {
    proven += 1;
    console.log(`ok    ${key} -> ${took.join(', ')} = ${hex}`);
  } else {
    dead.push({ key, hex, changed: changed.map((n) => `${n}=${after[n]}`).slice(0, 4) });
    console.log(`DEAD  ${key}: wrote ${hex}, changed ${changed.length} properties`);
  }
  // put it back the way it was
  const original = await page.evaluate((k) => {
    const dot = document.querySelector(`[data-testid="token-${k}"] .theme-dot`);
    return dot ? getComputedStyle(dot).backgroundColor : null;
  }, key);
  if (original && /^rgb/.test(original)) {
    const [r, g, b] = original.match(/\d+/g).map(Number);
    const back = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    await setHex(back);
    await wait(120);
  }
}

console.log(`\nproven: ${proven} of ${keys.length}, dead: ${dead.length}, skipped: ${skipped.length}`);
if (skipped.length) console.log('skipped: ' + JSON.stringify(skipped));
if (dead.length) console.log('dead: ' + JSON.stringify(dead, null, 1));
ok(dead.length === 0, `${dead.length} controls wrote nothing: ${dead.map((d) => d.key).join(', ')}`);
ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'THEME-TOKENS-FAIL\n' + JSON.stringify(problems, null, 1) : `THEME-TOKENS-PASS ${proven} colour controls each move the page`);
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
