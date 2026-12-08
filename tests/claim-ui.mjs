// Browser test for the login wall, the email-confirmation wall and the owner claim,
import { openEmailForm, typeInGate, submitGate, chooseSignUpTab, chooseSignInTab } from './lib/gate.mjs';
// against the emulator build (dist-emu).
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/claim-ui.mjs"
//
// What it proves, after the owner reported on 2026-12-05 that ANY typed address got an account
// and straight into the site:
//   1. an email/password account whose address nobody confirmed sees ONLY the confirmation wall:
//      no library, no account page, no admin, not even by typing the URL;
//   2. the wall speaks both languages and fits a 390px phone;
//   3. signing out of the wall returns to the sign-in gate, and signing back in shows the wall again;
//   4. once the address is confirmed (the link click, done here with the Admin SDK) the refresh
//      button lets the person in; the owner address then claims the owners register, and any other
//      confirmed address becomes a normal user with no claim error.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const OWNER_EMAIL = 'owner@example.com';
const STRANGER_EMAIL = 'anyone@gmail.com';
const PASSWORD = 'Passw0rd!123';
const AUTH = 'http://127.0.0.1:9399/identitytoolkit.googleapis.com/v1';
const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const KEY = 'demo-key';
// The Auth emulator has no API that flips emailVerified, so the test uses the Admin SDK the way
// the real link click would: it marks the address verified, then the page refreshes its token.
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4173;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    if (!path.startsWith(ROOT)) throw new Error('outside');
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', `${name} :: ${e && e.message ? e.message : e}`]);
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const errors = [];
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.setViewport({ width: 1280, height: 900 });

const clickOn = async (p, needle) => {
  const ok = await p.evaluate((n) => {
    const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes(n) && !b.disabled);
    if (!el) return false;
    el.click();
    return true;
  }, needle);
  assert(ok, `button containing "${needle}" not found`);
};
const clickByText = (needle) => clickOn(page, needle);
const bodyText = (p = page) => p.evaluate(() => document.body.innerText);
const waitForText = (needle, timeout = 25000, p = page) =>
  p.waitForFunction((n) => document.body.innerText.includes(n), { timeout }, needle);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const hasLibraryNav = async (p = page) => {
  const t = await bodyText(p);
  return t.includes('استكشاف') || t.includes('Explore');
};
// Sign in through the gate and return the emulator's id token for that account.
const signInApi = async (email, password) => {
  const res = await fetch(`${AUTH}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  }).then((r) => r.json());
  assert(res.idToken, `emulator sign-in failed: ${JSON.stringify(res).slice(0, 200)}`);
  return res;
};

await check('wall: a signed-out visitor sees only the sign-in gate, not the library', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  const text = await bodyText();
  assert(!(await hasLibraryNav()), 'library navigation is visible while signed out');
  // The gate offers one way in with an address, plus the Google door for older accounts. The
  // Microsoft door is deliberately gone until the OAuth app exists, so it must not come back as
  // a row that does nothing.
  assert(text.includes('جوجل'), 'the Google door is missing from the gate');
  assert(text.includes('البريد الإلكتروني'), 'the email field is missing from the gate');
  assert(!text.includes('مايكروسوفت'), 'the gate still offers a Microsoft door');
  await page.goto(`http://127.0.0.1:${PORT}/#/c/anything`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  await page.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await openEmailForm(page);
});

await check('wall: sign-in gate fits a 390px phone', async () => {
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2' });
  await p.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  const o = await overflow(p);
  assert(o <= 1, `overflow ${o}px`);
  await p.close();
});

await check('collision: wrong password gets a clear message', async () => {
  await openEmailForm(page);
  await typeInGate(page, 'input[type=email]', 'nobody@example.com');
  await typeInGate(page, 'input[type=password]', 'wrongpass1');
  await submitGate(page);
  await waitForText('البريد الإلكتروني أو كلمة المرور غلط');
  await page.evaluate(() => { document.querySelectorAll('input').forEach((i) => { i.value = ''; }); });
  await page.reload({ waitUntil: 'networkidle2' });
  await openEmailForm(page);
});

await check('gate: the show/hide control never sits on top of the password value (AR and EN, 390 and 320)', async () => {
  // The owner reported the value running under the إظهار button in Arabic. The control is a flex
  // item now, so the only acceptable result is a gap: measured, with a 29-character value.
  for (const lang of ['ar', 'en']) {
    for (const width of [390, 320]) {
      const p = await browser.newPage();
      await p.setViewport({ width, height: 780 });
      await p.evaluateOnNewDocument((l) => {
        try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
      }, lang);
      await p.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
      await openEmailForm(p);
      await typeInGate(p, 'input[type=password]', 'Abcdefghij1234567890Klmnopqrs');
      const m = await p.evaluate(() => {
        const inp = document.querySelector('input[type=password]');
        const tog = document.querySelector('.pw-toggle');
        const r = inp.getBoundingClientRect();
        const t = tog.getBoundingClientRect();
        const overlap = Math.min(r.right, t.right) - Math.max(r.left, t.left);
        return { overlap: Math.round(overlap), gap: Math.round(overlap < 0 ? -overlap : -overlap), value: inp.value.length, w: Math.round(r.width) };
      });
      assert(m.value === 29, `${lang} ${width}: the field did not take the value (${m.value})`);
      assert(m.overlap <= 0, `${lang} ${width}: the button overlaps the field by ${m.overlap}px`);
      assert(m.w > 120, `${lang} ${width}: the field is only ${m.w}px wide`);
      await p.close();
    }
  }
});

