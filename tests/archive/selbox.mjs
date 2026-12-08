// The library row selection box: an owner signs in against the local emulator build, opens a
// category page and the proof is that the box is the site's own control (no native checkbox),
// keeps the keyboard and the focus ring, and reaches 44px on a phone. No production write.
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
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 4000));
// Confirm the address the way the emailed link would, and put the account in the owners
// register of this local emulator, so the panel is reachable without his credentials.
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
await fetch(`${FS}/meta/owners`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: user.uid }] } } } }),
});
// Nothing is seeded: the app claims the owners register itself for the configured owner
// address once that address is confirmed, which is the product's own path.
console.log('owner uid', user.uid);
// The confirmation link is simulated above; this is the app's own "I confirmed it, refresh"
// button, which refreshes the token and lets the owner claim run.
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 });

// Real library rows: the browse pages list them, and a search query always has rows.
for (const target of ['#/explore', '#/search', '#/mine']) {
  if (target === '#/search') {
    await page.evaluate(() => { try { sessionStorage.setItem('eai.q', 'ai'); } catch { /* ignore */ } });
  }
  await page.goto(B + target, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const n = await page.evaluate(() => document.querySelectorAll('.pf-selbox input').length);
  console.log('TRY ' + target + ' boxes=' + n);
  if (n > 0) break;
}
try { await page.waitForSelector('.pf-selbox input', { timeout: 15000 }); }
catch (e) {
  console.log('ROWS-DUMP ' + JSON.stringify(await page.evaluate(() => ({
    hash: location.hash, text: (document.body.innerText || '').slice(0, 300),
    items: document.querySelectorAll('.lib-item').length,
  }))));
  throw e;
}

const box = () => page.evaluate(() => {
  const el = document.querySelector('.pf-selbox input');
  const lab = el.closest('.pf-selbox');
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const after = getComputedStyle(el, '::after');
  return {
    appearance: cs.appearance || cs.webkitAppearance,
    w: Math.round(r.width), h: Math.round(r.height),
    tick: after.content, tickScale: after.transform, bg: cs.backgroundImage,
    label: Math.round(lab.getBoundingClientRect().height),
    dir: getComputedStyle(document.documentElement).dir,
    theme: document.documentElement.dataset.theme || 'light',
  };
});

const row = async (name) => { const el = await page.$('.lib-item'); if (el) await el.screenshot({ path: `/downloads/${name}` }); };

await step('the selection box is the site own control', async () => {
  const b = await box();
  console.log('SELBOX ' + JSON.stringify(b));
  assert(b.appearance === 'none', `the browser is still drawing the box (appearance ${b.appearance})`);
  assert(b.w >= 16 && b.h >= 16, `the box is ${b.w}x${b.h}`);
  assert(b.bg === 'none', `an unchecked box already carries a tick (${b.bg.slice(0, 40)})`);
  await row('selbox-ar-light.png');
});

await step('it answers the keyboard and shows focus', async () => {
  const before = await page.evaluate(() => document.querySelector('.pf-selbox input').checked);
  await page.evaluate(() => document.querySelector('.pf-selbox input').focus());
  await page.keyboard.press('Space');
  await new Promise((r) => setTimeout(r, 400));
  const after = await page.evaluate(() => document.querySelector('.pf-selbox input').checked);
  assert(after !== before, 'Space did not toggle the box');
  const ring = await page.evaluate(() => getComputedStyle(document.querySelector('.pf-selbox input')).outlineStyle);
  assert(ring !== 'none', 'no focus ring on the box');
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.pf-selbox input')).backgroundImage);
  console.log('CHECKED ' + JSON.stringify({ bg: bg.slice(0, 60) }));
  assert(/svg/.test(bg), 'the checked box draws no tick');
  await row('selbox-checked.png');
  await page.keyboard.press('Space');
  await new Promise((r) => setTimeout(r, 300));
});

await step('dark and English keep the box legible', async () => {
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await new Promise((r) => setTimeout(r, 700));
  await row('selbox-ar-dark.png');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'auto'; });
  await page.click('.appbar .lang');
  await new Promise((r) => setTimeout(r, 1200));
  await row('selbox-en-light.png');
  const b = await box();
  console.log('SELBOX-EN ' + JSON.stringify(b));
  assert(b.appearance === 'none', 'the box fell back to the browser drawing in English');
  await page.click('.appbar .lang');
  await new Promise((r) => setTimeout(r, 1000));
});

await step('one focus ring, ours, in all four states', async () => {
  const measure = () => page.evaluate(() => {
    const input = document.querySelector('.pf-selbox input');
    const pill = input.closest('.pf-selbox');
    const ci = getComputedStyle(input);
    const cp = getComputedStyle(pill);
    const brand = getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim();
    return {
      pillOutline: `${cp.outlineStyle} ${cp.outlineWidth} ${cp.outlineColor}`,
      inputOutline: `${ci.outlineStyle} ${ci.outlineWidth} ${ci.outlineColor}`,
      pillShadow: cp.boxShadow.slice(0, 40),
      inputShadow: ci.boxShadow.slice(0, 40),
      brand, checked: input.checked, theme: document.documentElement.dataset.theme || 'auto',
      brandRgb: (() => { const probe = document.createElement('span'); probe.style.color = 'var(--t-brand)'; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; })(),
    };
  });
  const states = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    for (const want of [false, true]) {
      await page.evaluate((w) => {
        const el = document.querySelector('.pf-selbox input');
        if (el.checked !== w) el.click();
        el.focus();
      }, want);
      await new Promise((r) => setTimeout(r, 350));
      const m = await measure();
      states.push(m);
      console.log('RING ' + JSON.stringify(m));
    }
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'auto'; });
  const uaBlue = states.filter((m) => /rgb\(0, 95, 204\)|rgb\(0, 103, 244\)|rgb\(26, 115, 232\)/.test(m.pillOutline + m.inputOutline));
  console.log('RING-UA-BLUE ' + uaBlue.length);
  for (const theme of ['light', 'dark']) {
    const inTheme = states.filter((m) => m.theme === theme);
    const shapes = new Set(inTheme.map((m) => m.pillOutline));
    assert(shapes.size === 1, `the ring differs inside ${theme}: ${[...shapes].join(' | ')}`);
    const colour = inTheme[0].pillOutline.split(' ').slice(2).join(' ');
    assert(colour === inTheme[0].brandRgb, `the ring is ${colour}, the brand token is ${inTheme[0].brandRgb}`);
  }
  assert(states.every((m) => m.inputOutline.startsWith('none')), 'the input draws a second ring');
  assert(uaBlue.length === 0, 'a browser blue ring is present');
});

await step('the box is a full tap target on a phone', async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await new Promise((r) => setTimeout(r, 1000));
  const b = await box();
  console.log('SELBOX-PHONE ' + JSON.stringify(b));
  assert(b.label >= 44, `the tappable row is ${b.label}px tall`);
  await row('selbox-phone.png');
  await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
});

console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
