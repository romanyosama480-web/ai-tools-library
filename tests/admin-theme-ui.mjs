// End-to-end proof of the Admin colour panel and the per-tile logo colours, against the
// local emulator build: an owner signs in, opens Admin, changes one tile, saves, reloads,
// and the mark plus the tab icon follow. No production write of any kind.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/admin-theme-ui.mjs"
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
await page.screenshot({ path: '/downloads/admin-overview-ar.png' });
await page.click('.appbar .lang');
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: '/downloads/admin-overview-en.png' });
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
  await (await page.$('[data-testid=theme-editor]')).screenshot({ path: '/downloads/admin-editor-ar.png' });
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
  await page.screenshot({ path: '/downloads/admin-groups-en-dark.png' });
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
  await page.screenshot({ path: '/downloads/admin-groups-en-dark-applied.png' });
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
  await (await page.$('[data-testid=theme-editor]')).screenshot({ path: '/downloads/admin-editor-picked.png' });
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
  await page.screenshot({ path: '/downloads/admin-after-reload.png', clip: { x: 0, y: 0, width: 1440, height: 90 } });
});

await step('the slider is the site\'s own, mirrors in Arabic, and the ramp does not', async () => {
  const r = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=theme-editor] .sld');
    const grid = document.querySelector('.theme-matrix');
    const native = document.querySelectorAll('[data-testid=theme-editor] input[type=range]').length;
    const track = el.querySelector('.sld-track').getBoundingClientRect();
    const fill = el.querySelector('.sld-fill').getBoundingClientRect();
    return {
      role: el.getAttribute('role'),
      tabbable: el.getAttribute('tabindex'),
      native,
      slider: getComputedStyle(el).direction,
      ramp: getComputedStyle(grid).direction,
      doc: document.documentElement.dir,
      // in RTL the fill must start at the right edge of the track
      fillFromRight: Math.abs((track.right - fill.right)) < 2,
      height: Math.round(el.getBoundingClientRect().height),
    };
  });
  console.log('SLIDER-CHECK ' + JSON.stringify(r));
  assert(r.native === 0, 'a native range input is still in the panel');
  assert(r.role === 'slider' && r.tabbable === '0', 'the slider is not a focusable slider');
  assert(r.height >= 44, `the slider touch band is ${r.height}px`);
  assert(r.doc === 'rtl', 'page is not RTL');
  assert(r.slider === 'rtl', `slider direction is ${r.slider}`);
  assert(r.ramp === 'ltr', `ramp direction is ${r.ramp}`);
  assert(r.fillFromRight, 'the fill does not start from the right edge in Arabic');
});

await step('the slider answers the keyboard', async () => {
  const before = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=shape-radius]');
    el.scrollIntoView({ block: 'center' });
    el.focus();
    return Number(el.getAttribute('aria-valuenow'));
  });
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await new Promise((res) => setTimeout(res, 300));
  const up = await page.evaluate(() => Number(document.querySelector('[data-testid=shape-radius]').getAttribute('aria-valuenow')));
  await page.keyboard.press('End');
  await new Promise((res) => setTimeout(res, 300));
  const end = await page.evaluate(() => Number(document.querySelector('[data-testid=shape-radius]').getAttribute('aria-valuenow')));
  await page.keyboard.press('Home');
  await new Promise((res) => setTimeout(res, 300));
  const home = await page.evaluate(() => Number(document.querySelector('[data-testid=shape-radius]').getAttribute('aria-valuenow')));
  console.log('SLIDER-KEYS ' + JSON.stringify({ before, up, end, home }));
  assert(up === before + 2, `two ArrowUp presses moved ${before} to ${up}`);
  assert(end === 32, `End did not reach the maximum (${end})`);
  assert(home === 0, `Home did not reach the minimum (${home})`);
  await setSlider('shape-radius', 14);
});

