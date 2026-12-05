// Temporary harness: how decided vs pending requests read on the screen.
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
const PORT = 4180;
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
const partialUid = await mk('partial@example.com');
await fs.doc(`members/${partialUid}`).set({ role: 'partial_owner', email: 'partial@example.com' });
await fs.doc('meta/owners').set({ owners: [ownerUid] });
const now = admin.firestore.FieldValue.serverTimestamp();
await fs.collection('requests').add({ type: 'promote_self', requesterUid: partialUid, requesterEmail: 'partial@example.com', targetEmail: 'partial@example.com', status: 'approved', decidedBy: ownerUid, createdAt: now });
await fs.collection('requests').add({ type: 'add_partial', requesterUid: partialUid, requesterEmail: 'partial@example.com', targetEmail: 'someone@example.com', status: 'rejected', decidedBy: ownerUid, createdAt: now });
await fs.collection('requests').add({ type: 'add_partial', requesterUid: partialUid, requesterEmail: 'partial@example.com', targetEmail: 'newpart2@example.com', status: 'pending', createdAt: now });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const base = `http://127.0.0.1:${PORT}/`;
const LANG = process.env.MLANG || 'ar';
const out = {};
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((l) => localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false })), LANG);
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  await p.type('input[type=email]', 'boss@example.com');
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.appbar', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1200));
  await p.goto(base + '#/admin', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1500));
  out[tag] = await p.evaluate(() => ({
    heads: [...document.querySelectorAll('.req-head')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()),
    rows: [...document.querySelectorAll('.req-row')].map((li) => ({ status: li.getAttribute('data-status'), text: li.innerText.replace(/\s+/g, ' ').trim(), buttons: [...li.querySelectorAll('button')].map((b) => b.innerText.trim()) })),
  }));
  await p.evaluate(() => document.querySelector('[data-testid=requests-panel]').scrollIntoView({ block: 'start' }));
  await new Promise((r) => setTimeout(r, 500));
  const panel = await p.$('[data-testid=requests-panel]');
  await panel.screenshot({ path: `/tmp/req-decided-${tag}-${LANG}.png` });
  console.log('shot', tag);
}
console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
