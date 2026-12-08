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
// The gate takes the address on its own step and asks for the password on the next one.
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await page.waitForSelector('input[type=password]', { timeout: 30000 });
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
try { await page.waitForSelector('[data-testid=theme-editor]', { timeout: 25000 }); }
catch { console.log('ADMIN-DUMP', JSON.stringify(await page.evaluate(() => ({
  body: (document.body.innerText || '').slice(0, 500),
  hasEditor: Boolean(document.querySelector('[data-testid=theme-editor]')),
  url: location.hash,
})))); throw new Error('no theme editor'); }
await new Promise((r) => setTimeout(r, 800));

await step('the panel opens for an owner and shows the colour workspace', async () => {
  const t = await page.evaluate(() => document.body.innerText);
  assert(t.includes('الألوان والمقاسات'), 'colour section heading missing');
  assert(t.includes('المربع الأول') && t.includes('المربع الرابع'), 'the four tile entries are missing');
  assert(await page.$('[data-testid=theme-mark-preview]'), 'mark preview missing');
  assert(await page.$('[data-testid=theme-presets]'), 'presets missing');
  await (await page.$('[data-testid=theme-editor]')).screenshot({ path: `${SHOTS}/admin-editor-ar.png` });
});

await step('a ready group changes many things and shows up in the fine controls', async () => {
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim());
  await page.click('[data-testid=group-area-brand]');
  await new Promise((r) => setTimeout(r, 400));
  await page.click('[data-testid=set-brand-navy]');
  await new Promise((r) => setTimeout(r, 700));
  const after = await page.evaluate(() => ({
    brand: getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim(),
    accent: getComputedStyle(document.documentElement).getPropertyValue('--t-accent').trim(),
    // the fine control for Brand must now be sitting on the navy swatch the group picked
    selected: (() => {
      const on = document.querySelector('[data-testid=sw-blue-900]');
      return on ? on.className.includes('is-on') : false;
    })(),
    note: document.body.innerText.includes('اتطبقت') || document.body.innerText.includes('applied'),
  }));
  assert(before !== after.brand, 'the group did not change the brand colour');
  assert(after.selected, 'the fine control does not show the group choice');
  assert(after.note, 'the panel did not say the group was applied');
  console.log('GROUP-CHECK ' + JSON.stringify({ before, ...after }));
  // back to the default group so the rest of the run starts from a known state
  await page.click('[data-testid=set-site-default]').catch(() => undefined);
  await new Promise((r) => setTimeout(r, 500));
});

await step('the groups layer works in English and in dark', async () => {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.evaluate(() => { const b = document.querySelector('.appbar .lang'); if (b) b.click(); });
  await new Promise((r) => setTimeout(r, 1200));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: `${SHOTS}/admin-groups-en-dark.png` });
  const before = await page.evaluate(() => document.documentElement.style.getPropertyValue('--t-bg').trim());
  await page.click('[data-testid=group-area-surfaces]');
  await new Promise((r) => setTimeout(r, 400));
  await page.click('[data-testid=set-surfaces-sand]');
  await new Promise((r) => setTimeout(r, 700));
  const after = await page.evaluate(() => ({
    bg: document.documentElement.style.getPropertyValue('--t-bg').trim(),
    label: document.body.innerText.includes('Group') || document.body.innerText.includes('applied'),
    ov: document.documentElement.scrollWidth > window.innerWidth + 1,
  }));
  assert(before !== after.bg, 'the surfaces group did not change the background');
  assert(after.label, 'no confirmation in English');
  assert(!after.ov, 'the panel overflows in dark English');
  console.log('GROUP-EN-DARK ' + JSON.stringify({ before, ...after }));
  await page.screenshot({ path: `${SHOTS}/admin-groups-en-dark-applied.png` });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  // back to Arabic for the steps that follow, whatever the toggle did
  for (let i = 0; i < 4; i++) {
    const cur = await page.evaluate(() => document.documentElement.lang || '');
    if (cur.startsWith('ar')) break;
    await page.evaluate(() => { const b = document.querySelector('.appbar .lang'); if (b) b.click(); });
    await new Promise((r) => setTimeout(r, 900));
  }
});

