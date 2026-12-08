// Per-page colours: a colour set for one page shows on that page and nowhere else, the
// page it was set on keeps it across a route change, and Clear puts the page back on the
// site colour. Nothing here touches the site tokens: at rest every page carries the same one.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/page-colors.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4176;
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

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
const B = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };

// ---------- one owner session ----------
await page.goto(B + '#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => /حساب جديد|Create account|Sign up/i.test(x.textContent || ''));
  if (tab) tab.click();
});
await wait(300);
await page.evaluate(() => { const b = document.querySelector('[data-testid=opt-google-email]'); if (b) b.click(); });
await page.waitForSelector('input[type=email]', { timeout: 30000 });
await page.type('input[type=email]', OWNER_EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await wait(4000);
const user = await admin.auth().getUserByEmail(OWNER_EMAIL);
await admin.auth().updateUser(user.uid, { emailVerified: true });
await fetch(`${FS}/meta/owners`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { owners: { arrayValue: { values: [{ stringValue: user.uid }] } } } }),
});
await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => /أكدت البريد|verified it, refresh|refresh status/i.test(b.textContent || ''));
  if (el) el.click();
});
await page.waitForFunction(() => /تسجيل الخروج|Sign out/.test(document.body.innerText), { timeout: 45000 });
await wait(1500);

// Hash navigation, not a reload: one page app, and the route is what decides which page's
// colours are in force.
const hashTo = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await wait(350); };
const openEditor = async () => {
  await hashTo('#/admin');
  await page.waitForSelector('[data-testid=admin-tabs]', { timeout: 40000 });
  if (!(await page.evaluate(() => !!document.querySelector('[data-testid=token-brand]')))) {
    await page.evaluate(() => document.querySelector('[data-testid=admin-tab-look]').click());
  }
  await page.waitForSelector('[data-testid=token-brand]', { timeout: 40000 });
  await wait(300);
};
// The colour in force right now, read off the root the theme writes to.
const brand = () => page.evaluate(() => {
  const root = document.documentElement;
  return {
    page: root.dataset.page || '',
    inline: (root.style.getPropertyValue('--t-brand') || '').trim(),
    used: getComputedStyle(root).getPropertyValue('--t-brand').trim(),
  };
});
const brandOn = async (where) => { await hashTo('#/' + where); return brand(); };
const gotoPage = async (where) => {
  await hashTo('#/' + where);
  const sel = where === 'explore' ? '.lib-item' : where === 'news' ? '.field input, .news-card, .card' : '.pf-tag, .card';
  try { await page.waitForSelector(sel, { timeout: 20000 }); } catch { /* the route is what matters, not a card */ }
  await wait(350);
};

// ---------- the two pages start on the same colour ----------
await gotoPage('explore');
const siteExplore = await brand();
await gotoPage('home');
const siteHome = await brand();
ok(siteExplore.used && siteExplore.used === siteHome.used,
  `at rest explore (${siteExplore.used}) and home (${siteHome.used}) do not share one brand colour`);

