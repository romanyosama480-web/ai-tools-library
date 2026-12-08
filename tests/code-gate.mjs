// Browser test for the code screens, against a build with the code path switched on.
//   npm run build:emulator-otp
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/code-gate.mjs"
//
// The gate asks for the address, sends a code, asks for the code, and only then asks for the
// site password. Until this suite existed, none of those screens was exercised by anything.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const ROOT = new URL('../dist-emu-otp/', import.meta.url).pathname;
const PORT = 4188;
const GOOD = '123456';
const EXPIRED = '999999';
const sent = [];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (url === '/api/otp/send') { sent.push('send'); json(200, { ok: true }); return; }
  if (url === '/api/otp/verify' || url === '/api/otp/signin') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch { /* empty */ }
    const code = String(body.code || '');
    if (code === EXPIRED) { json(400, { ok: false, error: 'expired' }); return; }
    if (code !== GOOD) { json(400, { ok: false, error: 'wrong' }); return; }
    if (url === '/api/otp/verify') { json(200, { ok: true }); return; }
    const email = String(body.email || '');
    let uid = '';
    try { uid = (await admin.auth().getUserByEmail(email)).uid; } catch { uid = (await admin.auth().createUser({ email, emailVerified: true })).uid; }
    const customToken = await admin.auth().createCustomToken(uid, { email, email_verified: true });
    json(200, { ok: true, customToken });
    return;
  }
  if (url.startsWith('/api/')) { json(200, { ok: true }); return; }
  try {
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const B = `http://127.0.0.1:${PORT}/`;
let passed = 0;
const fails = [];
const check = async (name, fn) => {
  try { await fn(); console.log(`PASS  ${name}`); passed += 1; }
  catch (e) { console.log(`FAIL  ${name} :: ${e.message}`); fails.push(name); }
};
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Each check gets its own browser context: the gate writes the step it reached to storage, so a
// shared profile would open the next check on the screen the last one stopped at.
const newPage = async (lang, width) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => {
    try {
      localStorage.clear();
      localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l }));
    } catch { /* ignore */ }
  }, lang);
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  return p;
};
const typeEmail = async (p, email) => p.evaluate((v) => {
  const el = document.querySelector('input[type=email]');
  const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  el.focus(); s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
}, email);
const clickSubmit = async (p) => p.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
const chooseTab = async (p, which) => p.evaluate((w) => {
  const re = w === 'up' ? /^(حساب جديد|Sign up|Create account)$/i : /^(تسجيل الدخول|Sign in)$/i;
  const t = [...document.querySelectorAll('[role=tab],button')].find((x) => re.test((x.textContent || '').trim()));
  if (t) t.click();
}, which);
const typeCode = async (p, code) => p.evaluate((v) => {
  const el = document.querySelector('form.auth-form input[inputmode=numeric]');
  const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  el.focus(); s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
}, code);
const alertText = (p) => p.evaluate(() => [...document.querySelectorAll('form.auth-form [role=alert], form.auth-form .notice')].map((x) => (x.textContent || '').trim()).join(' | '));

// 1. the code screen exists, and it says when a new code can be asked for
await check('code: the address sends a code and the code screen offers a resend with a countdown', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await typeEmail(p, 'newcomer@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[inputmode=numeric]', { timeout: 20000 });
  const state = await p.evaluate(() => {
    const btn = document.querySelector('[data-testid=otp-resend]');
    return { title: document.querySelector('#auth-title')?.textContent, resend: (btn?.textContent || '').trim(), disabled: btn?.disabled };
  });
  assert(/الرمز/.test(state.title || ''), `the code screen title is not the code title: ${state.title}`);
  assert(/\d/.test(state.resend) && state.disabled === true, `the resend does not show a countdown: ${JSON.stringify(state)}`);
  assert(sent.length >= 1, 'no code was requested');
  await p.screenshot({ path: '/tmp/code-ar-390.png' });
  await p.close();
});

// 2. a wrong code says so, and the message sits inside the form above the other ways
await check('code: a wrong code names the problem inside the form, above the other ways', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await typeEmail(p, 'newcomer@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[inputmode=numeric]', { timeout: 20000 });
  await typeCode(p, '000000');
  await clickSubmit(p);
  await wait(1200);
  const t = await alertText(p);
  assert(/الرمز غلط/.test(t), `the wrong-code message is missing: ${t}`);
  const where = await p.evaluate(() => {
    const n = document.querySelector('form.auth-form [role=alert], form.auth-form .notice');
    const other = document.querySelector('.gate-section');
    return { inside: !!n && !!n.closest('form.auth-form'), above: !!(n && other) && n.getBoundingClientRect().top < other.getBoundingClientRect().top };
  });
  assert(where.inside, 'the error is not inside the form');
  assert(where.above, 'the error is not above the other-ways section');
  await p.screenshot({ path: '/tmp/code-wrong-ar-390.png' });
  await p.close();
});

// 3. an expired code says so, in English too
await check('code: an expired code says it expired, in English', async () => {
  const p = await newPage('en', 320);
  await chooseTab(p, 'up');
  await typeEmail(p, 'newcomer@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[inputmode=numeric]', { timeout: 20000 });
  await typeCode(p, '999999');
  await clickSubmit(p);
  await wait(1200);
  const t = await alertText(p);
  assert(/expired/i.test(t), `the expired-code message is missing: ${t}`);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `the code screen overflows 320 by ${overflow}px`);
  await p.screenshot({ path: '/tmp/code-expired-en-320.png' });
  await p.close();
});

// 4. the right code leads to the site password, a mismatch is refused, and the account lands signed in
await check('password: a mismatch is refused, then the account is created and signed in', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await typeEmail(p, 'settler@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[inputmode=numeric]', { timeout: 20000 });
  await typeCode(p, GOOD);
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  const pwInputs = await p.$$('form.auth-form input[type=password]');
  assert(pwInputs.length === 2, `the password screen asks ${pwInputs.length} times, expected twice`);
  await p.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('form.auth-form input[type=password]')];
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    a.focus(); s.call(a, 'Str0ngPass!1'); a.dispatchEvent(new Event('input', { bubbles: true }));
    b.focus(); s.call(b, 'Str0ngPass!2'); b.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickSubmit(p);
  await wait(800);
  const t = await alertText(p);
  assert(/مش زي بعض/.test(t), `the mismatch message is missing: ${t}`);
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('form.auth-form input[type=password]')][1];
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    b.focus(); s.call(b, 'Str0ngPass!1'); b.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickSubmit(p);
  try {
    await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  } catch {
    const dump = await p.evaluate(() => ({
      text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
      alert: [...document.querySelectorAll('[role=alert], .notice')].map((x) => (x.textContent || '').trim()).join(' | '),
      wall: !!document.querySelector('[data-testid=verify-wall]'),
    }));
    throw new Error(`the account did not land signed in: ${JSON.stringify(dump)}`);
  }
  await p.screenshot({ path: '/tmp/code-created-ar-390.png' });
  await p.close();
});

// 5. signing in with that password at 320
await check('sign-in: the address and the site password get in at 320', async () => {
  const p = await newPage('ar', 320);
  await typeEmail(p, 'settler@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await p.evaluate(() => {
    const el = document.querySelector('form.auth-form input[type=password]');
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    el.focus(); s.call(el, 'Str0ngPass!1'); el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickSubmit(p);
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  await p.close();
});

await browser.close();
server.close();
console.log(`\n${passed}/${passed + fails.length} passed`);
if (fails.length) { console.log('failed: ' + fails.join('; ')); process.exit(1); }
