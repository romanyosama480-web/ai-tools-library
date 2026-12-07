// Permission proof, claim one: a visitor with no account gets the login gate on the admin
// route and on a content route, and no admin surface is reachable. Nothing is seeded and no
// one signs in, so this is the signed-out state exactly as a stranger meets it.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/permissions.mjs"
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

const open = async (hash) => {
  await page.goto(B + hash, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  return page.evaluate(() => ({
    gate: Boolean(document.querySelector('[data-testid=login-gate]')),
    tabs: Boolean(document.querySelector('[data-testid=admin-tabs]')),
    editor: Boolean(document.querySelector('[data-testid=theme-editor]')),
    counts: Boolean(document.querySelector('[data-testid=user-counts]')),
    text: (document.body.innerText || '').slice(0, 160),
  }));
};

await step('a signed-out visitor meets the login gate on the admin route', async () => {
  const s = await open('#/admin');
  console.log('SIGNED-OUT-ADMIN ' + JSON.stringify(s));
  assert(s.gate, 'the admin route did not ask for an account');
  assert(!s.tabs && !s.editor && !s.counts, 'an admin surface rendered for a signed-out visitor');
});

await step('a signed-out visitor meets the login gate on a content route', async () => {
  const s = await open('#/explore');
  console.log('SIGNED-OUT-CONTENT ' + JSON.stringify(s));
  assert(s.gate, 'a content route opened for a signed-out visitor');
  assert(!s.tabs && !s.editor, 'an admin surface rendered on a content route');
});

await step('the owners register cannot be written by a signed-out visitor', async () => {
  const res = await fetch(`${FS}/meta/owners`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: 'intruder' }] } } } }),
  });
  console.log('OWNERS-WRITE ' + res.status);
  assert(res.status === 403 || res.status === 401, `the emulator accepted an unauthenticated owners write (${res.status})`);
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
