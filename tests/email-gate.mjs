// Browser test for the email door, against the emulator build.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/email-gate.mjs"
//
// What it proves, in the order a visitor meets it: the address leads to choosing a password, the
// card says what happens next, a mismatch is refused in words, the account is created and the
// confirmation wall holds the person out, a resend counts down, pressing "I verified it" before
// the link is used says it is still not confirmed, and once the link is used the site opens.
// Then the same wall on a plain sign-in, and Firebase's own reset link.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4188;
const AUTH_EMU = '127.0.0.1:9399';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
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

process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_EMU;
admin.initializeApp({ projectId: 'eai-app' });

// The emulator keeps the verification links it "mailed", so the test can press the same one a
// person would press in their inbox. If a build of the emulator does not expose them, the account
// is confirmed through the admin API instead and the check says which path it took.
const confirmAddress = async (email) => {
  let how = 'link';
  try {
    const r = await fetch(`http://${AUTH_EMU}/emulator/v1/projects/eai-app/oobCodes`);
    const j = await r.json();
    const hit = (j.oobCodes || []).filter((c) => String(c.email).toLowerCase() === email.toLowerCase() && /VERIFY/i.test(String(c.requestType))).pop();
    if (!hit) throw new Error('no link was mailed');
    const u = await fetch(`http://${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-key`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ oobCode: hit.oobCode }),
    });
    if (!u.ok) throw new Error(`the link was refused: ${u.status}`);
  } catch (e) {
    how = `admin (${e.message})`;
    const u = await admin.auth().getUserByEmail(email);
    await admin.auth().updateUser(u.uid, { emailVerified: true });
  }
  return how;
};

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
const setInput = (p, sel, value, index = 0) => p.evaluate((s, v, i) => {
  const el = document.querySelectorAll(s)[i];
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  el.focus(); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
}, sel, value, index);
const clickSubmit = (p) => p.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
const chooseTab = (p, which) => p.evaluate((w) => {
  const re = w === 'up' ? /^(حساب جديد|Sign up|Create account)$/i : /^(تسجيل الدخول|Sign in)$/i;
  const t = [...document.querySelectorAll('[role=tab],button')].find((x) => re.test((x.textContent || '').trim()));
  if (t) t.click();
}, which);
const text = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((x) => (x.textContent || '').trim()).join(' | '), sel);
const PW = 'Str0ngPass!1';

// 1. the address leads to the password screen, and the card says what happens after the button
await check('signup: the address leads to choosing a password, and the card says what happens next', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', 'first@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  const pw = await p.$$('form.auth-form input[type=password]');
  assert(pw.length === 2, `the password screen asks ${pw.length} times, expected twice`);
  const next = await text(p, '[data-testid=signup-next]');
  assert(/رابط تأكيد/.test(next) && /تاني/.test(next), `the card does not say what happens next: ${next}`);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `the password screen overflows 390 by ${overflow}px`);
  await p.screenshot({ path: '/tmp/email-setpw-ar-390.png' });
  await p.close();
});

// 2. a mismatch is refused in words, not by a dead button
await check('signup: a mismatch is refused in words', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', 'first@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await setInput(p, 'form.auth-form input[type=password]', 'Str0ngPass!2', 1);
  await clickSubmit(p);
  await wait(600);
  const t = await text(p, 'form.auth-form [role=alert], form.auth-form .notice');
  assert(/مش زي بعض/.test(t), `the mismatch message is missing: ${t}`);
  await p.close();
});

// 3. the account is created and the confirmation wall holds the person, with a resend countdown
await check('signup: the account is created and the wall asks for the confirmation link', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', 'second@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await setInput(p, 'form.auth-form input[type=password]', PW, 1);
  await clickSubmit(p);
  await p.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  const state = await p.evaluate(() => {
    const wall = document.querySelector('[data-testid=verify-wall]');
    const btn = [...wall.querySelectorAll('button')].find((b) => /ابعت الرابط تاني/.test(b.textContent || ''));
    return { mail: (wall.querySelector('.verify-mail')?.textContent || '').trim(), resend: (btn?.textContent || '').trim(), disabled: btn?.disabled, wall: (wall.textContent || '').replace(/\s+/g, ' ').slice(0, 200) };
  });
  assert(state.mail === 'second@example.com', `the wall does not name the address: ${state.mail}`);
  assert(/\d/.test(state.resend) && state.disabled === true, `the resend does not count down: ${JSON.stringify(state)}`);
  assert(/رابط|البريد/.test(state.wall), `the wall does not say what to do: ${state.wall}`);
  await p.screenshot({ path: '/tmp/email-wall-ar-390.png' });
  await p.close();
});

