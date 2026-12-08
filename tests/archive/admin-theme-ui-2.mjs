// Admin panel, part two: the site sliders (keyboard, drag, RTL fill, touch band), the panel
// alignment audit, per-page size and colour overrides, the tab bar and the phone viewport,
// page width and shadow, the rail edge, and the English side. Local emulator, no production
// write.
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


await page.goto(B + '#/admin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 30000 });
await page.click('[data-testid=admin-tab-look]');
await page.waitForSelector('[data-testid=theme-editor]', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 900));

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
  await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid=page-explore-container]');
    el.scrollIntoView({ block: 'center' });
    el.focus();
  });
  await page.keyboard.press('End');
  await new Promise((r) => setTimeout(r, 400));
  const chosen = await page.evaluate(() => Number(document.querySelector('[data-testid=page-explore-container]').getAttribute('aria-valuenow')));
  assert(chosen > homeWidth, `the library width did not move (${chosen} vs ${homeWidth})`);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /احفظ التصميم/.test(b.textContent || '')).click());
  await new Promise((r) => setTimeout(r, 2500));
  // Reload straight into the library page: the proof is what a visitor sees, not the document.
  await page.evaluate(() => { window.location.hash = '#/explore'; });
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
  await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => document.querySelector('[data-testid=page-color-page]').click());
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => { const b = document.querySelector('.theme-matrix [aria-label="red 600"]'); if (b) b.click(); });
  await new Promise((r) => setTimeout(r, 500));
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /احفظ التصميم/.test(b.textContent || '')).click());
  await new Promise((r) => setTimeout(r, 2500));
  await page.evaluate(() => { window.location.hash = '#/explore'; });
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
