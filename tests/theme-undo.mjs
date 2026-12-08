// Admin panel, part one: colours, groups, native-control sweep, the colour popover, the
// dashboard layout order and the save/reload round trip. Split from the second half so no
// suite sits at the runner's time ceiling. Local emulator build, no production write.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/admin-theme-ui.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
// Screenshots go to SHOT_DIR (default ./shots) so CI and this box both have a real
// place to write; /downloads exists only on the user's own machine.
const SHOTS = process.env.SHOT_DIR || 'shots';
mkdirSync(SHOTS, { recursive: true });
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

// Drive the panel's own slider the way a person does: click the point on the track that
// corresponds to the value. No native range input exists any more, by design.
const setSlider = async (testid, value) => {
  await page.evaluate((sel) => {
    const el = document.querySelector(`[data-testid=${sel}]`);
    if (el) el.scrollIntoView({ block: 'center' });
  }, testid);
  await new Promise((res) => setTimeout(res, 120));
  const box = await page.evaluate((sel, val) => {
    const el = document.querySelector(`[data-testid=${sel}]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const min = Number(el.getAttribute('aria-valuemin'));
    const max = Number(el.getAttribute('aria-valuemax'));
    const rtl = getComputedStyle(el).direction === 'rtl';
    const frac = Math.min(1, Math.max(0, (val - min) / (max - min)));
    const x = rtl ? r.right - 2 - frac * (r.width - 4) : r.left + 2 + frac * (r.width - 4);
    return { x, y: r.top + r.height / 2, min, max };
  }, testid, value);
  if (!box) throw new Error(`no slider ${testid}`);
  await page.mouse.click(box.x, box.y);
  await new Promise((res) => setTimeout(res, 260));
};

// Create the owner before the gate opens, so the suite works whether it runs first or tenth.
// The form is then signed into, never signed up through, which is what removes the order dependence.
try { await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true }); }
catch (e) { if (e.code !== 'auth/email-already-exists') throw e; }
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
// The email door lives on the create-account tab; the provider buttons are the default view.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
// The email door opens after picking the Google-mail option; that is the app's own order.
await page.evaluate(() => {
  const b = document.querySelector('[data-testid=opt-google-email]');
  if (b) b.click();
});
await page.waitForSelector('input[type=email]', { timeout: 30000 });
// The gate can open on the sign-up tab. This account was created by the admin call above, so
// sign up would be refused with "this email already has an account" and no session would exist;
// choose the sign-in tab explicitly and the suite stops depending on whether it ran first.
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => /تسجيل الدخول|^Sign in$/i.test((t.textContent || '').trim()));
  if (tab) tab.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 4000));
// Confirm the address the way the emailed link would, and put the account in the owners
// register of this local emulator, so the panel is reachable without his credentials.
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
// Nothing is seeded here: the app claims the owners register itself for the configured owner
// address once that address is confirmed (store.tsx:219, and only while the register is empty).
// Do not write meta/owners from a suite: the rules deny it to an unauthenticated caller, so a
// PATCH there is a silent 403 that only looks like setup.
console.log('owner uid', user.uid);
// The confirmation link is simulated above; this is the app's own "I confirmed it, refresh"
// button, which refreshes the token and lets the owner claim run.
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });
await new Promise((r) => setTimeout(r, 2500));

const fills = () => page.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map((r) => getComputedStyle(r).fill));
const icon = () => page.evaluate(() => (document.querySelector('link[rel="icon"]') || {}).href || '');

console.log('role cache', await page.evaluate(() => localStorage.getItem('eai.role.v1')));
await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
// Admin opens on its overview tab now; the colour workspace lives under "Look and colours".
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 25000 });
const tabCount = await page.evaluate(() => document.querySelectorAll('[data-testid=admin-tabs] [role=tab]').length);
console.log('admin tabs', tabCount);
// A clean set: clear the undo bar first so the capture shows the page as it opens.
await page.evaluate(() => { const b = document.querySelector('.pf-undo button'); if (b) b.click(); });
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: `${SHOTS}/admin-overview-ar.png` });
await page.click('.appbar .lang');
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${SHOTS}/admin-overview-en.png` });
await page.click('.appbar .lang');
await new Promise((r) => setTimeout(r, 1200));
await page.click('[data-testid=admin-tab-look]');
await page.waitForSelector('[data-testid=theme-editor]', { timeout: 25000 });

// ---------- the editor's own undo and redo
const undoBtn = '[data-testid=theme-undo]';
const redoBtn = '[data-testid=theme-redo]';
const dis = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.disabled : null; }, sel);
// What the editor actually changes is the set of theme variables on the document, plus the
// logo tile fills. The brand group moves variables, not the tiles, so both are read.
const tiles = () => page.evaluate(() => ({
  vars: document.documentElement.getAttribute('style') || '',
  fills: [...document.querySelectorAll('.logo-tiles rect')].map((r) => getComputedStyle(r).fill),
}));
const clickTest = (id) => page.click(`[data-testid=${id}]`);
const clickText = (re) => page.evaluate((r) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(r).test(x.textContent || '')); if (b) { b.click(); return true; } return false; }, re);

