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
const PORT = 4179;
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
const mk = async (email) => { try { return (await admin.auth().createUser({ email, password: PASSWORD, emailVerified: true })).uid; } catch { return (await admin.auth().getUserByEmail(email)).uid; } };
const ownerUid = await mk('boss@example.com');
await fs.doc('meta/owners').set({ owners: [ownerUid] });
await fs.doc('members/' + ownerUid).set({ email: 'boss@example.com', role: 'full_owner' });
await fs.doc('invites/newpart2@example.com').set({ role: 'partial_owner', invitedBy: ownerUid });
await fs.doc('invites/another.person@outlook.com').set({ role: 'full_owner', invitedBy: ownerUid });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const base = `http://127.0.0.1:${PORT}/`;
const out = {};
for (const [w, h, tag] of [[390, 844, '390'], [768, 1024, '768']]) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument(() => localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: 'ar', view: 'cards', big: false })));
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  await p.type('input[type=email]', 'boss@example.com');
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.appbar', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1200));
  await p.goto(base + '#/admin', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1500));
  await p.evaluate(() => document.querySelector('.invite-box').scrollIntoView({ block: 'center' }));
  await new Promise((r) => setTimeout(r, 400));
  out[tag] = await p.evaluate(() => [...document.querySelectorAll('.invite-box .list li')].map((li) => Math.round(li.getBoundingClientRect().height)));
  const box = await p.$('.invite-box');
  await box.screenshot({ path: `/tmp/invite-box-${tag}-ar-final.png` });
  console.log('shot', tag);
}
console.log('ROWHEIGHTS ' + JSON.stringify(out));
await browser.close();
server.close();
process.exit(0);
