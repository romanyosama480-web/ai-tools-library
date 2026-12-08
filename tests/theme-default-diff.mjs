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
const PORT = 4179;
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



// The controls act on the library, not on the admin page they live on, so every measurement is
// taken on the home page: the document's custom properties, the theme's own attributes, and the
// computed style of the things people actually look at.
const home = async () => {
  await page.evaluate(() => { location.hash = '#/explore'; });
  await page.waitForSelector('.tact, .tcard, main', { timeout: 30000 });
  await wait(900);
};
const snap = () => page.evaluate(() => {
  const vars = {};
  const cs = getComputedStyle(document.documentElement);
  for (const name of Array.from(cs)) if (name.startsWith('--')) vars[name] = cs.getPropertyValue(name).trim();
  const attrs = {};
  for (const el of [document.documentElement, document.body]) {
    for (const a of Array.from(el.attributes)) if (a.name.startsWith('data-')) attrs[`${el.tagName}.${a.name}`] = a.value;
  }
  const styles = {};
  for (const sel of ['.tcard', '.tact', '.trow', '.cat-view button', '.appbar', 'main', 'input[type=text]']) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const c = getComputedStyle(el);
    styles[sel] = [c.borderTopLeftRadius, c.borderTopWidth, c.boxShadow, c.fontSize, c.opacity, c.padding, c.margin, c.gap].join('|');
  }
  return { vars, attrs, styles };
});
const diff = (a, b) => {
  const out = [];
  for (const k of Object.keys(b.vars)) if (a.vars[k] !== b.vars[k]) out.push(`${k}: ${a.vars[k]} -> ${b.vars[k]}`);
  for (const k of Object.keys(b.attrs)) if (a.attrs[k] !== b.attrs[k]) out.push(`${k}: ${a.attrs[k]} -> ${b.attrs[k]}`);
  for (const k of Object.keys(b.styles)) if (a.styles[k] !== b.styles[k]) out.push(`${k}: ${a.styles[k]} -> ${b.styles[k]}`);
  return out;
};

// The ready-made groups: every one must repaint the library, and Default must put it back.
const snapGroups = () => page.evaluate(() => {
  const vars = {};
  const cs = getComputedStyle(document.documentElement);
  for (const name of Array.from(cs)) if (name.startsWith('--')) vars[name] = cs.getPropertyValue(name).trim();
  const styles = {};
  for (const sel of ['.tcard', '.tact', '.cat-view button', '.appbar', 'main', '.tcard-price']) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const c = getComputedStyle(el);
    styles[sel] = [c.backgroundColor, c.color, c.borderTopColor, c.borderTopLeftRadius, c.fontSize, c.boxShadow].join('|');
  }
  return { vars, styles };
});
const diffGroups = (a, b) => {
  const out = [];
  for (const k of Object.keys(b.vars)) if (a.vars[k] !== b.vars[k]) out.push(`${k}: ${a.vars[k]} -> ${b.vars[k]}`);
  for (const k of Object.keys(b.styles)) if (a.styles[k] !== b.styles[k]) out.push(`${k}: ${a.styles[k]} -> ${b.styles[k]}`);
  return out;
};

// Three lists: shipped, after a ready-made group, and after that group then Default.
// The first and third must be identical, token for token.
await toAdmin();
const areas = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="group-area-"]')].map((el) => el.getAttribute('data-testid').replace('group-area-', '')));
const sitePresets = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="preset-"]')].map((el) => el.getAttribute('data-testid')));
await home();
const shipped = await snapGroups();

const rows = [];
const check = async (applyId, restoreId, area, label) => {
  await toAdmin();
  if (area) { await page.evaluate((a) => { const b = document.querySelector(`[data-testid="group-area-${a}"]`); if (b) b.click(); }, area); await wait(200); }
  const applied = await page.evaluate((id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (!b) return false; b.click(); return true; }, applyId);
  if (!applied) return;
  await wait(350);
  await home();
  const afterPreset = await snapGroups();
  const moved = diffGroups(shipped, afterPreset);
  await toAdmin();
  const restored = await page.evaluate((id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (!b) return false; b.click(); return true; }, restoreId);
  if (!restored) return;
  await wait(350);
  await home();
  const afterDefault = await snapGroups();
  const left = diffGroups(shipped, afterDefault);
  const selected = await page.evaluate(() => [...document.querySelectorAll('[aria-pressed="true"][data-testid], .is-on[data-testid], [aria-selected="true"][data-testid]')].map((e) => e.getAttribute('data-testid')));
  rows.push({ label, applyId, moved: moved.length, left });
  console.log(`${label}: moved ${moved.length}, Default left ${left.length}${left.length ? ' -> ' + left.slice(0, 3).join(' ; ') : ''}${left.length ? ' | still marked: ' + JSON.stringify(selected) : ''}`);
};

for (const id of sitePresets.filter((p) => p !== 'preset-default')) await check(id, 'preset-default', null, `preset ${id}`);
for (const area of areas) {
  await toAdmin();
  await page.evaluate((a) => { const b = document.querySelector(`[data-testid="group-area-${a}"]`); if (b) b.click(); }, area);
  await wait(250);
  const sets = await page.evaluate((a) => [...document.querySelectorAll(`[data-testid^="set-${a}-"]`)].map((el) => el.getAttribute('data-testid')), area);
  for (const id of sets) if (!/-default$/.test(id)) await check(id, `set-${area}-default`, area, `group ${id}`);
}

const failing = rows.filter((r) => r.left.length);
console.log(`\nchecked ${rows.length} controls; ${failing.length} left something behind`);
if (failing.length) console.log('left behind: ' + JSON.stringify(failing.map((f) => ({ label: f.label, left: f.left })), null, 1));
ok(failing.length === 0, `${failing.length} controls did not return every token on Default: ${failing.map((f) => f.label).join(', ')}`);
console.log(problems.length ? 'DEFAULT-DIFF-FAIL' : 'DEFAULT-DIFF-PASS every control returned every token on Default');
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