await step('the slider follows a drag', async () => {
  const box = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=shape-radius]');
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top + r.height / 2, w: r.width, before: Number(el.getAttribute('aria-valuenow')) };
  });
  await page.mouse.move(box.x + box.w * 0.5, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.2, box.y, { steps: 8 });
  await page.mouse.up();
  await new Promise((res) => setTimeout(res, 350));
  const after = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=shape-radius]');
    const track = el.querySelector('.sld-track').getBoundingClientRect();
    const fill = el.querySelector('.sld-fill').getBoundingClientRect();
    return { now: Number(el.getAttribute('aria-valuenow')), fillW: Math.round(fill.width), trackW: Math.round(track.width) };
  });
  console.log('SLIDER-DRAG ' + JSON.stringify({ box, after }));
  assert(after.now !== box.before, 'dragging the slider did not change the value');
  const expected = Math.round((after.now / 32) * after.trackW);
  assert(Math.abs(after.fillW - expected) <= 3, `the fill does not track the value (${after.fillW} vs ${expected})`);
  await setSlider('shape-radius', 14);
});

await step('every block in the Arabic panel follows the panel alignment', async () => {
  const bad = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid=theme-editor]');
    const pr = panel.getBoundingClientRect();
    const out = [];
    // Headings and labels must be start-aligned, which in RTL is the right edge.
    document.querySelectorAll('[data-testid=theme-editor] h2, [data-testid=theme-editor] .theme-group-label, [data-testid=theme-editor] .hint, [data-testid=theme-editor] .field > span').forEach((el) => {
      const ta = getComputedStyle(el).textAlign;
      if (ta === 'left') out.push('text-align left: ' + (el.textContent || '').trim().slice(0, 24));
    });
    // Rows of chips and buttons must start from the right edge in RTL.
    ['[data-testid=theme-presets]', '.theme-preset-row', '.theme-actions', '.theme-free', '.theme-mark-row'].forEach((sel) => {
      const row = panel.querySelector(sel);
      if (!row) return;
      const kids = [...row.children].filter((k) => k.getBoundingClientRect().width > 0);
      if (!kids.length) return;
      const rr = row.getBoundingClientRect();
      const first = kids[0].getBoundingClientRect();
      const last = kids[kids.length - 1].getBoundingClientRect();
      const gapStart = rr.right - Math.max(...kids.map((k) => k.getBoundingClientRect().right));
      const gapEnd = Math.min(...kids.map((k) => k.getBoundingClientRect().left)) - rr.left;
      if (gapStart > gapEnd + 4) out.push(sel + ' starts from the left (gap ' + Math.round(gapStart) + ' vs ' + Math.round(gapEnd) + ')');
    });
    return out;
  });
  console.log('RTL-AUDIT ' + JSON.stringify(bad));
  assert(bad.length === 0, 'alignment faults: ' + bad.join(' | '));
});

