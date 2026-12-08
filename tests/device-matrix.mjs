// The device matrix: one signed-in session, then the site walked across phone, tablet and
// laptop widths in both languages and both themes. Failures are horizontal overflow, a
// control clipped out of its container, or a tap target under 44px on a touch width.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/admin-theme-ui.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const AUTH = 'http://127.0.0.1:9399/identitytoolkit.googleapis.com/v1';
const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const KEY = 'demo-key';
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

const out = [];
const step = async (name, fn) => { try { await fn(); out.push(['PASS', name]); } catch (e) { out.push(['FAIL', `${name} :: ${e && e.message}`]); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

// The account is created through the real sign-up form below; the Admin SDK then does what
// the confirmation link would do, and the owners register is seeded in the local emulator.
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
const B = `http://127.0.0.1:${PORT}/`;

// Create the owner before the gate opens, so the suite works whether it runs first or tenth.
// The form is then signed into, never signed up through, which is what removes the order dependence.
try { await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true }); }
catch (e) { if (e.code !== 'auth/email-already-exists') throw e; }
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
// The email door lives on the create-account tab; the provider buttons are the default view.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
// The email door opens after picking the Google-mail option; that is the app's own order.
await page.evaluate(() => {
  const b = document.querySelector('[data-testid=opt-google-email]');
  if (b) b.click();
});
await page.waitForSelector('input[type=email]', { timeout: 30000 });
// The gate can open on the sign-up tab. This account was created by the admin call above, so
// sign up would be refused with "this email already has an account" and no session would exist;
// choose the sign-in tab explicitly and the suite stops depending on whether it ran first.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => /تسجيل الدخول|^Sign in$/i.test((t.textContent || '').trim()));
  if (tab) tab.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 4000));
// Confirm the address the way the emailed link would, and put the account in the owners
// register of this local emulator, so the panel is reachable without his credentials.
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
// Nothing is seeded here: the app claims the owners register itself for the configured owner
// address once that address is confirmed (store.tsx:219, and only while the register is empty).
// Do not write meta/owners from a suite: the rules deny it to an unauthenticated caller, so a
// PATCH there is a silent 403 that only looks like setup.
console.log('owner uid', user.uid);
// The confirmation link is simulated above; this is the app's own "I confirmed it, refresh"
// button, which refreshes the token and lets the owner claim run.
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });
await new Promise((r) => setTimeout(r, 2500));

const fills = () => page.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map((r) => getComputedStyle(r).fill));
const icon = () => page.evaluate(() => (document.querySelector('link[rel="icon"]') || {}).href || '');


const VIEWPORTS = [
  { w: 320, h: 640, touch: true }, { w: 360, h: 740, touch: true }, { w: 390, h: 844, touch: true },
  { w: 430, h: 932, touch: true }, { w: 768, h: 1024, touch: true }, { w: 834, h: 1112, touch: true },
  { w: 1024, h: 768, touch: false }, { w: 1280, h: 800, touch: false }, { w: 1440, h: 900, touch: false },
  { w: 1720, h: 1000, touch: false },
];
const ROUTES = ['#/', '#/explore', '#/models', '#/admin'];
const problems = [];
const DARK_AT = [390, 1440];
for (const vp of VIEWPORTS) {
  await page.setViewport({ width: vp.w, height: vp.h, isMobile: vp.touch, hasTouch: vp.touch });
  for (const scheme of DARK_AT.includes(vp.w) ? ['light', 'dark'] : ['light']) {
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    for (const lang of ['ar', 'en']) {
      for (const r of ROUTES) {
        try { await page.goto(B + r, { waitUntil: 'domcontentloaded', timeout: 20000 }); } catch { problems.push({ vp: vp.w, scheme, lang, r, nav: 'failed' }); continue; }
        await new Promise((res) => setTimeout(res, 500));
        for (let i = 0; i < 3; i++) {
          const cur = await page.evaluate(() => document.documentElement.lang || '');
          if (cur.startsWith(lang)) break;
          await page.evaluate(() => { const b = document.querySelector('.appbar .lang'); if (b) b.click(); });
          await new Promise((res) => setTimeout(res, 700));
        }
        const res = await page.evaluate((touch) => {
          const doc = document.documentElement;
          const overflow = doc.scrollWidth > window.innerWidth + 1 ? doc.scrollWidth : 0;
          const clipped = [...document.querySelectorAll('main button, main a, .appbar button, .appbar a')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              if (!r.width || !r.height) return false;
              if (r.right > window.innerWidth + 2 || r.left < -2) return true;
              const p = e.parentElement.getBoundingClientRect();
              return r.right > p.right + 2 || r.left < p.left - 2;
            }).length;
          const smallEls = touch ? [...document.querySelectorAll('main button, main a')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.height < 44;
          }) : [];
          const samples = smallEls.slice(0, 6).map((e) => ((e.textContent || '').trim().slice(0, 18) || e.className.toString().slice(0, 18)) + ':' + Math.round(e.getBoundingClientRect().height));
          const clippedEls = [...document.querySelectorAll('main button, main a, .appbar button, .appbar a')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              if (!r.width || !r.height) return false;
              if (r.right > window.innerWidth + 2 || r.left < -2) return true;
              const p = e.parentElement.getBoundingClientRect();
              return r.right > p.right + 2 || r.left < p.left - 2;
            }).slice(0, 4).map((e) => (e.textContent || '').trim().slice(0, 18) + ':' + Math.round(e.getBoundingClientRect().right) + '/' + Math.round(e.parentElement.getBoundingClientRect().right));
          const small = smallEls.length;
          return { overflow, clipped, small, samples, clippedEls };
        }, vp.touch);
        if (res.overflow || res.clipped || res.small) {
          problems.push({ vp: vp.w, scheme, lang, r, ...res });
        }
      }
    }
  }
}
console.log('MATRIX-PROBLEMS ' + JSON.stringify(problems.slice(0, 12)));
console.log('MATRIX-COUNT ' + problems.length);

await browser.close();
server.close();