await step('an area surface is independent of the rest of the page', async () => {
  const before = await page.evaluate(() => ({
    header: getComputedStyle(document.querySelector('.appbar')).backgroundColor,
    card: getComputedStyle(document.querySelector('.panel')).backgroundColor,
  }));
  const picked = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid=token-headerBg]');
    if (!btn) return 'no-token';
    btn.scrollIntoView({ block: 'center' });
    btn.click();
    return 'clicked';
  });
  await new Promise((res) => setTimeout(res, 700));
  const active = await page.evaluate(() => (document.querySelector('.theme-now b') || {}).textContent || '');
  const sw = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=sw-blue-900]');
    if (!el) return 'missing';
    const r = el.getBoundingClientRect();
    const cover = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const info = { rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      bg: getComputedStyle(el).backgroundColor,
      cover: cover ? (cover.className || cover.tagName) : 'none' };
    el.click();
    return info;
  });
  await new Promise((res) => setTimeout(res, 700));
  const after = await page.evaluate(() => ({
    varVal: document.documentElement.style.getPropertyValue('--t-header-bg').trim(),
    header: getComputedStyle(document.querySelector('.appbar')).backgroundColor,
    card: getComputedStyle(document.querySelector('.panel')).backgroundColor,
    saved: (localStorage.getItem('eai:theme') || '').slice(0, 400),
  }));
  console.log('AREA-CHECK ' + JSON.stringify({ picked, active, sw, before, after }));
  assert(picked === 'clicked', 'the header surface token is not in the panel');
  assert(after.header !== before.header, `the header did not change colour (${after.header})`);
  assert(after.card === before.card, 'changing the header also changed the cards');
  // back to the default white so later captures look normal
  await page.evaluate(() => { const el = document.querySelector('[data-testid=sw-white-50]'); if (el) el.click(); });
  await new Promise((res) => setTimeout(res, 400));
});

await step('changing one tile repaints the mark and the tab icon live', async () => {
  const before = await fills();
  await page.evaluate(() => document.querySelector('[data-testid=token-logo4]').click());
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate(() => document.querySelector('[data-testid=sw-red-600]').click());
  await new Promise((r) => setTimeout(r, 400));
  const after = await fills();
  assert(before[3] !== after[3], `tile four did not change (${before[3]})`);
  assert(after[3] === 'rgb(150, 47, 34)', `tile four is ${after[3]}, expected red 600`);
  const ic = await icon();
  assert(ic.includes(encodeURIComponent('#962F22')) || ic.toLowerCase().includes('%23962f22'), 'the tab icon did not follow the tile');
  await (await page.$('[data-testid=theme-editor]')).screenshot({ path: `${SHOTS}/admin-editor-picked.png` });
});

await step('type faces, heading size and motion are real controls', async () => {
  const probe = () => page.evaluate(() => {
    const el = document.createElement('div');
    el.className = 'card';
    document.body.appendChild(el);
    const g = getComputedStyle(el);
    const h = document.querySelector('main h1, .cat-heading, .admin-head h1');
    const out = {
      dur: g.transitionDuration,
      ease: g.transitionTimingFunction,
      prop: g.transitionProperty,
      head: h ? parseFloat(getComputedStyle(h).fontSize) : 0,
      body: getComputedStyle(document.body).fontFamily,
    };
    el.remove();
    return out;
  });
  const setRange = (sel, v) => setSlider(sel.replace(/^\[data-testid=/, '').replace(/\]$/, ''), v);
  const setSelect = async (sel, v) => {
    await page.evaluate((s) => { const h = document.querySelector(s); const b = h && h.querySelector('.pick-btn'); if (b) b.click(); }, sel);
    await new Promise((res) => setTimeout(res, 200));
    await page.evaluate((s, val) => {
      const h = document.querySelector(s);
      const items = h ? h.querySelectorAll('.pick-item') : [];
      const t = items[Number(val)];
      if (t) t.click();
    }, sel, v);
    await new Promise((res) => setTimeout(res, 250));
  };
  const toggle = (sel, want) => page.evaluate((s, w) => {
    const el = document.querySelector(s);
    if (el.checked !== w) el.click();
  }, sel, want);
  const wait = () => new Promise((res) => setTimeout(res, 350));

  const base = await probe();
  assert(base.dur === '0.16s', `default motion length is ${base.dur}`);

  await setRange('[data-testid=shape-motion]', 400); await wait();
  const slow = await probe();
  assert(slow.dur === '0.4s', `motion length did not reach the page (${slow.dur})`);

  await setSelect('[data-testid=shape-ease]', 2); await wait();
  const eased = await probe();
  assert(/cubic-bezier\(0\.1,\s*0\.9,\s*0\.2,\s*1\)/.test(eased.ease), `motion curve did not reach the page (${eased.ease})`);

  await setSelect('[data-testid=shape-level]', 0); await wait();
  const subtle = await probe();
  assert(Math.abs(parseFloat(subtle.dur) - 0.24) < 0.01, `motion strength did not scale the length (${subtle.dur})`);

  await toggle('[data-testid=shape-surfaces]', false); await wait();
  const quiet = await probe();
  assert(!/transform/.test(quiet.prop), `card lift survived the surface switch (${quiet.prop})`);

  await setRange('[data-testid=head-scale]', 115); await wait();
  const big = await probe();
  const ratio = base.head > 0 ? big.head / base.head : 0;
  assert(Math.abs(ratio - 1.15) < 0.05, `heading size did not scale headings (${base.head} -> ${big.head})`);

  await setSelect('[data-testid=font-text]', 2); await wait();
  const serif = await probe();
  assert(/Naskh|Times New Roman/.test(serif.body), `text face did not reach the page (${serif.body})`);

  console.log('MOTION-CHECK ' + JSON.stringify({ base, slow, eased, subtle, quiet, big: big.head, serif: serif.body.slice(0, 60) }));

  await setRange('[data-testid=shape-motion]', 160);
  await setSelect('[data-testid=shape-ease]', 0);
  await setSelect('[data-testid=shape-level]', 1);
  await toggle('[data-testid=shape-surfaces]', true);
  await setRange('[data-testid=head-scale]', 100);
  await setSelect('[data-testid=font-text]', 0);
  await wait();
});

