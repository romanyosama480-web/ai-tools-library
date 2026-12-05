// Temporary harness: the two request groups, end to end, plus the invite-row spacing.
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
const PORT = 4178;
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
const clickText = async (p, scopeSel, text) => p.evaluate((s, t) => {
  const root = document.querySelector(s);
  const btn = [...root.querySelectorAll('button')].find((b) => b.innerText.includes(t));
  if (!btn) throw new Error('no button ' + t);
  btn.click();
}, scopeSel, text);

const out = {};

// ---- partial owner: sends both kinds of request through the UI
const pp = await newPage(390, 844, 'ar');
await signIn(pp, 'partial@example.com');
await go(pp, '/admin');
out.partialSeesBothGroupHeads = await pp.evaluate(() => ({
  promote: !!document.querySelector('.req-group[data-group=promote_self]'),
  add: !!document.querySelector('.req-group[data-group=add_partial]'),
}));
await clickText(pp, '.req-group[data-group=promote_self]', 'اطلب تبقى مالك كامل');
await new Promise((r) => setTimeout(r, 1500));
await pp.waitForSelector('.req-group[data-group=add_partial] input[type=email]', { timeout: 10000 });
await pp.click('.req-group[data-group=add_partial] input[type=email]');
await pp.type('.req-group[data-group=add_partial] input[type=email]', 'newpart2@example.com');
await clickText(pp, '.req-group[data-group=add_partial]', 'اطلب إضافته');
await new Promise((r) => setTimeout(r, 1800));
out.partialRows = await pp.evaluate(() => [...document.querySelectorAll('.req-row')].map((li) => li.innerText.replace(/\s+/g, ' ').trim()));
await pp.evaluate(() => document.querySelector('[data-testid=requests-panel]').scrollIntoView({ block: 'start' }));
await new Promise((r) => setTimeout(r, 500));
await pp.screenshot({ path: '/tmp/req-partial-390-ar.png' });
const panelP = await pp.$('[data-testid=requests-panel]');
await panelP.screenshot({ path: '/tmp/req-panel-partial-390-ar.png' });
console.log('shot req-partial-390-ar / req-panel-partial-390-ar');

// ---- full owner: sees both groups, approves one of each
const po = await newPage(390, 844, 'ar');
await signIn(po, 'boss@example.com');
await go(po, '/admin');
out.ownerRows = await po.evaluate(() => [...document.querySelectorAll('.req-row')].map((li) => li.innerText.replace(/\s+/g, ' ').trim()));
out.ownerGroupHeadings = await po.evaluate(() => [...document.querySelectorAll('.req-group .req-head h3')].map((h) => h.textContent));
out.ownerHasApproveReject = await po.evaluate(() => {
  const r = document.querySelector('.req-row');
  return { approve: r.innerText.includes('قبول'), reject: r.innerText.includes('رفض') };
});
await po.evaluate(() => document.querySelector('[data-testid=requests-panel]').scrollIntoView({ block: 'start' }));
await new Promise((r) => setTimeout(r, 500));
await po.screenshot({ path: '/tmp/req-owner-390-ar.png' });
const panelO = await po.$('[data-testid=requests-panel]');
await panelO.screenshot({ path: '/tmp/req-panel-owner-390-ar.png' });

// approve the promotion
await po.evaluate(() => {
  const row = document.querySelector('.req-group[data-group=promote_self] .req-row');
  [...row.querySelectorAll('button')].find((b) => b.innerText.includes('قبول')).click();
});
await new Promise((r) => setTimeout(r, 2200));
const ownersAfter = (await fs.doc('meta/owners').get()).data().owners;
out.promoteApplied = ownersAfter.includes(partialUid);
out.ownersAfter = ownersAfter.length;

// approve the add-partial request -> should create a partial-owner invite
await po.evaluate(() => {
  const row = document.querySelector('.req-group[data-group=add_partial] .req-row');
  [...row.querySelectorAll('button')].find((b) => b.innerText.includes('قبول')).click();
});
await new Promise((r) => setTimeout(r, 2200));
const inv = await fs.collection('invites').get();
out.invitesAfterApprove = inv.docs.map((d) => ({ email: d.id, role: d.data().role }));
const reqs = await fs.collection('requests').get();
out.requestsAfter = reqs.docs.map((d) => ({ type: d.data().type, status: d.data().status, target: d.data().targetEmail }));
await new Promise((r) => setTimeout(r, 800));
const panelO2 = await po.$('[data-testid=requests-panel]');
await panelO2.screenshot({ path: '/tmp/req-panel-owner-390-after.png' });

// ---- desktop view of the same panel
const pd = await newPage(1280, 900, 'ar');
await signIn(pd, 'boss@example.com');
await go(pd, '/admin');
await pd.evaluate(() => document.querySelector('[data-testid=requests-panel]').scrollIntoView({ block: 'start' }));
await new Promise((r) => setTimeout(r, 500));
const panelD = await pd.$('[data-testid=requests-panel]');
await panelD.screenshot({ path: '/tmp/req-panel-owner-1280-ar.png' });
console.log('shot req-panel-owner-1280-ar');

// ---- invite row spacing at 390
const pi = await newPage(390, 844, 'ar');
await signIn(pi, 'boss@example.com');
await go(pi, '/admin');
out.inviteRow = await pi.evaluate(() => {
  const row = document.querySelector('.invite-box form.row');
  const pick = row.querySelector('.pick');
  const btn = row.querySelector('button[type=submit]');
  const field = row.querySelector('.field');
  const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width) }; };
  return { row: r(row), field: r(field), pick: r(pick), btn: r(btn), gapPickBtn: Math.round(pick.getBoundingClientRect().x - (btn.getBoundingClientRect().x + btn.getBoundingClientRect().width)) };
});
await pi.evaluate(() => document.querySelector('.invite-box').scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 400));
const boxI = await pi.$('.invite-box');
await boxI.screenshot({ path: '/tmp/invite-box-390-ar-fixed.png' });
console.log('shot invite-box-390-ar-fixed');

console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