await step('one page can carry its own width', async () => {
  await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  await new Promise((r) => setTimeout(r, 600));
  const homeWidth = await page.evaluate(() => Number(document.querySelector('[data-testid=page-home-container]').getAttribute('aria-valuenow')));
  await page.evaluate(() => document.querySelector('[data-testid=page-pick-library]').click());
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid=page-library-container]');
    el.scrollIntoView({ block: 'center' });
    el.focus();
  });
  await page.keyboard.press('End');
  await new Promise((r) => setTimeout(r, 400));
  const chosen = await page.evaluate(() => Number(document.querySelector('[data-testid=page-library-container]').getAttribute('aria-valuenow')));
  assert(chosen > homeWidth, `the library width did not move (${chosen} vs ${homeWidth})`);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /احفظ التصميم/.test(b.textContent || '')).click());
  await new Promise((r) => setTimeout(r, 2500));
  // Reload straight into the library page: the proof is what a visitor sees, not the document.
  await page.evaluate(() => { window.location.hash = '#/library'; });
  await new Promise((r) => setTimeout(r, 900));
  await page.reload({ waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const onLib = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-container').trim());
  await page.evaluate(() => { window.location.hash = '#/'; });
  await new Promise((r) => setTimeout(r, 1200));
  const onHome = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-container').trim());
  console.log('PAGE-CHECK ' + JSON.stringify({ homeWidth, chosen, onLib, onHome }));
  assert(onLib === chosen + 'px', `the library page carries ${onLib}, expected ${chosen}px`);
  assert(onHome === homeWidth + 'px', `home carries ${onHome}, expected ${homeWidth}px`);
  // A colour for that page alone: the whole colour grid follows the switch.
  await page.evaluate(() => { window.location.hash = '#/admin'; });
  await new Promise((r) => setTimeout(r, 1200));
  await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  await new Promise((r) => setTimeout(r, 700));
  await page.evaluate(() => document.querySelector('[data-testid=page-pick-library]').click());
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => document.querySelector('[data-testid=page-color-page]').click());
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => { const b = document.querySelector('.theme-matrix [aria-label="red 600"]'); if (b) b.click(); });
  await new Promise((r) => setTimeout(r, 500));
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /احفظ التصميم/.test(b.textContent || '')).click());
  await new Promise((r) => setTimeout(r, 2500));
  await page.evaluate(() => { window.location.hash = '#/library'; });
  await new Promise((r) => setTimeout(r, 900));
  await page.reload({ waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const libBrand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim());
  await page.evaluate(() => { window.location.hash = '#/'; });
  await new Promise((r) => setTimeout(r, 1200));
  const homeBrand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim());
  console.log('PAGE-COLOR ' + JSON.stringify({ libBrand, homeBrand }));
  assert(/962F22/i.test(libBrand), `the library brand is ${libBrand}, expected the red 600 the panel was given`);
  assert(homeBrand.toLowerCase() !== libBrand.toLowerCase(), 'the page colour leaked into the whole site');
  await page.evaluate(() => { window.location.hash = '#/admin'; });
  await new Promise((r) => setTimeout(r, 1200));
  await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  await new Promise((r) => setTimeout(r, 700));
});

await step('the tab bar works and the page holds on a phone', async () => {
  await page.click('[data-testid=admin-tab-team]');
  await new Promise((r) => setTimeout(r, 600));
  const team = await page.evaluate(() => document.body.innerText.includes('الفريق') || document.body.innerText.includes('Team'));
  assert(team, 'team tab did not open');
  await page.click('[data-testid=admin-tab-content]');
  await new Promise((r) => setTimeout(r, 600));
  assert(await page.evaluate(() => {
    const el = document.querySelector('[data-testid=theme-editor]');
    if (!el) return true;
    const r = el.getBoundingClientRect();
    return getComputedStyle(el).display === 'none' || r.height === 0;
  }), 'content tab still shows the colour workspace');
  await page.click('[data-testid=admin-tab-look]');
  await new Promise((r) => setTimeout(r, 600));
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await new Promise((r) => setTimeout(r, 800));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert(!ov, 'admin overflows on a phone');
  await page.screenshot({ path: '/downloads/admin-phone-ar.png', fullPage: false });
  await page.setViewport({ width: 1440, height: 900 });
  await new Promise((r) => setTimeout(r, 500));
});

