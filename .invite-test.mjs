// Temporary harness: prove the "إضافة شخص" invite block covers every role, end to end.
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
const PORT = 4177;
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
await fs.doc('meta/owners').set({ owners: [ownerUid] });
// These two exist in Auth (they signed up) but have never signed in, so they are not members yet.
await mk('newfull@outlook.com');
await mk('newpartial@gmail.com');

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
const go = async (p, hash) => { await p.goto(base + '#' + hash, { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 900)); };
const signIn = async (p, email) => {
  await go(p, '/');
  await p.waitForSelector('input[type=email]', { timeout: 20000 });
  await p.type('input[type=email]', email);
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.appbar', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1500));
};
const invite = async (p, email, roleIndex) => {
  await p.waitForSelector('.invite-box input[type=email]', { timeout: 15000 });
  await p.click('.invite-box input[type=email]');
  await p.type('.invite-box input[type=email]', email);
  // open the role picker and choose by index: 0 full owner, 1 partial owner, 2 user
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('.invite-box .pick-btn')].pop();
    b.click();
  });
  await new Promise((r) => setTimeout(r, 350));
  await p.evaluate((i) => {
    const items = [...document.querySelectorAll('.invite-box .pick-list li[role=option]')];
    items[i].click();
  }, roleIndex);
  await new Promise((r) => setTimeout(r, 350));
  const chosen = await p.evaluate(() => {
    const b = [...document.querySelectorAll('.invite-box .pick-btn')].pop();
    return b.querySelector('.pick-value').textContent;
  });
  await p.evaluate(() => {
    const box = document.querySelector('.invite-box');
    box.querySelector('button[type=submit]').click();
  });
  await new Promise((r) => setTimeout(r, 1500));
  return chosen;
};
const pending = (p) => p.evaluate(() => {
  const box = document.querySelector('.invite-box');
  return [...box.querySelectorAll('ul.list li')].map((li) => li.innerText.replace(/\s+/g, ' ').trim());
});

const out = {};

// ---- 390 phone: invite both roles through the UI, then look at it
const p1 = await newPage(390, 844, 'ar');
await signIn(p1, 'boss@example.com');
await go(p1, '/admin');
out.adminHasAddFullOwnerBlock = await p1.evaluate(() => document.body.innerText.includes('أضف مالك كامل'));
out.nativeSelects = await p1.evaluate(() => document.querySelectorAll('select').length);
out.pendingBefore = await pending(p1);
out.chosenFull = await invite(p1, 'newfull@outlook.com', 0);
out.chosenPartial = await invite(p1, 'newpartial@gmail.com', 1);
await new Promise((r) => setTimeout(r, 800));
out.pendingAfter = await pending(p1);
await p1.evaluate(() => document.querySelector('.invite-box').scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
await p1.screenshot({ path: '/tmp/invite-390-ar.png' });
const box390 = await p1.$('.invite-box');
await box390.screenshot({ path: '/tmp/invite-box-390-ar.png' });
console.log('shot invite-390-ar / invite-box-390-ar');

// ---- 1280 desktop: same block, untouched state
const p2 = await newPage(1280, 900, 'ar');
await signIn(p2, 'boss@example.com');
await go(p2, '/admin');
await p2.evaluate(() => document.querySelector('.invite-box').scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
const box1280 = await p2.$('.invite-box');
await box1280.screenshot({ path: '/tmp/invite-box-1280-ar.png' });
console.log('shot invite-box-1280-ar');

// ---- invitees sign in: does the role land?
const p3 = await newPage(390, 844, 'ar');
await signIn(p3, 'newfull@outlook.com');
await go(p3, '/admin');
out.fullOwnerSeesAdmin = await p3.evaluate(() => document.body.innerText.includes('الإدارة'));
out.fullOwnerRowInOwnersList = await p3.evaluate(() => {
  const t = document.body.innerText;
  return t.includes('newfull@outlook.com');
});

const p4 = await newPage(390, 844, 'ar');
await signIn(p4, 'newpartial@gmail.com');
await go(p4, '/admin');
out.partialSeesAdmin = await p4.evaluate(() => document.body.innerText.includes('الإدارة'));
out.partialHasThemeEditor = await p4.evaluate(() => document.body.innerText.includes('الألوان والمقاسات'));
out.partialPendingGone = await p4.evaluate(() => !document.body.innerText.includes('newpartial@gmail.com'));

// invites are consumed
const left = await fs.collection('invites').get();
out.invitesLeft = left.docs.map((d) => ({ email: d.id, role: d.data().role }));
const owners = (await fs.doc('meta/owners').get()).data().owners;
out.ownersCount = owners.length;

console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
