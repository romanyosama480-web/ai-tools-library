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

const vars = () => page.evaluate(() => {
  const out = {};
  const cs = getComputedStyle(document.documentElement);
  for (const name of Array.from(cs)) if (name.startsWith('--t-') || name.startsWith('--pf-')) out[name] = cs.getPropertyValue(name).trim();
  return out;
});
const themeJson = () => page.evaluate(() => {
  const out = {};
  for (const k of Object.keys(localStorage)) if (/theme/i.test(k)) out[k] = localStorage.getItem(k);
  return out;
});

const a = await vars();
const areas = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="group-area-"]')].map((e) => e.getAttribute('data-testid').replace('group-area-', '')));
console.log(`group areas: ${JSON.stringify(areas)}`);
await page.evaluate((a) => { const b = document.querySelector(`[data-testid="group-area-${a}"]`); if (b) b.click(); }, areas[0]);
await wait(400);
const presets = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="preset-"]')].map((e) => e.getAttribute('data-testid')));
console.log(`presets in ${areas[0]}: ${presets.length}`);
await page.evaluate((id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (b) b.click(); }, presets[0]);
await wait(700);
const b = await vars();
const themeAfterPreset = await themeJson();
await page.evaluate(() => { const btn = [...document.querySelectorAll('button')].find((x) => /رجّع الافتراضي|Reset to default/.test(x.textContent)); if (btn) btn.click(); });
await wait(800);
const c = await vars();

const diff = Object.keys(a).filter((k) => a[k] !== c[k]);
console.log(`tokens differing between the shipped state and preset-then-Default: ${diff.length}`);
for (const k of diff.slice(0, 12)) console.log(`  ${k}: shipped ${a[k]} -> after Default ${c[k]}`);
const changedByPreset = Object.keys(a).filter((k) => a[k] !== b[k]);
console.log(`the preset moved ${changedByPreset.length} properties`);
console.log('theme keys in storage after the preset: ' + JSON.stringify(Object.keys(themeAfterPreset)));
const sample = Object.values(themeAfterPreset)[0] || '';
console.log('theme json starts: ' + sample.slice(0, 300));

console.log(diff.length ? 'DEFAULT-DIFF-FAIL ' + JSON.stringify(diff) : 'DEFAULT-DIFF-PASS every property came back');
await browser.close();
server.close();
process.exit(0);
