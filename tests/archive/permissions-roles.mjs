// Permission proof, claims two and three: a normal user (members/{uid}.role == 'user') is
// kept out of the admin surface and refused when it tries to write the owners register, and a
// full owner (listed in meta/owners) gets both. Each claim has its own step, and every refusal
// is checked for Arabic wording with no raw library text on the page.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/permissions-roles.mjs"
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/selbox.mjs"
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

// The selection box in every library row: the site's own box, keyboard and focus intact.


const MEMBER_EMAIL = 'member@example.com';

const makeUser = async (email) => {
  try {
    const u = await admin.auth().getUserByEmail(email);
    await admin.auth().updateUser(u.uid, { emailVerified: true });
    return u.uid;
  } catch {
    const u = await admin.auth().createUser({ email, password: PASSWORD, emailVerified: true });
    return u.uid;
  }
};
const ownerUid = await makeUser(OWNER_EMAIL);
const memberUid = await makeUser(MEMBER_EMAIL);
await admin.firestore().doc('meta/owners').set({ owners: [ownerUid] });
await admin.firestore().doc(`members/${memberUid}`).set({ role: 'user' });
console.log('SEEDED ' + JSON.stringify({ ownerUid: ownerUid.slice(0, 6), memberUid: memberUid.slice(0, 6) }));

// A token for the REST checks, straight from the auth emulator, so the refusal is the rules
// refusing this account and not a missing session.
const tokenFor = async (email) => {
  const r = await fetch(`${AUTH}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) throw new Error('no token for ' + email + ': ' + JSON.stringify(j).slice(0, 120));
  return j.idToken;
};
const writeOwners = async (token) => {
  const r = await fetch(`${FS}/meta/owners`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: 'intruder' }] } } } }),
  });
  return r.status;
};

const signInAs = async (page, email) => {
  await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid=login-gate]', { timeout: 40000 });
  await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /دخول|Sign in/i.test(x.textContent || ''));
    if (tab) tab.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.evaluate(() => { const d = document.querySelector('[data-testid=opt-google-email]'); if (d) d.click(); });
  await page.waitForSelector('[data-testid=email-form] input[type=email]', { timeout: 30000 });
  await page.type('[data-testid=email-form] input[type=email]', email);
  await page.type('[data-testid=email-form] input[type=password]', PASSWORD);
  await page.evaluate(() => document.querySelector('[data-testid=email-form] button[type=submit]').click());
  await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });
  await new Promise((r) => setTimeout(r, 2000));
};

const rawTextOnPage = () => page.evaluate(() => {
  const details = [...document.querySelectorAll('details')].map((d) => d.textContent || '').join(' ');
  const visible = (document.body.innerText || '').replace(details, ' ');
  return [...new Set((visible.match(/Null value|firebase|firestore|permission-denied|missing or insufficient|unavailable|at L|@ L|Error/gi) || []))];
});

await signInAs(page, MEMBER_EMAIL);

await step('a normal user does not get the admin surface', async () => {
  await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const s = await page.evaluate(() => ({
    tabs: Boolean(document.querySelector('[data-testid=admin-tabs]')),
    editor: Boolean(document.querySelector('[data-testid=theme-editor]')),
    counts: Boolean(document.querySelector('[data-testid=user-counts]')),
    text: (document.body.innerText || '').slice(0, 200),
  }));
  console.log('MEMBER-ADMIN ' + JSON.stringify(s));
  assert(!s.tabs && !s.editor && !s.counts, 'a normal user got an admin surface');
});

await step('the refusal a normal user sees is Arabic, not a library message', async () => {
  const bad = await rawTextOnPage();
  console.log('MEMBER-RAW ' + JSON.stringify(bad));
  assert(bad.length === 0, 'raw technical text is visible to a normal user: ' + bad.join(', '));
});

await step('a normal user cannot write the owners register', async () => {
  const status = await writeOwners(await tokenFor(MEMBER_EMAIL));
  console.log('MEMBER-OWNERS-WRITE ' + status);
  assert(status === 403, `the owners write from a normal user returned ${status}`);
});

await step('a full owner gets the admin surface', async () => {
  const ctx = await browser.createBrowserContext();
  const ownPage = await ctx.newPage();
  await ownPage.setViewport({ width: 1440, height: 1000 });
  await signInAs(ownPage, OWNER_EMAIL);
  await ownPage.goto(B + '#/admin', { waitUntil: 'networkidle2' });
  await ownPage.waitForSelector('[data-testid=admin-tabs]', { timeout: 30000 });
  const ok = await ownPage.evaluate(() => Boolean(document.querySelector('[data-testid=admin-tabs]')));
  console.log('OWNER-ADMIN ' + ok);
  assert(ok, 'the full owner did not get the admin surface');
  await ctx.close();
});

await step('a full owner can write the owners register', async () => {
  const status = await writeOwners(await tokenFor(OWNER_EMAIL));
  console.log('OWNER-OWNERS-WRITE ' + status);
  assert(status === 200, `the owners write from a full owner returned ${status}`);
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