// 4. pressing "I verified it" before the link is used says it is still not confirmed
await check('verify: before the link is used the site stays locked and says so', async () => {
  const p = await newPage('ar', 390);
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', 'third@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await setInput(p, 'form.auth-form input[type=password]', PW, 1);
  await clickSubmit(p);
  await p.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-testid=verify-wall] button')].find((x) => /أكدت/.test(x.textContent || '')); if (b) b.click(); });
  await wait(2500);
  const gate = await p.$('[data-testid=login-gate]');
  const t = await text(p, '[data-testid=verify-wall] .notice');
  assert(!!gate, 'the site opened before the address was confirmed');
  assert(/لسه ما اتأكدش/.test(t), `the still-unconfirmed message is missing: ${t}`);
  await p.close();
});

// 5. once the link is used the site opens
await check('verify: after the link is used the person lands inside the site', async () => {
  const p = await newPage('ar', 390);
  const email = 'fourth@example.com';
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', email);
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await setInput(p, 'form.auth-form input[type=password]', PW, 1);
  await clickSubmit(p);
  await p.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  const how = await confirmAddress(email);
  console.log(`      (the address was confirmed through the ${how} path)`);
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-testid=verify-wall] button')].find((x) => /أكدت/.test(x.textContent || '')); if (b) b.click(); });
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  await p.screenshot({ path: '/tmp/email-in-ar-390.png' });
  await p.close();
});

// 6. an unconfirmed sign-in is held on the wall, and the same address gets in once confirmed
await check('sign-in: an unconfirmed address is held on the wall, then gets in', async () => {
  const p = await newPage('ar', 320);
  const email = 'fifth@example.com';
  await chooseTab(p, 'up');
  await setInput(p, 'input[type=email]', email);
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await setInput(p, 'form.auth-form input[type=password]', PW, 1);
  await clickSubmit(p);
  await p.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  // out of the wall, then back in with the same password
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-testid=verify-wall] button')].find((x) => /اخرج|Sign out/.test(x.textContent || '')); if (b) b.click(); });
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  // The wall's sign-out lands on the create tab, which is the door the person came through.
  await chooseTab(p, 'in');
  await setInput(p, 'input[type=email]', email);
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await setInput(p, 'form.auth-form input[type=password]', PW, 0);
  await clickSubmit(p);
  await p.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `the wall overflows 320 by ${overflow}px`);
  await confirmAddress(email);
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-testid=verify-wall] button')].find((x) => /أكدت/.test(x.textContent || '')); if (b) b.click(); });
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  await p.close();
});

// 7. the forgotten-password link is Firebase's own reset mail, with a countdown
await check('reset: the forgotten-password link mails a reset and counts down', async () => {
  const p = await newPage('en', 320);
  await setInput(p, 'input[type=email]', 'fifth@example.com');
  await clickSubmit(p);
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  const btn = await p.$('[data-testid=forgot-password]');
  assert(!!btn, 'the forgotten-password link is missing');
  await btn.click();
  await p.waitForFunction(() => /reset link/i.test(document.body.innerText), { timeout: 20000 });
  const state = await p.evaluate(() => {
    const b = document.querySelector('[data-testid=forgot-password]');
    return { label: (b?.textContent || '').trim(), disabled: b?.disabled };
  });
  assert(/\d/.test(state.label) && state.disabled === true, `the reset link does not count down: ${JSON.stringify(state)}`);
  await p.screenshot({ path: '/tmp/email-reset-en-320.png' });
  await p.close();
});

await browser.close();
server.close();
console.log(`\n${passed}/${passed + fails.length} passed`);
if (fails.length) { console.log('failed: ' + fails.join('; ')); process.exit(1); }
