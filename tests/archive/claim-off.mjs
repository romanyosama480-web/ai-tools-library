// Permission proof, the empty-register case: a build that does not ask for ownership claiming
// must not let the first verified account take the register. The register starts empty, the
// owner address signs in, and the proof is that nothing is claimed and no admin surface opens.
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
const ROOT = new URL('../dist-emu-noclaim/', import.meta.url).pathname;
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



const uid = await (async () => {
  try {
    const u = await admin.auth().getUserByEmail(OWNER_EMAIL);
    await admin.auth().updateUser(u.uid, { emailVerified: true });
    return u.uid;
  } catch {
    const u = await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true });
    return u.uid;
  }
})();
// The register is emptied on purpose: this is the state a fresh copy starts in.
await admin.firestore().doc('meta/owners').set({ owners: [] });
console.log('SEEDED empty register, owner uid ' + uid.slice(0, 6));

await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 40000 });
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /دخول|Sign in/i.test(x.textContent || ''));
  if (tab) tab.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => { const d = document.querySelector('[data-testid=opt-google-email]'); if (d) d.click(); });
await page.waitForSelector('[data-testid=email-form] input[type=email]', { timeout: 30000 });
await page.type('[data-testid=email-form] input[type=email]', OWNER_EMAIL);
await page.type('[data-testid=email-form] input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('[data-testid=email-form] button[type=submit]').click());
await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });
await new Promise((r) => setTimeout(r, 3000));

await step('the register stays empty after the owner address signs in', async () => {
  const doc = await admin.firestore().doc('meta/owners').get();
  const owners = (doc.data() || {}).owners || [];
  console.log('OWNERS-AFTER ' + JSON.stringify(owners));
  assert(owners.length === 0, 'the register was claimed even though claiming is not asked for: ' + JSON.stringify(owners));
});

await step('no admin surface opens for that account', async () => {
  await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const s = await page.evaluate(() => ({
    tabs: Boolean(document.querySelector('[data-testid=admin-tabs]')),
    editor: Boolean(document.querySelector('[data-testid=theme-editor]')),
    counts: Boolean(document.querySelector('[data-testid=user-counts]')),
  }));
  console.log('NO-CLAIM-ADMIN ' + JSON.stringify(s));
  assert(!s.tabs && !s.editor && !s.counts, 'an admin surface opened without a claim');
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
