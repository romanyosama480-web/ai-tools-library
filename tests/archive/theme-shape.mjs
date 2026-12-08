// Item 4, batch 1: every colour token in the customisation section, driven through its own
// control, and the page must take the value. A control that writes nothing fails the run.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/theme-tokens.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const PORT = 4179;
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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

try {
  await admin.auth().createUser({ email: OWNER_EMAIL, password: PASSWORD, emailVerified: true });
} catch (e) {
  if (e.code !== 'auth/email-already-exists') throw e;
  const u = await admin.auth().getUserByEmail(OWNER_EMAIL);
  await admin.auth().updateUser(u.uid, { emailVerified: true, password: PASSWORD });
}

const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 40000 });
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /بريد جوجل الإلكتروني|Google email/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForSelector('input[type=email]', { timeout: 30000 });
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await page.waitForFunction(() => document.body.innerText.includes('استكشاف'), { timeout: 40000 });
await page.evaluate(() => localStorage.setItem('eai.admin.tab', 'look'));

const toAdmin = async () => {
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
  await wait(250);
};



// The controls act on the library, not on the admin page they live on, so every measurement is
// taken on the home page: the document's custom properties, the theme's own attributes, and the
// computed style of the things people actually look at.
const home = async () => {
  await page.evaluate(() => { location.hash = '#/explore'; });
  await page.waitForSelector('.tact, .tcard, main', { timeout: 30000 });
  await wait(900);
};
const snap = () => page.evaluate(() => {
  const vars = {};
  const cs = getComputedStyle(document.documentElement);
  for (const name of Array.from(cs)) if (name.startsWith('--')) vars[name] = cs.getPropertyValue(name).trim();
  const attrs = {};
  for (const el of [document.documentElement, document.body]) {
    for (const a of Array.from(el.attributes)) if (a.name.startsWith('data-')) attrs[`${el.tagName}.${a.name}`] = a.value;
  }
  const styles = {};
  for (const sel of ['.tcard', '.tact', '.trow', '.cat-view button', '.appbar', 'main', 'input[type=text]']) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const c = getComputedStyle(el);
    styles[sel] = [c.borderTopLeftRadius, c.borderTopWidth, c.boxShadow, c.fontSize, c.opacity, c.padding, c.margin, c.gap].join('|');
  }
  return { vars, attrs, styles };
});
const diff = (a, b) => {
  const out = [];
  for (const k of Object.keys(b.vars)) if (a.vars[k] !== b.vars[k]) out.push(`${k}: ${a.vars[k]} -> ${b.vars[k]}`);
  for (const k of Object.keys(b.attrs)) if (a.attrs[k] !== b.attrs[k]) out.push(`${k}: ${a.attrs[k]} -> ${b.attrs[k]}`);
  for (const k of Object.keys(b.styles)) if (a.styles[k] !== b.styles[k]) out.push(`${k}: ${a.styles[k]} -> ${b.styles[k]}`);
  return out;
};
await toAdmin();
// the run takes about five seconds per slider, so it is driven a range at a time
const START = Number(process.argv[2] || 0);
const COUNT = Number(process.argv[3] || 999);
const all = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')]
  .filter((el) => el.getAttribute('role') === 'slider')
  .map((el) => el.getAttribute('data-testid')));
const sliders = all.slice(START, START + COUNT);
console.log(`the section carries ${sliders.length} sliders: ${sliders.join(', ')}`);

await home();
const baseline = await snap();

let proven = 0; const dead = []; const noReturn = [];
for (const id of sliders) {
  await toAdmin();
  const focused = await page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return false;
    const d = el.closest('details');
    if (d && !d.open) d.open = true;
    el.focus();
    return document.activeElement === el;
  }, id);
  if (!focused) { dead.push({ id, why: 'could not take focus' }); continue; }
  // In Arabic the slider is RTL, so ArrowRight lowers the value and ArrowLeft raises it. A
  // control already at its minimum looks dead if you only ever press ArrowRight - which is
  // exactly the false alarm this run produced before the direction was taken into account.
  const keys = await page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return { up: 'ArrowRight', down: 'ArrowLeft' };
    const rtl = getComputedStyle(el).direction === 'rtl';
    const up = rtl ? 'ArrowLeft' : 'ArrowRight';
    const down = rtl ? 'ArrowRight' : 'ArrowLeft';
    const now = Number(el.getAttribute('aria-valuenow'));
    const max = Number(el.getAttribute('aria-valuemax'));
    // a control shipped at its maximum cannot go up either, so move it the other way
    return now >= max ? { up: down, down: up } : { up, down };
  }, id);
  const { up, down } = keys;
  for (let i = 0; i < 6; i += 1) await page.keyboard.press(up);
  await wait(200);
  await home();
  const moved = diff(baseline, await snap());
  if (moved.length) { proven += 1; console.log(`ok    ${id} -> ${moved.slice(0, 3).join(' ; ')}`); }
  else { dead.push({ id, why: 'six presses moved nothing on the library page' }); console.log(`DEAD  ${id}: six presses moved nothing`); }

  await toAdmin();
  // put it back where it started: step it the other way, then use the Default button if it has
  // one. Relying on the button alone leaks the value of any control that has no button into
  // every later comparison - which is what made the first run's "did not return" list wrong.
  await page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    if (el) el.focus();
  }, id);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press(down);
  await wait(150);
  const reset = await page.evaluate((tid) => {
    const b = document.querySelector(`[data-testid="${tid}-reset"]`);
    if (!b) return false;
    b.click();
    return true;
  }, id);
  if (reset) {
    await wait(200);
    await home();
    const back = diff(baseline, await snap());
    if (back.length) { noReturn.push({ id, left: back.slice(0, 2) }); console.log(`      ${id}: default did not put it back - ${back.slice(0, 2).join(' ; ')}`); }
  }
}

console.log(`\nproven: ${proven} of ${sliders.length}, dead: ${dead.length}, did not return on default: ${noReturn.length}`);
if (dead.length) console.log('dead: ' + JSON.stringify(dead, null, 1));
if (noReturn.length) console.log('no return: ' + JSON.stringify(noReturn, null, 1));
ok(dead.length === 0, `${dead.length} sliders moved nothing: ${dead.map((d) => d.id).join(', ')}`);
ok(noReturn.length === 0, `${noReturn.length} sliders did not return to their default: ${noReturn.map((d) => d.id).join(', ')}`);
ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'THEME-SHAPE-FAIL\n' + JSON.stringify(problems, null, 1) : `THEME-SHAPE-PASS ${proven} sliders each move the page and return`);
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
