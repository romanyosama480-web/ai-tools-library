// Width matrix + horizontal-overflow audit (temporary harness).
import { createServer } from 'node:http';
import { readFile, stat, writeFile } from 'node:fs/promises';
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
    if (!info.isFile()) throw new Error('dir');
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(await readFile(path));
  } catch { res.writeHead(404); res.end('nope'); }
});
await new Promise((r) => server.listen(PORT, r));
const base = `http://127.0.0.1:${PORT}/`;

const fs = admin.firestore();
const mk = async (email) => { try { return (await admin.auth().createUser({ email, password: PASSWORD, emailVerified: true })).uid; } catch { return (await admin.auth().getUserByEmail(email)).uid; } };
const ownerUid = await mk('boss@example.com');
await fs.doc('meta/owners').set({ owners: [ownerUid] });
await fs.doc('members/' + ownerUid).set({ email: 'boss@example.com', role: 'full_owner' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const newPage = async (w, h, lang) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false })); }, lang);
  return p;
};
const go = async (p, hash) => { await p.goto(base + '#' + hash, { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 900)); };
const signIn = async (p) => {
  await go(p, '/');
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await p.type('input[type=email]', 'boss@example.com');
  await p.type('input[type=password]', PASSWORD);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('.appbar', { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1200));
};
const audit = (p) => p.evaluate(() => {
  const vw = window.innerWidth;
  const bad = [];
  const scrollable = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
    return false;
  };
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1) && !scrollable(el)) {
      bad.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), right: Math.round(r.right), left: Math.round(r.left) });
    }
  });
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.left), Math.round(r.right)]; };
  let chain = [];
  { let e = document.querySelector('.app-main'); while (e && chain.length < 8) { const cs = getComputedStyle(e); chain.push([e.className.toString().slice(0,30), Math.round(e.getBoundingClientRect().width), cs.maxWidth, cs.display, cs.gridTemplateColumns.slice(0,60)]); e = e.parentElement; } }
  return { vw, scrollWidth: document.documentElement.scrollWidth, bodyScroll: document.body.scrollWidth, chain, boxes: { card: box('.file-card'), shell: box('.app-shell'), main: box('.app-main'), rail: box('.app-rail'), cat: box('.cat'), grid: box('.tgrid') }, offenders: bad.slice(0, 6) };
});


const LANG = process.env.MLANG || 'ar';
const WIDTHS = (process.env.MW || '320,360,390,768,820,1024,1440,1920').split(',').map(Number);
const PAGES = [
  ['home', '/'], ['explore', '/explore'], ['search', '/search'], ['category', '/c/assistants'],
  ['compare', '/compare'], ['mylist', '/mine'], ['models', '/models'], ['guide', '/guide'],
  ['news', '/news'], ['sources', '/sources'], ['about', '/about'], ['settings', '/settings'],
  ['account', '/account'], ['admin', '/admin'],
];
const rows = [];
const p = await newPage(1440, 900, LANG);
await signIn(p);
for (const w of WIDTHS) {
  await p.setViewport({ width: w, height: w < 500 ? 844 : 900 });
  for (const [name, hash] of PAGES) {
    await p.goto(base + '#' + hash, { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 320));
    const res = await audit(p);
    const extra = await p.evaluate(() => {
      const g = document.querySelector('.tgrid');
      const cols = g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
      const cards = document.querySelectorAll('.tcard, .deepcard').length;
      const sheet = document.querySelector('.rail-sheet');
      const railSheet = sheet ? getComputedStyle(sheet).display !== 'none' : false;
      const tiny = [...document.querySelectorAll('body *')].filter((el) => {
        const cs = getComputedStyle(el);
        return parseFloat(cs.fontSize) < 11 && el.textContent.trim().length > 3 && el.children.length === 0;
      }).length;
      return { cols, cards, railSheet, tiny };
    });
    const bad = res.scrollWidth > w || res.offenders.length > 0;
    rows.push({ lang: LANG, w, page: name, scrollWidth: res.scrollWidth, offenders: res.offenders.length, ...extra, bad });
    console.log(LANG, w, name, 'sw', res.scrollWidth, 'off', res.offenders.length, 'cols', extra.cols, 'cards', extra.cards, 'sheet', extra.railSheet, 'tiny', extra.tiny);
  }
}
await writeFile('/tmp/matrix-all-' + LANG + '-' + WIDTHS.join('_') + '.json', JSON.stringify(rows, null, 1));
console.log('FAILS', rows.filter((r) => r.bad).length, 'of', rows.length);
await browser.close(); server.close();
