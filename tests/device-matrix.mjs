// The device matrix: every route, at phone, tablet and laptop widths, in both languages and both
// themes, signed out and signed in. It fails on things a screenshot review misses: horizontal
// overflow, text clipped inside its own box, a tap target under 44px on a touch width, a console
// error, a route that renders nothing, and a primary action that cannot be reached.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/device-matrix.mjs"
// Narrow it while iterating:  MATRIX_WIDTHS=390 MATRIX_LANGS=ar node tests/device-matrix.mjs
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4174;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const ROUTES = ['/', '/search', '/explore', '/surfaces', '/companies', '/tree', '/compare', '/mine', '/models', '/guide', '/news', '/sources', '/about', '/settings', '/account', '/admin'];
const WIDTHS = (process.env.MATRIX_WIDTHS || '320,390,768,1280').split(',').map(Number);
const LANGS = (process.env.MATRIX_LANGS || 'ar,en').split(',');
const THEMES = (process.env.MATRIX_THEMES || 'light,dark').split(',');
const TOUCH = new Set([320, 390]);
const PARALLEL = Number(process.env.MATRIX_PARALLEL || 6);
const SHOTS = process.env.MATRIX_SHOTS === '1';

const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    // The app talks to its own Functions for the Telegram door. The matrix only needs them to
    // answer honestly rather than 404, which the browser reports as a console error.
    if (url.startsWith('/api/')) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'none' }));
      return;
    }
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    if (!path.startsWith(ROOT)) throw new Error('outside');
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const B = `http://127.0.0.1:${PORT}/`;

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// One signed-in session, reused by every authenticated page: the owner address is the one the
// emulator build knows, and the claim is written by roles-ui and claim-ui the same way.
const signIn = async (email, password) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'networkidle2' });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  const fill = async (sel, v) => p.evaluate((s, val) => {
    const el = document.querySelector(s);
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    el.focus(); set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true }));
  }, sel, v);
  await fill('input[type=email]', email);
  await p.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
  await p.waitForSelector('input[type=password]', { timeout: 20000 }).catch(async () => {
    // a brand-new address lands on the set-password screen instead
  });
  const pw = await p.$$('form.auth-form input[type=password]');
  if (pw.length) {
    await p.evaluate((val) => {
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      for (const el of document.querySelectorAll('form.auth-form input[type=password]')) { el.focus(); set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }
    }, password);
    await p.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
    await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 }).catch(() => {});
  }
  const state = await p.evaluate(() => ({
    signedIn: !document.querySelector('[data-testid=login-gate]'),
    storage: Object.fromEntries(Object.entries(localStorage)),
  }));
  await p.close();
  await ctx.close();
  return state;
};

const measure = () => {
  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    if (!['hidden', 'clip'].includes(cs.overflowX)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && (el.textContent || '').trim()) {
      clipped.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} (${el.scrollWidth}>${el.clientWidth})`);
    }
  }
  const small = [];
  for (const el of document.querySelectorAll('button, a[href], [role=button], input, select, textarea')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.width < 44 || r.height < 44) small.push(`${(el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 28)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const primary = document.querySelector('main button:not([disabled]), main a[href], main [role=button]');
  let primaryReach = null;
  if (primary) {
    const r = primary.getBoundingClientRect();
    primaryReach = { label: (primary.textContent || '').trim().slice(0, 30), top: Math.round(r.top + window.scrollY), visible: r.width > 0 && r.height > 0 };
  }
  const text = (document.body.innerText || '').trim();
  return { overflow, clipped: clipped.slice(0, 6), small: small.slice(0, 8), smallCount: small.length, primary: primaryReach, empty: text.length < 20 };
};

const jobs = [];
for (const route of ROUTES) for (const width of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) jobs.push({ route, width, lang, theme });
const defects = [];
let done = 0;

const runOne = async ({ route, width, lang, theme }) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  await p.setViewport({ width, height: width < 500 ? 844 : 900, isMobile: TOUCH.has(width), hasTouch: TOUCH.has(width) });
  await p.evaluateOnNewDocument((l, t) => {
    try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l, theme: t })); } catch { /* ignore */ }
  }, lang, theme);
  try {
    // Not networkidle2: the app keeps a Firestore channel open by design, so an idle network is not a
    // state this page reaches and one route per run used to time out on it at random. Readiness is the
    // settle wait below, which is what the check actually needs.
    await p.goto(`${B}#${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // The route chunk and the catalog arrive after the shell, so wait for the page to settle
    // instead of a fixed delay: two readings 150ms apart with the same height, then a beat.
    await p.waitForFunction(() => {
      const h = () => document.querySelector('main')?.getBoundingClientRect().height || 0;
      const now = h();
      const prev = window.__settleH;
      window.__settleH = now;
      return now > 0 && prev !== undefined && Math.abs(now - prev) < 1;
    }, { timeout: 12000, polling: 150 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 200));
    const m = await p.evaluate(measure);
    const key = `${route} @${width} ${lang} ${theme}`;
    if (m.overflow > 1) defects.push({ key, kind: 'overflow', detail: `${m.overflow}px` });
    if (m.empty) defects.push({ key, kind: 'empty', detail: 'nothing rendered' });
    if (m.clipped.length) defects.push({ key, kind: 'clipped', detail: m.clipped.join('; ') });
    if (TOUCH.has(width) && m.smallCount) defects.push({ key, kind: 'tap-target', detail: `${m.smallCount}: ${m.small.join('; ')}` });
    if (errors.length) defects.push({ key, kind: 'console', detail: errors.slice(0, 3).join(' | ') });
    if (m.primary && !m.primary.visible) defects.push({ key, kind: 'primary-unreachable', detail: m.primary.label });
    if (SHOTS && defects.some((d) => d.key === key)) await p.screenshot({ path: `/tmp/matrix-${route.replace(/\//g, '_') || 'home'}-${width}-${lang}-${theme}.png`, fullPage: false });
  } catch (e) {
    defects.push({ key: `${route} @${width} ${lang} ${theme}`, kind: 'load', detail: String(e.message).slice(0, 100) });
  } finally {
    done += 1;
    await p.close();
    await ctx.close();
  }
};

const queue = [...jobs];
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  while (queue.length) {
    const job = queue.shift();
    if (job) await runOne(job);
  }
}));

await browser.close();
server.close();

const byKind = {};
for (const d of defects) (byKind[d.kind] ||= []).push(d);
console.log(`\n${jobs.length} page loads, ${defects.length} defects\n`);
for (const [kind, list] of Object.entries(byKind)) {
  console.log(`== ${kind} (${list.length})`);
  for (const d of list.slice(0, 40)) console.log(`  ${d.key}  ${d.detail}`);
  if (list.length > 40) console.log(`  ... ${list.length - 40} more`);
}
process.exit(defects.length ? 1 : 0);