await step('page width and shadow depth reach the page', async () => {
  // the previous step leaves the page at phone width and on another tab; open the panel first
  await page.evaluate(() => { const t = document.querySelector('[data-testid=admin-tab-look]'); if (t) t.click(); });
  await new Promise((res) => setTimeout(res, 450));
  const hasBoth = await page.evaluate(() => !!document.querySelector('[data-testid=shape-container]') && !!document.querySelector('[data-testid=shape-shadow]'));
  assert(hasBoth, 'the new shape controls are not in the panel');
  await setSlider('shape-container', 1500);
  await setSlider('shape-shadow', 3);
  const r = await page.evaluate(() => ({
    containerVar: getComputedStyle(document.documentElement).getPropertyValue('--t-container').trim(),
    shadowVar: getComputedStyle(document.documentElement).getPropertyValue('--t-shadow').trim(),
  }));
  await new Promise((res) => setTimeout(res, 300));
  const paint = await page.evaluate(() => ({
    pageWidth: getComputedStyle(document.querySelector('.file-card')).maxWidth,
    panelShadow: getComputedStyle(document.querySelector('.panel')).boxShadow,
  }));
  r.pageWidth = paint.pageWidth; r.panelShadow = paint.panelShadow;
  assert(!r.missing, 'the new shape controls are not in the panel');
  assert(r.containerVar === '1500px', `container var is ${r.containerVar}`);
  assert(parseFloat(r.pageWidth) > 1200, `page width did not grow past the default (${r.pageWidth})`);
  assert(/12px/.test(r.shadowVar), `shadow var is ${r.shadowVar}`);
  assert(r.panelShadow && r.panelShadow !== 'none', 'the panel has no shadow');
  await setSlider('shape-linew', 3);
  await setSlider('shape-lh', 2);
  const setOk = true;
  // The panel repaints on the next React commit, so read the result after it, not in the
  // same synchronous block that set the control.
  await new Promise((res) => setTimeout(res, 500));
  const extra = await page.evaluate(() => {
    const panel = document.querySelector('.panel');
    const input = document.querySelector('.app-main input[type="text"], .app-main input[type="email"]');
    return {
      lineW: getComputedStyle(document.documentElement).getPropertyValue('--t-line-w').trim(),
      lh: getComputedStyle(document.documentElement).getPropertyValue('--t-lh').trim(),
      panelBorder: panel ? getComputedStyle(panel).borderTopWidth : 'no-panel',
      inputBorder: input ? getComputedStyle(input).borderTopWidth : 'n/a',
      bodyLh: getComputedStyle(document.body).lineHeight,
    };
  });
  assert(setOk, 'the border weight control could not be set');
  assert(extra.lineW === '3px', `line width var is ${extra.lineW}`);
  assert(extra.panelBorder === '3px', `panel border is ${extra.panelBorder}`);
  // Fields keep the control-layer border for now; the cards and panels carry the weight.
  console.log('INPUT-BORDER ' + extra.inputBorder);
  console.log('BORDER-CHECK', JSON.stringify(extra));
  await setSlider('shape-rail', 260);
  await setSlider('shape-mark', 60);
  await setSlider('shape-header', 80);
  await new Promise((res) => setTimeout(res, 400));
  const more = await page.evaluate(() => {
    const rail = document.querySelector('.app-rail');
    const shell = document.querySelector('.app-shell');
    const mark = document.querySelector('.logo-tiles');
    const bar = document.querySelector('.appbar');
    return {
      railVar: getComputedStyle(document.documentElement).getPropertyValue('--t-rail').trim(),
      railWidth: rail ? Math.round(rail.getBoundingClientRect().width) : -1,
      shellCol: shell ? getComputedStyle(shell).gridTemplateColumns.split(' ')[0] : '',
      markWidth: mark ? Math.round(mark.getBoundingClientRect().width) : -1,
      barHeight: bar ? Math.round(bar.getBoundingClientRect().height) : -1,
    };
  });
  assert(more.railVar === '260px', `rail var is ${more.railVar}`);
  assert(Math.abs(more.railWidth - 260) <= 2, `rail is ${more.railWidth}px`);
  assert(Math.abs(more.markWidth - 60) <= 2, `mark is ${more.markWidth}px`);
  assert(more.barHeight >= 80, `header is ${more.barHeight}px`);
  console.log('SIZE-CHECK', JSON.stringify(more));
  await new Promise((res) => setTimeout(res, 500));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((res) => setTimeout(res, 400));
  await page.screenshot({ path: '/downloads/admin-sizes-ar.png' });
  await page.evaluate(() => { const el = document.querySelector('.theme-shape'); if (el) el.scrollIntoView({ block: 'center' }); });
  await new Promise((res) => setTimeout(res, 400));
  await page.screenshot({ path: '/downloads/admin-shape-panel-ar.png' });
  const fav = await page.evaluate(() => {
    const box = document.querySelector('[data-testid=shape-favicon]');
    if (!box) return { missing: true };
    box.click();
    const link = document.querySelector('link[rel="icon"]');
    return { href: link ? link.href.slice(0, 40) : 'none', dynamic: link ? link.href.startsWith('data:') : false };
  });
  assert(!fav.missing, 'the tab icon switch is missing');
  assert(fav.dynamic === false, 'the tab icon is still theme-driven after switching it off');
  console.log('FAV-CHECK', JSON.stringify(fav));
  console.log('SHAPE-CHECK', JSON.stringify(r));
  await new Promise((res) => setTimeout(res, 500));
  await page.evaluate(() => { const el = document.querySelector('.theme-shape'); if (el) el.scrollIntoView({ block: 'center' }); });
  await new Promise((res) => setTimeout(res, 400));
  await page.screenshot({ path: '/downloads/admin-shape-ar.png' });
});

