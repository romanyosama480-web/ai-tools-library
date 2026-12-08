// Every toast control must move the toast, and its reset must put it back. Runs against the
// emulator build as the owner, driving the real Admin controls, then measuring the real toast
// on the real page after a real change. A control that changes nothing fails the run.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/toast-controls.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const PORT = 4177;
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

// The owner account, confirmed, so the claim runs and Admin opens.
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
const goto = (hash) => page.goto(`http://127.0.0.1:${PORT}/${hash}`, { waitUntil: 'networkidle2', timeout: 60000 });

// ---- sign in as the owner, once ----
await goto('#/');
await page.waitForSelector('[data-testid=login-gate]', { timeout: 40000 });
// The gate offers the email route as its own row; it opens the address and password fields.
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

// ---- one measurement of the real toast, raised by a real change ----
const toast = async () => {
  await page.evaluate(() => { location.hash = '#/explore'; });
  await wait(1200);
  const raised = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /أضف لقائمتي|Add to my list/.test(x.textContent || ''));
    if (!b) return false;
    b.click();
    return true;
  });
  if (!raised) return null;
  await page.waitForFunction(() => !!document.querySelector('.pf-undo'), { timeout: 8000 }).catch(() => undefined);
  await wait(250);
  const m = await page.evaluate(() => {
    const t = document.querySelector('.pf-undo');
    const b = t && t.querySelector('button');
    if (!t || !b) return null;
    const cs = getComputedStyle(t);
    const bs = getComputedStyle(b);
    return {
      bg: cs.backgroundColor, fg: bs.color, edge: cs.borderTopColor,
      radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, alpha: cs.opacity,
      size: bs.fontSize, family: bs.fontFamily.split(',')[0].replace(/"/g, ''),
    };
  });
  await wait(400);
  return m;
};
const toAdmin = async () => {
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
  await page.evaluate(() => document.querySelector('[data-testid=theme-editor]').scrollIntoView());
  await wait(400);
};
const press = async (testId, k) => {
  await toAdmin();
  const found = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid=${id}]`);
    if (!el) return false;
    el.focus();
    return true;
  }, testId);
  ok(found, `control ${testId} is not on the page`);
  if (!found) return;
  await page.keyboard.press(k);
  await wait(350);
};
const clickTest = async (testId) => {
  const done = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid=${id}]`);
    if (!el) return false;
    el.click();
    return true;
  }, testId);
  ok(done, `${testId} is not on the page`);
  await wait(350);
  return done;
};

await toAdmin();
ok(await page.evaluate(() => !!document.querySelector('[data-testid=toast-controls]')), 'the toast controls block is missing from Admin → Look');

const base = await toast();
ok(!!base, 'the toast never appeared, so nothing could be measured');
console.log('BASE ' + JSON.stringify(base));

const cases = [
  { name: 'corners', move: () => press('toast-radius', 'End'), read: (m) => m.radius, reset: async () => { await toAdmin(); await clickTest('toast-radius-reset'); } },
  { name: 'text size', move: () => press('toast-size', 'End'), read: (m) => m.size, reset: async () => { await toAdmin(); await clickTest('toast-size-reset'); } },
  { name: 'shadow', move: () => press('toast-shadow', 'End'), read: (m) => m.shadow, reset: async () => { await toAdmin(); await clickTest('toast-shadow-reset'); } },
  { name: 'opacity', move: () => press('toast-opacity', 'Home'), read: (m) => m.alpha, reset: async () => { await toAdmin(); await clickTest('toast-opacity-reset'); } },
  {
    name: 'surface colour',
    move: async () => { await toAdmin(); await clickTest('token-undoBg'); await clickTest('sw-green-700'); },
    read: (m) => m.bg,
    reset: async () => { await toAdmin(); await clickTest('token-undoBg'); await clickTest('toast-color-reset'); },
  },
  {
    name: 'text colour',
    move: async () => { await toAdmin(); await clickTest('token-undoFg'); await clickTest('sw-blue-900'); },
    read: (m) => m.fg,
    reset: async () => { await toAdmin(); await clickTest('token-undoFg'); await clickTest('toast-color-reset'); },
  },
  {
    name: 'edge colour',
    move: async () => { await toAdmin(); await clickTest('token-undoEdge'); await clickTest('sw-red-700'); },
    read: (m) => m.edge,
    reset: async () => { await toAdmin(); await clickTest('token-undoEdge'); await clickTest('toast-color-reset'); },
  },
  {
    name: 'font',
    move: async () => {
      await toAdmin();
      await page.evaluate(() => { const el = document.querySelector('[data-testid=toast-font] .pick-btn'); if (el) el.click(); });
      await wait(300);
      const picked = await page.evaluate(() => {
        const li = [...document.querySelectorAll('[data-testid=toast-font] li[role=option]')].find((x) => /System|خط النظام/.test(x.textContent || ''));
        if (!li) return false;
        li.click();
        return true;
      });
      ok(picked, 'the toast font list did not offer the system face');
      await wait(350);
    },
    read: (m) => m.family,
    reset: async () => {
      await toAdmin();
      await page.evaluate(() => { const el = document.querySelector('[data-testid=toast-font] .pick-btn'); if (el) el.click(); });
      await wait(300);
      await page.evaluate(() => { const li = [...document.querySelectorAll('[data-testid=toast-font] li[role=option]')][0]; if (li) li.click(); });
      await wait(350);
    },
  },
];

for (const c of cases) {
  await c.move();
  const moved = await toast();
  const before = base ? c.read(base) : null;
  const after = moved ? c.read(moved) : null;
  console.log(`${c.name.toUpperCase()} ${JSON.stringify({ before, after })}`);
  ok(!!moved, `the toast did not appear after moving ${c.name}`);
  ok(after !== before, `the ${c.name} control changed nothing (still ${before})`);
  await c.reset();
  const back = await toast();
  const restored = back ? c.read(back) : null;
  console.log(`${c.name.toUpperCase()}-RESET ${JSON.stringify({ restored, base: before })}`);
  ok(restored === before, `the ${c.name} reset did not put it back (${restored} instead of ${before})`);
}

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'TOAST-CONTROLS-FAIL ' + JSON.stringify(problems, null, 1) : 'TOAST-CONTROLS-PASS');
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