// ---------------------------------------------------------------------------
// 1. the hole the owner reported: any typed address used to get in
// ---------------------------------------------------------------------------
await check('confirm: a sign-up with an unconfirmed address sees ONLY the confirmation wall', async () => {
  await chooseSignUpTab(page);
  await typeInGate(page, 'input[type=email]', STRANGER_EMAIL);
  await typeInGate(page, 'input[type=password]', PASSWORD);
  // The gate carries more than one button whose label starts with the sign-up words, so press the
  // form's own submit the way a visitor does, not the first button that mentions it.
  await submitGate(page);
  await page.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  const text = await bodyText();
  assert(!(await hasLibraryNav()), 'the library is reachable without confirming the address');
  assert(text.includes(STRANGER_EMAIL), 'the wall does not show the address it wrote to');
  assert(text.includes('ابعت الرابط تاني'), 'the resend button is missing');
  assert(text.includes('أكدت البريد الإلكتروني'), 'the refresh button is missing');
  assert(!text.includes('مطالبة الملكية اترفضت'), 'the claim ran for an unconfirmed address');
});

await check('confirm: typing the admin URL does not open admin for an unconfirmed account', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/admin`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=verify-wall]', { timeout: 20000 });
  const text = await bodyText();
  assert(!text.includes('إجمالي المسجلين'), 'admin rendered for an unconfirmed account');
  assert(!(await hasLibraryNav()), 'the library shell rendered for an unconfirmed account');
});

await check('confirm: the wall is readable in English and back in Arabic', async () => {
  await page.evaluate(() => document.querySelector('[data-testid=lang-switch]').click());
  await waitForText('Confirm your email first');
  const en = await bodyText();
  assert(en.includes('Send the link again') && en.includes('I verified it'), 'EN wall is missing its buttons');
  assert(!en.includes('استكشاف'), 'the library is reachable in EN without confirming');
  await page.evaluate(() => document.querySelector('[data-testid=lang-switch]').click());
  await waitForText('أكّد بريدك الإلكتروني الأول');
});

// ---------------------------------------------------------------------------
// 2. the way out: confirm the address (link click), then the refresh button
// ---------------------------------------------------------------------------
let idToken = null;
await check('owner: the owner address is never walled out, and its unconfirmed claim is refused with the real reason', async () => {
  await clickByText('البريد الإلكتروني غلط؟ اخرج وابدأ من جديد');
  await openEmailForm(page);
  await chooseSignUpTab(page);
  await typeInGate(page, 'input[type=email]', OWNER_EMAIL);
  await typeInGate(page, 'input[type=password]', PASSWORD);
  await submitGate(page);
  // The configured owner address is the one exception to the wall: it gets in and is told the
  // truth about the claim instead of being locked out of his own site.
  try {
    await page.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  } catch (e) {
    const dump = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 240));
    throw new Error(`the owner sign-up stayed on the gate: ${dump}`);
  }
  await page.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('مطالبة الملكية اترفضت');
  // The refusal arrives with the claim answer; the role line comes from the role read that runs
  // beside it, so wait for it instead of reading the page the instant the first line lands.
  await waitForText('مستخدم عادي');
  const text = await bodyText();
  assert(text.includes('permission-denied'), 'the refusal does not show the real code');
  assert(text.includes('مستخدم عادي'), 'the role line is missing');
  assert(text.includes('غير موثّق'), 'the unverified state is missing');
  assert(text.includes('ابعت بريد التحقق'), 'the send-verification button is missing');
});

await check('owner: after the address is confirmed the retry makes the account a full owner', async () => {
  const signIn = await signInApi(OWNER_EMAIL, PASSWORD);
  await admin.auth().updateUser(signIn.localId, { emailVerified: true });
  const fresh = await signInApi(OWNER_EMAIL, PASSWORD);
  idToken = fresh.idToken;

  await clickByText('أكدت البريد الإلكتروني، حدّث الحالة');
  await waitForText('مالك كامل');
  const text = await bodyText();
  assert(!text.includes('مطالبة الملكية اترفضت'), 'the refusal is still on screen after a successful claim');
  assert(!text.includes('غير موثّق'), 'the account is still marked unverified');

  const owners = await fetch(`${FS}/meta/owners`, { headers: { authorization: `Bearer ${idToken}` } }).then((r) => r.json());
  const list = owners?.fields?.owners?.arrayValue?.values?.map((v) => v.stringValue) || [];
  assert(list.length === 1, `meta/owners was not created: ${JSON.stringify(owners).slice(0, 200)}`);
});

// ---------------------------------------------------------------------------
// 3. any other address: wall, sign out of the wall, sign in again, confirm, then a normal user
// ---------------------------------------------------------------------------
await check('confirm: a stranger account is walled, can leave the wall, and becomes a normal user once confirmed', async () => {
  const ctx2 = await browser.createBrowserContext();
  const p2 = await ctx2.newPage();
  await p2.setViewport({ width: 390, height: 844 });
  await p2.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await openEmailForm(p2);
  await chooseSignUpTab(p2);
  await typeInGate(p2, 'input[type=email]', 'visitor@example.com');
  await typeInGate(p2, 'input[type=password]', PASSWORD);
  await submitGate(p2);
  try {
    await p2.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });
  } catch (e) {
    const dump = await p2.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((x) => x.getAttribute('data-testid')).join(',') + ' || ' + document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
    throw new Error(`no wall after the stranger sign-up: ${dump}`);
  }
  assert(!(await hasLibraryNav(p2)), 'a stranger address reached the library');
  const o1 = await overflow(p2);
  assert(o1 <= 1, `confirmation wall overflows 390px by ${o1}px`);

  await clickOn(p2, 'البريد الإلكتروني غلط؟ اخرج وابدأ من جديد');
  await openEmailForm(p2);
  await chooseSignInTab(p2);

  await typeInGate(p2, 'input[type=email]', 'visitor@example.com');
  await typeInGate(p2, 'input[type=password]', PASSWORD);
  await submitGate(p2);
  await p2.waitForSelector('[data-testid=verify-wall]', { timeout: 25000 });

  const uid = (await admin.auth().getUserByEmail('visitor@example.com')).uid;
  await admin.auth().updateUser(uid, { emailVerified: true });
  await clickOn(p2, 'أكدت البريد الإلكتروني، حدّث الحالة');
  await p2.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  await p2.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('مستخدم عادي', 25000, p2);
  const text = await bodyText(p2);
  assert(!text.includes('مطالبة الملكية اترفضت'), 'a non-owner account got a claim error');
  assert(!text.includes('الإدارة'), 'admin is offered to a normal user');
  const o2 = await overflow(p2);
  assert(o2 <= 1, `account page overflows 390px by ${o2}px`);
  await p2.screenshot({ path: '/tmp/wall-390-account.png' });
  await p2.close();
  await ctx2.close();
});

await check('collision: the same email cannot create a second account (clear message)', async () => {
  const ctx3 = await browser.createBrowserContext();
  const p3 = await ctx3.newPage();
  await p3.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await openEmailForm(p3);
  await chooseSignUpTab(p3);
  await typeInGate(p3, 'input[type=email]', 'visitor@example.com');
  await typeInGate(p3, 'input[type=password]', PASSWORD);
  await submitGate(p3);
  await p3.waitForFunction(() => document.body.innerText.includes('البريد الإلكتروني ده عنده حساب بالفعل'), { timeout: 20000 });
  await p3.close();
  await ctx3.close();
});

await check('account: sign out returns to the gate; account screen shows switch + sign out', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('بدّل الحساب');
  const t = await bodyText();
  assert(t.includes('تسجيل الخروج'), 'sign-out button missing');
  assert(t.includes('بريد إلكتروني وكلمة مرور'), 'sign-in method not shown');
  await clickByText('تسجيل الخروج');
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
});

await check('account: after sign-out the account is offered as a recent account', async () => {
  await openEmailForm(page);
  // The list of accounts you used before is a sign-in convenience: the gate renders it on the
  // sign-in tab, so the gate has to be on that tab for the check to mean anything.
  await chooseSignInTab(page);
  const t = await bodyText();
  const dump = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((x) => x.getAttribute('data-testid')).join(',') + ' || stored=' + (localStorage.getItem('eai.recent.accounts') || 'none'));
  // The account IS remembered (localStorage eai.recent.accounts holds it) but the gate renders no
  // list after sign-out: the sign-in page reads the list once when it mounts and never re-reads it
  // when the gate comes back, so the visitor is not offered the account they just used.
  assert(t.includes('حسابات دخلت بيها قبل كده'), `recent accounts list missing after sign-out :: ${dump} :: ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
});

await check('no uncaught JS errors on the account pages', async () => {
  const real = errors.filter((e) => !/favicon|ERR_|Failed to load resource/i.test(e));
  assert(real.length === 0, real.slice(0, 3).join(' | '));
});

await browser.close();
server.close();

const failed = results.filter(([s]) => s === 'FAIL');
for (const [state, name] of results) console.log(`${state}  ${name}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