// Layout order/visibility is held back until its show/hide check passes; see WORK-LEDGER.md.

await step('no native menu, picker or checkbox is left in the panel', async () => {
  const natives = await page.evaluate(() => {
    const root = document.querySelector('[data-testid=theme-editor]') || document;
    return {
      selects: root.querySelectorAll('select').length,
      colors: root.querySelectorAll('input[type=color]').length,
      checks: root.querySelectorAll('input[type=checkbox], input[type=radio]').length,
      files: root.querySelectorAll('input[type=file]').length,
      dates: root.querySelectorAll('input[type=date], input[type=time]').length,
    };
  });
  console.log('NATIVE-SWEEP ' + JSON.stringify(natives));
  assert(natives.selects === 0, `${natives.selects} native selects remain`);
  assert(natives.colors === 0, `${natives.colors} native colour dialogs remain`);
  assert(natives.checks === 0, `${natives.checks} native checkboxes or radios remain`);
  assert(natives.files === 0, `${natives.files} native file inputs remain`);
  assert(natives.dates === 0, `${natives.dates} native date or time pickers remain`);
});

await step('the switch is the site\'s own control and works from the keyboard', async () => {
  const before = await page.evaluate(() => ({
    role: (document.querySelector('[data-testid=shape-favicon]') || {}).getAttribute ? document.querySelector('[data-testid=shape-favicon]').getAttribute('role') : '',
    checked: document.querySelector('[data-testid=shape-favicon]').getAttribute('aria-checked'),
    box: (() => { const r = document.querySelector('[data-testid=shape-favicon]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    icon: (document.querySelector('link[rel="icon"]') || {}).href || '',
  }));
  await page.evaluate(() => { const el = document.querySelector('[data-testid=shape-favicon]'); el.focus(); });
  await page.keyboard.press('Space');
  await new Promise((res) => setTimeout(res, 400));
  const after = await page.evaluate(() => ({
    checked: document.querySelector('[data-testid=shape-favicon]').getAttribute('aria-checked'),
    icon: (document.querySelector('link[rel="icon"]') || {}).href || '',
    focused: document.activeElement === document.querySelector('[data-testid=shape-favicon]'),
  }));
  console.log('SWITCH-CHECK ' + JSON.stringify({ before, after }));
  assert(before.role === 'switch', `the switch does not announce itself as a switch (${before.role})`);
  assert(before.box[0] >= 44 && before.box[1] >= 44, `the switch is ${before.box.join('x')}, under the 44px floor`);
  assert(before.checked !== after.checked, 'Space did not toggle the switch');
  assert(after.focused, 'the switch lost focus after toggling');
  // put it back
  await page.evaluate(() => { const el = document.querySelector('[data-testid=shape-favicon]'); if (el.getAttribute('aria-checked') === 'false') el.click(); });
  await new Promise((res) => setTimeout(res, 300));
});

await step('the colour picker opens the panel\'s own popover and paints the choice', async () => {
  // work on the header surface token, so the check reads the token this picker is painting
  await page.evaluate(() => { const t = document.querySelector('[data-testid=token-headerBg]'); if (t) t.click(); });
  await new Promise((res) => setTimeout(res, 400));
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-header-bg').trim());
  await page.evaluate(() => { const b = document.querySelector('[data-testid=theme-free-color]'); if (b) b.click(); });
  await new Promise((res) => setTimeout(res, 350));
  const opened = await page.evaluate(() => ({
    pop: !!document.querySelector('.theme-color-pop'),
    swatches: document.querySelectorAll('.theme-color-pop-sw').length,
    nativeColor: document.querySelectorAll('input[type=color]').length,
  }));
  await page.evaluate(() => { const b = document.querySelector('[data-testid=pop-blue-900]'); if (b) b.click(); });
  await new Promise((res) => setTimeout(res, 450));
  const after = await page.evaluate(() => ({
    val: getComputedStyle(document.documentElement).getPropertyValue('--t-header-bg').trim(),
    closed: !document.querySelector('.theme-color-pop'),
  }));
  console.log('COLOR-CHECK ' + JSON.stringify({ before, opened, after }));
  assert(opened.pop, 'the colour button did not open a popover');
  assert(opened.swatches > 40, `the popover shows only ${opened.swatches} colours`);
  assert(opened.nativeColor === 0, 'a native colour input is still in the page');
  assert(after.val !== before, `the picked colour did not reach the page (${after.val})`);
  assert(after.closed, 'the popover stayed open after picking');
  await page.evaluate(() => { const el = document.querySelector('[data-testid=sw-white-50]'); if (el) el.click(); });
  await new Promise((res) => setTimeout(res, 300));
});

await step('the owner reorders and hides his dashboard blocks, and gets them back', async () => {
  const pos = () => page.evaluate(() => {
    const y = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return -1;
      return Math.round(el.getBoundingClientRect().top + window.scrollY);
    };
    return { counts: y('[data-testid=user-counts]'), doors: y('[data-testid=admin-quick]'), defaults: y('[data-testid=site-defaults]') };
  });
  const openTab = async (name) => {
    await page.evaluate((n) => { const t = document.querySelector(`[data-testid=admin-tab-${n}]`); if (t) t.click(); }, name);
    await new Promise((res) => setTimeout(res, 450));
  };
  const clickLay = async (id) => {
    await page.evaluate((x) => { const b = document.querySelector(`[data-testid=${x}]`); if (b && !b.disabled) b.click(); }, id);
    await new Promise((res) => setTimeout(res, 450));
  };
  const shown = () => page.evaluate(() => {
    const el = document.querySelector('[data-testid=user-counts]');
    if (!el) return 'absent';
    const s = getComputedStyle(el);
    return s.display === 'none' || s.visibility === 'hidden' ? 'hidden' : 'visible';
  });

  await openTab('overview');
  const before = await pos();

  await openTab('look');
  await clickLay('lay-hide-counts');
  await openTab('overview');
  const afterHide = await shown();
  await openTab('look');
  const label = await page.evaluate(() => (document.querySelector('[data-testid=lay-hide-counts]') || {}).textContent || '');
  await clickLay('lay-hide-counts');
  await openTab('overview');
  const afterShow = await shown();

  await openTab('look');
  await clickLay('lay-up-defaults');
  await openTab('overview');
  const after = await pos();

  console.log('LAYOUT-CHECK ' + JSON.stringify({ before, afterHide, label, afterShow, after }));
  assert(afterHide === 'hidden', `hiding a block left it ${afterHide}`);
  assert(afterShow === 'visible', `showing the block again left it ${afterShow} (button said "${label}")`);
  assert(before.defaults > before.doors && before.doors > before.counts, 'blocks did not start in their natural order');
  assert(after.defaults < after.doors, 'moving a block up did not move it up the page');

  await openTab('look');
  await clickLay('lay-down-defaults');
  await openTab('overview');
  const restored = await pos();
  assert(restored.defaults > restored.doors, 'the block did not go back down');
});

await step('save writes the theme', async () => {
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /احفظ التصميم/.test(b.textContent || '')).click());
  try {
    await page.waitForFunction(() => /اتحفظ|Saved/.test(document.body.textContent || ''), { timeout: 20000 });
  } catch (e) {
    const dump = await page.evaluate(() => document.body.innerText);
    console.log('SAVE-DUMP ' + JSON.stringify(dump.slice(0, 700)));
    throw e;
  }
});

await step('the change survives a reload and is in the saved theme', async () => {
  await page.reload({ waitUntil: 'networkidle2' });
  // The last tab is remembered, so the workspace is already open after the reload.
  await page.waitForSelector('[data-testid=theme-editor]', { timeout: 25000 });
  await page.evaluate(() => { const t = document.querySelector('[data-testid=admin-tab-look]'); if (t) t.click(); });
  await new Promise((r) => setTimeout(r, 1500));
  const after = await fills();
  assert(after[3] === 'rgb(150, 47, 34)', `after reload tile four is ${after[3]}`);
  const doc = await fetch(`${FS}/meta/theme?key=${KEY}`).then((r) => r.json());
  const saved = doc?.fields?.tokens?.mapValue?.fields?.logo4?.mapValue?.fields;
  assert(saved && saved.shade.stringValue === '600' && saved.family.stringValue === 'red', 'saved theme does not carry tile four as red 600');
  await page.screenshot({ path: `${SHOTS}/admin-after-reload.png`, clip: { x: 0, y: 0, width: 1440, height: 90 } });
});


console.log('page errors', errors.length);
for (const [s, n] of out) console.log(s, n);
await browser.close();
server.close();