// ---------- set a colour for explore only ----------
await openEditor();
await page.evaluate(() => document.querySelector('[data-testid=page-color-page]').click());
await wait(200);
await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
await wait(200);
await page.evaluate(() => document.querySelector('[data-testid=token-brand]').click());
await wait(300);
const swatches = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="sw-"]')].map((el) => ({ id: el.getAttribute('data-testid'), bg: getComputedStyle(el).backgroundColor })));
if (!swatches.length) throw new Error('no colour swatches on the palette');
// A saturated shade, so the change is visible in a capture as well as in the value.
const rgb = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || ''); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
const siteRgb = rgb(siteHome.used) || [0, 0, 0];
const dist = (c) => { const v = rgb(c); return v ? Math.abs(v[0] - siteRgb[0]) + Math.abs(v[1] - siteRgb[1]) + Math.abs(v[2] - siteRgb[2]) : -1; };
const mid = swatches.filter((s) => /-(600|700|800)$/.test(s.id) && rgb(s.bg));
const target = (mid.length ? mid : swatches.filter((s) => rgb(s.bg))).sort((a, b) => dist(b.bg) - dist(a.bg))[0] || swatches[0];
await page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`).click(), target.id);
await wait(400);
const afterPick = await brand();
// What the swatch itself carries: the colour the page should now show.
const pickedHex = (() => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(target.bg || '');
  return m ? '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase() : '';
})();
const stored = () => page.evaluate(() => {
  try { const t = JSON.parse(localStorage.getItem('eai.theme.v1') || '{}'); return t?.shape?.pageTokens || {}; } catch { return 'unreadable'; }
});
console.log('PAGECOLOR-STORED-AFTER-PICK ' + JSON.stringify(await stored()));
// The page target must not touch the site: the editor's own page keeps the site colour.
ok(afterPick.used === siteHome.used,
  `picking a colour for explore also changed the page I was on (${afterPick.used} vs site ${siteHome.used})`);

const pageExplore = await brandOn('explore');
await wait(400);
await page.screenshot({ path: '/downloads/page-colour-explore.png' });
const pageHome = await brandOn('home');
const pageNews = await brandOn('news');
await page.screenshot({ path: '/downloads/page-colour-home.png' });
console.log('PAGECOLOR-ROW ' + JSON.stringify({ swatch: target.id, site: siteHome.used, picked: afterPick.used, explore: pageExplore.used, home: pageHome.used, news: pageNews.used }));
ok(pickedHex.length === 7, `could not read a colour off ${target.id} (${target.bg})`);
ok(pageExplore.used.toUpperCase() === pickedHex, `explore shows ${pageExplore.used}, not the colour that was set for it (${pickedHex})`);
ok(pageExplore.inline.toUpperCase() === pickedHex, `explore's inline brand is ${pageExplore.inline}, not ${pickedHex}`);
ok(pageHome.used === siteHome.used, `home changed to ${pageHome.used} when only explore was set (site is ${siteHome.used})`);
ok(pageNews.used === siteHome.used, `news changed to ${pageNews.used} when only explore was set (site is ${siteHome.used})`);

// ---------- the page keeps it when you come back, and a reload too ----------
await gotoPage('explore');
const backAgain = await brand();
ok(backAgain.used.toUpperCase() === pickedHex, `explore lost its colour on the way back (${backAgain.used})`);

// ---------- the colour survives a save and a full reload ----------
const saveThemeNow = async () => {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.theme-actions button')].find((x) => /احفظ التصميم|Save theme/.test(x.textContent || ''));
    if (!b) throw new Error('no save button');
    b.click();
  });
  await wait(2500);
};
await openEditor();
await saveThemeNow();
await page.reload({ waitUntil: 'networkidle2' });
await wait(2500);
const reloadedExplore = await brandOn('explore');
const reloadedHome = await brandOn('home');
console.log('PAGECOLOR-RELOADED ' + JSON.stringify({ explore: reloadedExplore.used, home: reloadedHome.used }));
ok(reloadedExplore.used.toUpperCase() === pickedHex, `after a save and a reload, explore is ${reloadedExplore.used}, not ${pickedHex}`);
ok(reloadedHome.used === siteHome.used, `after a save and a reload, home is ${reloadedHome.used}, not the site colour ${siteHome.used}`);

// ---------- clear puts the page back on the site colour ----------
await openEditor();
await page.evaluate(() => document.querySelector('[data-testid=page-pick-explore]').click());
await wait(250);
const clearEnabled = await page.evaluate(() => { const b = document.querySelector('[data-testid=page-colors-clear]'); return b ? !b.disabled : 'absent'; });
ok(clearEnabled === true, 'Clear is disabled while explore carries a colour of its own');
await page.evaluate(() => document.querySelector('[data-testid=page-colors-clear]').click());
await wait(500);
console.log('PAGECOLOR-STORED-AFTER-CLEAR ' + JSON.stringify(await stored()));
await saveThemeNow();
await page.reload({ waitUntil: 'networkidle2' });
await wait(2500);
const clearedExplore = await brandOn('explore');
const clearedHome = await brandOn('home');
console.log('PAGECOLOR-CLEARED ' + JSON.stringify({ explore: clearedExplore.used, home: clearedHome.used }));
ok(clearedExplore.used === siteHome.used, `after Clear, explore is ${clearedExplore.used}, not the site colour ${siteHome.used}`);
ok(clearedHome.used === siteHome.used, `after Clear, home moved to ${clearedHome.used}`);

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(fail.length ? 'PAGECOLOR-FAIL ' + JSON.stringify(fail, null, 1) : 'PAGECOLOR-PASS');
await browser.close();
server.close();