await step('both controls start disabled with nothing to undo', async () => {
  assert((await dis(undoBtn)) === true, 'undo is not disabled at the start');
  assert((await dis(redoBtn)) === true, 'redo is not disabled at the start');
  await (await page.$('.theme-actions')).screenshot({ path: `${SHOTS}/undo-empty-ar.png` });
});

const before = await tiles();
await clickTest('group-area-brand');
await new Promise((r) => setTimeout(r, 500));
await clickTest('set-brand-navy');
await new Promise((r) => setTimeout(r, 800));
const changed = await tiles();

await step('a change enables undo and still leaves redo empty', async () => {
  assert(JSON.stringify(changed) !== JSON.stringify(before), 'the group press changed nothing');
  assert((await dis(undoBtn)) === false, 'undo stayed disabled after a change');
  assert((await dis(redoBtn)) === true, 'redo should still be disabled');
  await (await page.$('.theme-actions')).screenshot({ path: `${SHOTS}/undo-populated-ar.png` });
});

await step('undo puts the previous look back exactly', async () => {
  await page.click(undoBtn);
  await new Promise((r) => setTimeout(r, 900));
  assert(JSON.stringify(await tiles()) === JSON.stringify(before), 'undo did not restore the previous fills');
  assert((await dis(redoBtn)) === false, 'redo stayed disabled after an undo');
});

await step('redo re-applies the change', async () => {
  await page.click(redoBtn);
  await new Promise((r) => setTimeout(r, 900));
  assert(JSON.stringify(await tiles()) === JSON.stringify(changed), 'redo did not re-apply the change');
});

await step('Default is a step of its own and can be undone', async () => {
  const preDefault = await tiles();
  const pressed = await clickText('رجّع الافتراضي|Reset to default');
  assert(pressed, 'the Default button was not found');
  await new Promise((r) => setTimeout(r, 900));
  const afterDefault = await tiles();
  assert(JSON.stringify(afterDefault) !== JSON.stringify(preDefault), 'Default changed nothing');
  assert((await dis(undoBtn)) === false, 'undo is disabled after Default');
  await page.click(undoBtn);
  await new Promise((r) => setTimeout(r, 900));
  assert(JSON.stringify(await tiles()) === JSON.stringify(preDefault), 'undo did not walk back past Default');
});

await step('Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z work from the keyboard', async () => {
  await page.evaluate(() => { const el = document.querySelector('[data-testid=theme-editor]'); if (el) el.setAttribute('tabindex', '-1'); el && el.focus(); });
  const pre = await tiles();
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  await new Promise((r) => setTimeout(r, 800));
  const undone = await tiles();
  assert(JSON.stringify(undone) !== JSON.stringify(pre), 'Ctrl+Z changed nothing');
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyZ');
  await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await new Promise((r) => setTimeout(r, 800));
  assert(JSON.stringify(await tiles()) === JSON.stringify(pre), 'Shift+Ctrl+Z did not redo');
});

await step('the controls are labelled in English too', async () => {
  await page.click('.appbar .lang');
  await new Promise((r) => setTimeout(r, 1400));
  const labels = await page.evaluate(() => [...document.querySelectorAll('[data-testid=theme-undo],[data-testid=theme-redo]')].map((b) => (b.textContent || '').trim()));
  assert(labels.some((x) => /Undo/i.test(x)) && labels.some((x) => /Redo/i.test(x)), `labels are ${JSON.stringify(labels)}`);
  await (await page.$('.theme-actions')).screenshot({ path: `${SHOTS}/undo-populated-en.png` });
  await page.click('.appbar .lang');
  await new Promise((r) => setTimeout(r, 1200));
});

await step('saving clears the history, so nothing is undone behind what visitors see', async () => {
  const saved = await clickText('احفظ التصميم|Save theme');
  assert(saved, 'save button not found');
  await new Promise((r) => setTimeout(r, 2500));
  assert((await dis(undoBtn)) === true, 'undo is still enabled after a save');
  assert((await dis(redoBtn)) === true, 'redo is still enabled after a save');
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
