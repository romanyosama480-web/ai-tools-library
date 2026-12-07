// Per-page colours: a colour set for one page shows on that page and nowhere else, the
// page it was set on keeps it across a route change, and Clear puts the page back on the
// site colour. Nothing here touches the site tokens: at rest every page carries the same one.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/page-colors.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4176;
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
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };

// ---------- one owner session ----------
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

// Hash navigation, not a reload: one page app, and the route is what decides which page's
// colours are in force.
const hashTo = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await wait(350); };
const openEditor = async () => {
  await hashTo('#/admin');
  await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
  if (!(await page.evaluate(() => !!document.querySelector('[data-testid=token-brand]')))) {
    await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  }
  await page.waitForSelector('[data-testid=token-brand]', { timeout: 40000 });
  await wait(300);
};
// The colour in force right now, read off the root the theme writes to.
const brand = () => page.evaluate(() => {
  const root = document.documentElement;
  return {
    page: root.dataset.page || '',
    inline: (root.style.getPropertyValue('--t-brand') || '').trim(),
    used: getComputedStyle(root).getPropertyValue('--t-brand').trim(),
  };
});
const brandOn = async (where) => { await hashTo('#/' + where); return brand(); };
const gotoPage = async (where) => {
  await hashTo('#/' + where);
  const sel = where === 'explore' ? '.lib-item' : where === 'news' ? '.field input, .news-card, .card' : '.pf-tag, .card';
  try { await page.waitForSelector(sel, { timeout: 20000 }); } catch { /* the route is what matters, not a card */ }
  await wait(350);
};


const state = async (tag) => {
  const d = await page.evaluate(() => ({
    page: document.documentElement.dataset.page,
    inline: document.documentElement.style.getPropertyValue('--t-brand').trim(),
    clearDisabled: (() => { const b = document.querySelector('[data-testid=page-colors-clear]'); return b ? b.disabled : 'absent'; })(),
  }));
  console.log('PROBE ' + tag + ' ' + JSON.stringify(d));
};
await gotoPage('explore');
await state('explore-before');
await openEditor();
await page.evaluate(() => document.querySelector('[data-testid=page-color-page]').click());
await wait(200);
await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
await wait(200);
await page.evaluate(() => document.querySelector('[data-testid=token-brand]').click());
await wait(300);
const sw = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="sw-"]')].map((el) => ({ id: el.getAttribute('data-testid'), bg: getComputedStyle(el).backgroundColor })));
const t = sw.find((x) => /-(600|700)$/.test(x.id)) || sw[0];
await page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`).click(), t.id);
await wait(400);
await state('after-pick-on-admin');
await hashTo('#/explore'); await wait(400); await state('explore-after-pick');
await openEditor(); await state('admin-again');
await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
await wait(300); await state('admin-explore-picked');
await page.evaluate(() => document.querySelector('[data-testid=page-colors-clear]').click());
await wait(600); await state('after-clear-on-admin');
await hashTo('#/explore'); await wait(400); await state('explore-after-clear');
await openEditor();
await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
await wait(300); await state('admin-explore-picked-again');
await browser.close(); server.close();
