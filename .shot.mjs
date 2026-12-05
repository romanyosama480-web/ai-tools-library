// Screenshots of the redesigned EAI World (temporary harness, not part of the app).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const PASSWORD = 'Passw0rd!123';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8383';
admin.initializeApp({ projectId: 'eai-app' });
const ROOT = '/tmp/mirror/dist-emu/';
const PORT = 4176;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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

const fs = admin.firestore();
const mk = async (email) => (await admin.auth().createUser({ email, password: PASSWORD, emailVerified: true })).uid;
const ownerUid = await mk('boss@example.com');
for (const [email, role] of [['partial@example.com', 'partial_owner'], ['plain@example.com', 'user'], ['third@example.com', 'user']]) {
  const uid = await mk(email);
  await fs.doc(`members/${uid}`).set({ role, email });
}
await fs.doc('meta/owners').set({ owners: [ownerUid] });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const base = `http://127.0.0.1:${PORT}/`;
const newPage = async (w, h, lang) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false }));
  }, lang);
  return p;
};
const shot = async (p, name) => { await new Promise((r) => setTimeout(r, 900)); await p.screenshot({ path: `/tmp/design-${name}.png` }); console.log('shot', name); };
const go = async (p, hash) => { await p.goto(base + '#' + hash, { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 900)); };
const signIn = async (p) => {
  await go(p, '/');
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  await p.type('input[type=email]', 'boss@example.com');
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.file-nav', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1200));
};

// signed out gate
for (const [w, h, lang, tag] of [[1280, 900, 'ar', 'gate-1280-ar'], [1280, 900, 'en', 'gate-1280-en'], [390, 844, 'ar', 'gate-390-ar']]) {
  const p = await newPage(w, h, lang);
  await go(p, '/');
  await p.waitForSelector('[data-testid=login-gate]', { timeout: 20000 });
  await shot(p, tag);
  await p.close();
}

// owner, desktop
const d = await newPage(1280, 900, 'ar');
await signIn(d);
await shot(d, 'home-1280-ar');
await go(d, '/explore'); await shot(d, 'explore-1280-ar');
await go(d, '/'); await p1(d); await shot(d, 'category-1280-ar');
async function p1(p) {
  await p.evaluate(() => { const a = document.querySelector('.lib-cat'); if (a) a.click(); });
  await new Promise((r) => setTimeout(r, 1200));
}
await go(d, '/settings'); await shot(d, 'settings-1280-ar');
await go(d, '/account'); await shot(d, 'account-1280-ar');
await go(d, '/admin'); await shot(d, 'admin-1280-ar');
await d.evaluate(() => document.querySelector('[data-testid=theme-editor]')?.scrollIntoView({ block: 'start' }));
await shot(d, 'theme-1280-ar');

// owner, desktop, English
const e = await newPage(1280, 900, 'en');
await signIn(e);
await shot(e, 'home-1280-en');
await go(e, '/admin'); await shot(e, 'admin-1280-en');

// owner, phone
const m = await newPage(390, 844, 'ar');
await signIn(m);
await shot(m, 'home-390-ar');
await go(m, '/admin'); await shot(m, 'admin-390-ar');
await go(m, '/settings'); await shot(m, 'settings-390-ar');

const me = await newPage(390, 844, 'en');
await signIn(me);
await shot(me, 'home-390-en');

await browser.close();
server.close();
console.log('done');
