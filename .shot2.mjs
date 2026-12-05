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
  await p.waitForSelector('.appbar', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1200));
};


// settings and admin, phone and desktop
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  const p = await newPage(w, h, 'ar');
  await signIn(p);
  await go(p, '/settings');
  const settingsFacts = await p.evaluate(() => {
    const t = document.body.innerText;
    const first = document.querySelector('input[type=text], input:not([type]), textarea');
    if (first) first.scrollIntoView({ block: 'center' });
    return { hideBlock: t.includes('إخفاء أدوات من المكتبة'), catsBlock: t.includes('أقسام مخصصة وإخفاء أقسام'), hasInput: !!first };
  });
  console.log('settings', tag, JSON.stringify(settingsFacts));
  await new Promise((r) => setTimeout(r, 400));
  await shot(p, `settings-${tag}-ar`);
  await go(p, '/admin');
  const adminFacts = await p.evaluate(() => {
    const t = document.body.innerText;
    return { hideBlock: t.includes('إخفاء أدوات من المكتبة'), catsBlock: t.includes('أقسام مخصصة وإخفاء أقسام'), addFullBlock: t.includes('أضف مالك كامل'), nativeSelects: document.querySelectorAll('select').length, memberPicks: document.querySelectorAll('[data-pick],button[aria-label]').length };
  });
  console.log('admin', tag, JSON.stringify(adminFacts));
  await shot(p, `admin-${tag}-ar`);
  await p.evaluate(() => {
    const el = [...document.querySelectorAll('h2, h3, summary, .pf-group-label')].find((x) => /إخفاء أدوات/.test(x.textContent || ''));
    if (el) el.scrollIntoView({ block: 'start' });
  });
  await new Promise((r) => setTimeout(r, 500));
  await shot(p, `admin-hide-${tag}-ar`);
  await p.close();
}

// the two pickers, open, at phone width
const m = await newPage(390, 844, 'ar');
await signIn(m);
await go(m, '/c/assistants');
const picks = await m.$$('.pick-btn');
console.log('pickers found', picks.length);
if (picks[0]) { await picks[0].click(); await new Promise((r) => setTimeout(r, 500)); }
await shot(m, 'price-open-390-ar');
if (picks[0]) { await picks[0].click(); await new Promise((r) => setTimeout(r, 300)); }
if (picks[1]) { await picks[1].click(); await new Promise((r) => setTimeout(r, 500)); }
await shot(m, 'sort-open-390-ar');

await browser.close(); server.close();
console.log('done');