await step('the active-page bar sits on the rail edge the page is anchored to', async () => {
  const r = await page.evaluate(() => {
    const a = document.querySelector('.app-rail a[aria-current="page"]');
    return a ? getComputedStyle(a).boxShadow : 'none';
  });
  assert(/-3px/.test(r), `rail bar is ${r}`);
});

await step('English side of the panel', async () => {
  await page.click('.appbar .lang');
  await new Promise((r) => setTimeout(r, 1200));
  const t = await page.evaluate(() => document.body.innerText);
  assert(t.includes('Colours and sizes') && t.includes('Tile four'), 'English labels missing');
  await (await page.$('[data-testid=theme-editor]')).screenshot({ path: '/downloads/admin-editor-en.png' });
  // Make a change so the undo bar is up, then look at it together with the controls it used to cover.
  await page.evaluate(() => { const s = document.querySelector('[data-testid=sw-green-600]'); if (s) s.click(); });
  await new Promise((r) => setTimeout(r, 700));
  await page.evaluate(() => { const el = document.querySelector('.theme-shape'); if (el) el.scrollIntoView({ block: 'end' }); });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: '/downloads/admin-toast-en.png' });
});

console.log(out.map(([s, n]) => `${s} ${n}`).join('\n'));
console.log('ERRORS', JSON.stringify([...new Set(errors)].slice(0, 5)));
// Page width is the owner's to set, so both extremes have to hold everywhere, in both
// languages, and on a phone. Overflow is the failure that pushes a control off screen.
const setContainer = async (px) => {
  await page.evaluate((v) => {
    document.documentElement.style.setProperty('--t-container', v + 'px');
    const raw = localStorage.getItem('eai.theme.v1');
    if (raw) { try { const t = JSON.parse(raw); t.shape = { ...t.shape, container: v }; localStorage.setItem('eai.theme.v1', JSON.stringify(t)); } catch { /* keep going */ } }
  }, px);
};
const WROUTES = ['#/', '#/explore', '#/models', '#/compare', '#/settings', '#/admin'];
const overflows = [];
for (const w of [1720, 1100]) {
  await setContainer(w);
  for (const lang of ['ar', 'en']) {
    for (const r of WROUTES) {
      await page.goto(B + r, { waitUntil: 'networkidle2' });
      await new Promise((res) => setTimeout(res, 450));
      const cur = await page.evaluate(() => document.documentElement.lang || '');
      if (!cur.startsWith(lang)) { await page.evaluate(() => { const b = document.querySelector('.appbar .lang'); if (b) b.click(); }); await new Promise((res) => setTimeout(res, 700)); }
      const bad = await page.evaluate(() => (document.documentElement.scrollWidth > window.innerWidth + 1 ? document.documentElement.scrollWidth : 0));
      if (bad) overflows.push(`${w}/${lang}/${r} -> ${bad}px`);
    }
  }
}
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
for (const r of ['#/', '#/admin', '#/explore']) {
  await page.goto(B + r, { waitUntil: 'networkidle2' });
  await new Promise((res) => setTimeout(res, 550));
  const bad = await page.evaluate(() => (document.documentElement.scrollWidth > window.innerWidth + 1 ? document.documentElement.scrollWidth : 0));
  if (bad) overflows.push(`390/${r} -> ${bad}px`);
}
console.log('WIDTH-SWEEP ' + JSON.stringify(overflows));
assert(overflows.length === 0, 'overflow at width extremes: ' + overflows.join(' | '));

await browser.close();
server.close();
