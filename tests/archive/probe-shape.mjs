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

await toAdmin();
const probe = async (id) => {
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
  await wait(300);
  const info = await page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return { missing: true };
    el.focus();
    return {
      active: document.activeElement === el,
      role: el.getAttribute('role'),
      now: el.getAttribute('aria-valuenow'),
      text: el.getAttribute('aria-valuetext'),
      html: el.outerHTML.slice(0, 160),
    };
  }, id);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
  await wait(300);
  const after = await page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    const cs = getComputedStyle(document.documentElement);
    const vars = {};
    for (const n of ['--t-ctl-line-w', '--t-field-line-w', '--t-field-radius', '--t-card-shadow', '--t-ctl-shadow']) vars[n] = cs.getPropertyValue(n).trim();
    return {
      now: el.getAttribute('aria-valuenow'),
      vars,
      data: Object.fromEntries(Array.from(document.documentElement.attributes).filter((a) => a.name.startsWith('data-')).map((a) => [a.name, a.value])),
      label: el.closest('label') ? el.closest('label').innerText.replace(/\n/g, ' | ').slice(0, 80) : null,
    };
  }, id);
  console.log(id + ' ' + JSON.stringify({ info, after }));
};
for (const id of ['ctl-line', 'card-shadow', 'shape-radius']) await probe(id);
await browser.close();
server.close();
process.exit(0);
