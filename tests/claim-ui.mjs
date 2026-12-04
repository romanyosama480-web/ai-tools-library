// Browser test for the account page, against the emulator build (dist-emu).
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/claim-ui.mjs"
//
// What it proves:
//   1. an unverified email/password owner account is refused the claim AND the page shows the
//      real error (code + reason) instead of quietly saying "normal user";
//   2. the refusal text exists in both languages (AR Egyptian and EN);
//   3. the verification email flow is offered, and after the email is verified the retry makes
//      the account a full owner and creates meta/owners.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const OWNER_EMAIL = 'owner@example.com';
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

const clickByText = async (needle) => {
  const ok = await page.evaluate((n) => {
    const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes(n));
    if (!el) return false;
    el.click();
    return true;
  }, needle);
  assert(ok, `button containing "${needle}" not found`);
};

const bodyText = () => page.evaluate(() => document.body.innerText);
const waitForText = (needle, timeout = 25000) =>
  page.waitForFunction((n) => document.body.innerText.includes(n), { timeout }, needle);

await check('wall: a signed-out visitor sees only the sign-in gate, not the library', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  const text = await bodyText();
  assert(!text.includes('استكشاف') && !text.includes('Explore'), 'library navigation is visible while signed out');
  assert(text.includes('جوجل') && text.includes('مايكروسوفت'), 'Google/Microsoft buttons missing');
  await page.goto(`http://127.0.0.1:${PORT}/#/c/anything`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  await page.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]', { timeout: 15000 });
});

await check('wall: sign-in gate fits a 390px phone', async () => {
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2' });
  await p.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
  const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(o <= 1, `overflow ${o}px`);
  await p.close();
});

await check('collision: wrong password gets a clear message', async () => {
  await page.type('input[type=email]', 'nobody@example.com');
  await page.type('input[type=password]', 'wrongpass1');
  await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await waitForText('الإيميل أو الباسورد غلط');
  await page.evaluate(() => { document.querySelectorAll('input').forEach((i) => { i.value = ''; }); });
  await page.reload({ waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
});

await check('claim: unverified owner sign-up is refused and the real error is shown', async () => {
  await clickByText('حساب جديد');
  await page.type('input[type=email]', OWNER_EMAIL);
  await page.type('input[type=password]', PASSWORD);
  await clickByText('إنشاء حساب');
  await waitForText('مطالبة الملكية اترفضت');
  await waitForText('مستخدم عادي');
  const text = await bodyText();
  assert(text.includes('permission-denied'), 'the refusal does not show the real code');
  assert(text.includes('مستخدم عادي'), 'the role line is missing');
  assert(text.includes('غير موثّق'), 'the unverified state is missing');
  assert(text.includes('ابعت إيميل التحقق'), 'the send-verification button is missing');
});

await check('claim: the same refusal is readable in English', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/settings`, { waitUntil: 'networkidle2' });
  await clickByText('English');
  await page.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('Ownership claim refused');
  const text = await bodyText();
  assert(text.includes('permission-denied'), 'EN view lost the code');
  assert(text.includes('Send verification email'), 'EN view lost the verification button');
  assert(text.includes('Not verified'), 'EN view lost the unverified state');
  // back to Arabic for the rest of the flow
  await page.goto(`http://127.0.0.1:${PORT}/#/settings`, { waitUntil: 'networkidle2' });
  await clickByText('العربية (مصري)');
  await page.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('مطالبة الملكية اترفضت');
});

// Verify the address the way the person would (link click -> verified flag on the account),
// then press the refresh button in the page.
let idToken = null;
await check('claim: after the email is verified, the retry makes the account a full owner', async () => {
  const signIn = await fetch(`${AUTH}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: OWNER_EMAIL, password: PASSWORD, returnSecureToken: true }),
  }).then((r) => r.json());
  assert(signIn.idToken, `emulator sign-in failed: ${JSON.stringify(signIn).slice(0, 200)}`);
  idToken = signIn.idToken;
  await admin.auth().updateUser(signIn.localId, { emailVerified: true });
  const fresh = await fetch(`${AUTH}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: OWNER_EMAIL, password: PASSWORD, returnSecureToken: true }),
  }).then((r) => r.json());
  idToken = fresh.idToken || idToken;

  await clickByText('أكدت الإيميل، حدّث الحالة');
  await waitForText('مالك كامل');
  const text = await bodyText();
  assert(!text.includes('مطالبة الملكية اترفضت'), 'the refusal is still on screen after a successful claim');
  assert(!text.includes('غير موثّق'), 'the account is still marked unverified');

  const owners = await fetch(`${FS}/meta/owners`, { headers: { authorization: `Bearer ${idToken}` } }).then((r) => r.json());
  const list = owners?.fields?.owners?.arrayValue?.values?.map((v) => v.stringValue) || [];
  assert(list.length === 1, `meta/owners was not created: ${JSON.stringify(owners).slice(0, 200)}`);
});

await check('claim: a different account sees no claim error', async () => {
  const ctx2 = await browser.createBrowserContext();
  const p2 = await ctx2.newPage();
  await p2.setViewport({ width: 390, height: 844 });
  await p2.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await p2.waitForSelector('input[type=email]');
  await p2.evaluate(() => { const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('حساب جديد')); el && el.click(); });
  await p2.type('input[type=email]', 'visitor@example.com');
  await p2.type('input[type=password]', PASSWORD);
  const ok = await p2.evaluate(() => {
    const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('إنشاء حساب'));
    if (!el) return false;
    el.click();
    return true;
  });
  assert(ok, 'create-account button missing on mobile');
  await p2.waitForFunction(() => document.body.innerText.includes('مستخدم عادي'), { timeout: 20000 });
  const text = await p2.evaluate(() => document.body.innerText);
  assert(!text.includes('مطالبة الملكية اترفضت'), 'a non-owner account got a claim error');
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `horizontal overflow on 390px: ${overflow}px`);
  await p2.close();
  await ctx2.close();
});

await check('collision: the same email cannot create a second account (clear message)', async () => {
  const ctx3 = await browser.createBrowserContext();
  const p3 = await ctx3.newPage();
  await p3.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
  await p3.waitForSelector('input[type=email]');
  await p3.evaluate(() => { const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('حساب جديد')); el && el.click(); });
  await p3.type('input[type=email]', 'visitor@example.com');
  await p3.type('input[type=password]', PASSWORD);
  await p3.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p3.waitForFunction(() => document.body.innerText.includes('الإيميل ده عنده حساب بالفعل'), { timeout: 20000 });
  await p3.close();
  await ctx3.close();
});

await check('account: sign out returns to the gate; account screen shows switch + sign out', async () => {
  await page.goto(`http://127.0.0.1:${PORT}/#/account`, { waitUntil: 'networkidle2' });
  await waitForText('بدّل الحساب');
  const t = await bodyText();
  assert(t.includes('تسجيل الخروج'), 'sign-out button missing');
  assert(t.includes('إيميل وباسورد'), 'sign-in method not shown');
  await clickByText('تسجيل الخروج');
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 15000 });
});

await check('account: after sign-out the account is offered as a recent account', async () => {
  const t = await bodyText();
  assert(t.includes('حسابات دخلت بيها قبل كده'), 'recent accounts list missing');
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
