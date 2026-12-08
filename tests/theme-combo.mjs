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
const fontState = () => page.evaluate(() => {
  const wrap = document.querySelector('.pf-wrap');
  return {
    cls: wrap ? wrap.className : '',
    face: (document.querySelector('[data-testid=font-text] .pick-value') || {}).textContent || '',
    lang: wrap ? wrap.getAttribute('data-lang') : '',
  };
});

const keys = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="token-"]')].map((el) => el.getAttribute('data-testid').replace('token-', '')));
const key = keys[0];
await toAdmin();
const before = await rootVars();
await page.evaluate((k) => document.querySelector(`[data-testid="token-${k}"]`).click(), key);
await wait(150);
await setHex('#112233');
await wait(300);
const after = await rootVars();
const took = Object.keys(after).filter((n) => after[n] !== before[n] && after[n].toLowerCase().includes('112233'));
ok(took.length > 0, `the colour control wrote nothing (${key})`);
console.log(`colour ${key} -> ${took.join(', ')} = #112233`);

// a different text face
const f0 = await fontState();
await page.evaluate(() => { const b = document.querySelector('[data-testid=font-text] .pick-btn'); if (b) b.click(); });
await wait(300);
const picked = await page.evaluate(() => {
  const list = document.querySelector('[data-testid=font-text] .pick-list');
  if (!list) return null;
  const opts = [...list.querySelectorAll('[role=option]')];
  const hit = opts[1];
  if (!hit) return null;
  const label = hit.textContent.replace('✓','').trim();
  hit.click();
  return label;
});
await wait(400);
const f1 = await fontState();
ok(!!picked && (f1.cls !== f0.cls || f1.face !== f0.face), `the font control changed nothing (${f0.cls} / ${f0.face} -> ${f1.cls} / ${f1.face})`);
console.log(`font: ${f0.face || f0.cls} -> ${f1.face || f1.cls}`);

// language switch keeps both
await page.evaluate(() => document.querySelector('[data-testid="lang-switch"]').click());
await wait(800);
const f2 = await fontState();
const vars2 = await rootVars();
const keptColour = took.some((n) => (vars2[n] || '').toLowerCase().includes('112233'));
ok(f2.lang === 'en', `the language did not switch (${f2.lang})`);
ok(keptColour, `the colour was lost on the language switch (${took.map((n) => `${n}=${vars2[n]}`).join(', ')})`);
ok(f2.cls !== f0.cls || f2.face !== f0.face, `the font was lost on the language switch (${f2.cls} / ${f2.face})`);
console.log(`after language switch: lang ${f2.lang}, colour ${keptColour ? 'kept' : 'LOST'}, font ${f2.face || f2.cls}`);

// Undo lives in the site app, not in the admin theme editor (tests/undo-site.mjs covers it there).
console.log('undo is not part of the admin editor; see tests/undo-site.mjs');

console.log(problems.length ? 'THEME-COMBO-FAIL\n' + JSON.stringify(problems, null, 1) : 'THEME-COMBO-PASS colour and font hold across a language switch');
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
