// Proves the three default-language claims against the local emulator build, no production write:
//   1. a clean visitor ends up on the owner's default language
//   2. whether the page changes language after it has already painted (a flash)
//   3. a returning visitor's own choice wins over the owner's default
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/lang-default.mjs"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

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
const db = admin.firestore();

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=en-US'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const B = `http://127.0.0.1:${PORT}/`;

// Record every value documentElement.lang takes from the first paint on.
await page.evaluateOnNewDocument(() => {
  window.__langs = [];
  const tick = () => {
    const l = document.documentElement && document.documentElement.lang;
    if (!l) return;
    if (window.__langs[window.__langs.length - 1] !== l) window.__langs.push(l);
  };
  const id = setInterval(tick, 15);
  setTimeout(() => clearInterval(id), 6000);
  tick();
});

const settle = async (ms = 4200) => { await new Promise((r) => setTimeout(r, ms)); };
const read = () => page.evaluate(() => ({
  now: document.documentElement.lang,
  dir: document.documentElement.dir,
  log: window.__langs.slice(),
  text: (document.body.innerText || '').slice(0, 60).replace(/\s+/g, ' '),
}));

const out = [];
const run = async (name, fn) => { try { const r = await fn(); out.push(['PASS', name, r]); } catch (e) { out.push(['FAIL', `${name} :: ${e && e.message}`]); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

// Case 1 — owner default is Arabic, visitor has never chosen and their browser is English.
await db.doc('meta/settings').set({ defaultLang: 'ar' });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle(2500);
await page.evaluate(() => localStorage.clear());
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle();
const cleanAr = await read();
console.log('CLEAN-AR ' + JSON.stringify(cleanAr));
await run('a clean visitor with an English browser ends up on the owner default (Arabic)', async () => {
  assert(cleanAr.now === 'ar', `ended on ${cleanAr.now}`);
  assert(cleanAr.dir === 'rtl', `direction is ${cleanAr.dir}`);
  return cleanAr.log.join('>');
});

// Case 2 — owner default is English, same clean visitor.
await db.doc('meta/settings').set({ defaultLang: 'en' });
await page.evaluate(() => localStorage.clear());
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle();
const cleanEn = await read();
console.log('CLEAN-EN ' + JSON.stringify(cleanEn));
await run('a clean visitor ends up on the owner default (English)', async () => {
  assert(cleanEn.now === 'en', `ended on ${cleanEn.now}`);
  return cleanEn.log.join('>');
});

// Case 3 — the visitor explicitly chose Arabic while the owner default is English.
await page.evaluate(() => { localStorage.setItem('eai.lang', 'ar'); });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle();
const chosen = await read();
console.log('CHOSEN-AR ' + JSON.stringify(chosen));
await run('a returning visitor keeps their own choice over the owner default', async () => {
  assert(chosen.now === 'ar', `ended on ${chosen.now}`);
  assert(!chosen.log.includes('en'), `language flipped through English: ${chosen.log.join('>')}`);
  return chosen.log.join('>');
});

// Case 4 — the visitor chose English while the owner default is Arabic: same test, other way.
await db.doc('meta/settings').set({ defaultLang: 'ar' });
await page.evaluate(() => { localStorage.setItem('eai.lang', 'en'); });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle();
const chosenEn = await read();
console.log('CHOSEN-EN ' + JSON.stringify(chosenEn));
await run('the same holds the other way round (chosen English, owner default Arabic)', async () => {
  assert(chosenEn.now === 'en', `ended on ${chosenEn.now}`);
  return chosenEn.log.join('>');
});

// Case 5 — does the page change language after it has painted? Any flip after the first value
// is a visible flash, so record it for the report rather than asserting it away.
await db.doc('meta/settings').set({ defaultLang: 'en' });
await page.evaluate(() => localStorage.clear());
await page.goto(B, { waitUntil: 'domcontentloaded' });
await settle();
const flip = await read();
console.log('FLIP-CHECK ' + JSON.stringify({ lang: flip.now, sequence: flip.log }));

for (const row of out) console.log(row[0] + ' ' + row[1] + (row[2] ? ' [' + row[2] + ']' : ''));
await browser.close();
server.close();
process.exit(out.some((r) => r[0] === 'FAIL') ? 1 : 0);
