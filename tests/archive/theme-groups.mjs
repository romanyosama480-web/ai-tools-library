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

// the inventory is read on the admin page; the measurements are taken on the library
await toAdmin();
const areas = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="group-area-"]')]
  .map((el) => el.getAttribute('data-testid').replace('group-area-', '')));
const presets = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="preset-"]')]
  .map((el) => el.getAttribute('data-testid')));

await home();
const baseline = await snapGroups();
console.log(`areas: ${areas.join(', ')} | ready-made presets: ${presets.join(', ')}`);

let proven = 0; const dead = []; const noReturn = [];
const tryControl = async (id, restoreId, area) => {
  await toAdmin();
  // the panel keeps one area open at a time; select it again before every press
  if (area) {
    await page.evaluate((a) => { const b = document.querySelector(`[data-testid="group-area-${a}"]`); if (b) b.click(); }, area);
    await wait(200);
  }
  const clicked = await page.evaluate((tid) => {
    const b = document.querySelector(`[data-testid="${tid}"]`);
    if (!b) return false;
    b.click();
    return true;
  }, id);
  if (!clicked) { dead.push({ id, why: 'not on the page' }); return; }
  await wait(400);
  await home();
  const moved = diffGroups(baseline, await snapGroups());
  if (moved.length) { proven += 1; console.log(`ok    ${id} -> ${moved.slice(0, 2).join(' ; ')}`); }
  else { dead.push({ id, why: 'pressing it changed nothing on the library page' }); console.log(`DEAD  ${id}`); }
  await toAdmin();
  const restored = await page.evaluate((tid) => {
    const b = document.querySelector(`[data-testid="${tid}"]`);
    if (!b) return false;
    b.click();
    return true;
  }, restoreId);
  if (restored) {
    await wait(400);
    await home();
    const back = diffGroups(baseline, await snapGroups());
    if (back.length) { noReturn.push({ id, left: back.slice(0, 2) }); console.log(`      ${id}: Default left ${back.slice(0, 2).join(' ; ')}`); }
  }
};

// the presets first, then every area's ready-made groups
for (const id of presets.filter((p) => p !== 'preset-default')) await tryControl(id, 'preset-default');
for (const area of areas) {
  await toAdmin();
  await page.evaluate((a) => { const b = document.querySelector(`[data-testid="group-area-${a}"]`); if (b) b.click(); }, area);
  await wait(250);
  const sets = await page.evaluate((a) => [...document.querySelectorAll(`[data-testid^="set-${a}-"]`)]
    .map((el) => el.getAttribute('data-testid')), area);
  console.log(`${area}: ${sets.join(', ')}`);
  for (const id of sets) if (!/-default$/.test(id)) await tryControl(id, `set-${area}-default`, area);
}

console.log(`\nproven: ${proven}, dead: ${dead.length}, did not return: ${noReturn.length}`);
if (dead.length) console.log('dead: ' + JSON.stringify(dead, null, 1));
if (noReturn.length) console.log('no return: ' + JSON.stringify(noReturn, null, 1));
ok(dead.length === 0, `${dead.length} ready-made groups changed nothing: ${dead.map((d) => d.id).join(', ')}`);
ok(noReturn.length === 0, `${noReturn.length} did not return on Default: ${noReturn.map((d) => d.id).join(', ')}`);
console.log(problems.length ? 'THEME-GROUPS-FAIL\n' + JSON.stringify(problems, null, 1) : `THEME-GROUPS-PASS ${proven} ready-made groups each repaint the library and return`);
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
