// Temporary harness: what an ordinary non-owner account actually sees.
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
const PORT = 4182;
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
const plainUid = await mk('plain@example.com');
await fs.doc(`members/${ownerUid}`).set({ role: 'user', email: 'boss@example.com' });
await fs.doc(`members/${plainUid}`).set({ role: 'user', email: 'plain@example.com' });
await fs.doc('meta/owners').set({ owners: [ownerUid] });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const base = `http://127.0.0.1:${PORT}/`;
const out = {};
for (const lang of ['ar', 'en']) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.evaluateOnNewDocument((l) => localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false })), lang);
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  await p.type('input[type=email]', 'plain@example.com');
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.appbar', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1500));
  await p.goto(base + '#/account', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1800));
  out[lang] = await p.evaluate(() => {
    const t = document.body.innerText.replace(/\n{2,}/g, '\n').trim();
    const notices = [...document.querySelectorAll('.notice')].map((n) => n.innerText.trim());
    return { notices, text: t.slice(0, 1200) };
  });
  await p.screenshot({ path: `/tmp/claim-${lang}.png` });
}
console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
