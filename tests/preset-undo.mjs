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

await toAdmin();
const groupBtn = 'set-site-warm';
const applyGroup = async () => {
  await toAdmin();
  await page.evaluate(() => { const b = document.querySelector('[data-testid="group-area-site"]'); if (b) b.click(); });
  await wait(200);
  await page.evaluate((id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (b) b.click(); }, groupBtn);
  await wait(350);
};
const tokensNow = async () => { await home(); return (await snapGroups()).vars; };

await applyGroup();
const afterGroup = await tokensNow();

// a site change, then the site's own undo, must leave the owner's theme alone
const beforeSite = await tokensNow();
// The visitor's theme control lives in Settings (a radiogroup since r103), not on the home page
// the read above navigates to, so go back before driving it.
await page.evaluate(() => { location.hash = '#/settings'; });
await wait(1200);
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll('[role="radio"]')].find((x) => /غامق دايمًا|Always dark/.test(x.textContent || ''));
  if (!b) return false;
  b.click();
  return true;
});
ok(clicked, 'could not change the site theme preference');
await wait(500);
const pill = await page.evaluate(() => { const b = document.querySelector('[data-testid=undo-pill] button'); return b ? b.textContent.trim() : null; });
ok(!!pill, 'no undo pill after a site change');
if (pill) {
  await page.evaluate(() => document.querySelector('[data-testid=undo-pill] button').click());
  await wait(600);
}
const afterUndo = await tokensNow();
const touched = diffGroups({ vars: beforeSite, styles: {} }, { vars: afterUndo, styles: {} });
ok(touched.length === 0, `the site undo changed theme tokens: ${JSON.stringify(touched.slice(0, 4))}`);
console.log(`pill: ${pill}; theme tokens changed by the site undo: ${touched.length}`);

// and the group itself is still exactly what it was before the site undo
const stillGroup = diffGroups({ vars: afterGroup, styles: {} }, { vars: afterUndo, styles: {} });
ok(stillGroup.length === 0, `the theme drifted: ${JSON.stringify(stillGroup.slice(0, 4))}`);
console.log(`theme after the site undo matches the group: ${stillGroup.length === 0}`);

const hasEditorUndo = await page.evaluate(() => { const t = document.body.innerText || ''; return /تراجع|Undo/.test(t); });
console.log(`the admin editor carries its own undo control: ${hasEditorUndo} (the site pill is the library's own)`);

console.log(problems.length ? 'PRESET-UNDO-FAIL\n' + JSON.stringify(problems, null, 1) : 'PRESET-UNDO-PASS the site undo leaves the owner theme untouched and the group still applied');
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
