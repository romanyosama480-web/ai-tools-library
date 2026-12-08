// English-only proof against the emulator build.
//   npm run build:emulator
//   firebase emulators:exec --only firestore,auth --project eai-app "node tests/scan-en-emu.mjs en OUT routes|states|both"
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const LANG = process.argv[2] || 'en';
const OUT = process.argv[3] || '/tmp/scan.json';
const MODE = process.argv[4] || 'both';
const SHOTS = process.env.SHOTS || '';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8383';
admin.initializeApp({ projectId: 'eai-app' });

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('nf'); }
});
await new Promise((r) => server.listen(4175, '127.0.0.1', r));

const PASSWORD = 'Passw0rd!123';
const EMAIL = 'scan@example.com';
try {
  const uid = (await admin.auth().createUser({ email: EMAIL, password: PASSWORD, emailVerified: true })).uid;
  await admin.firestore().doc(`members/${uid}`).set({ role: 'user', email: EMAIL });
} catch (e) { /* already exists from an earlier run in the same emulator */ }

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
page.on('pageerror', () => undefined);
await page.setViewport({ width: 1280, height: 900 });
await page.evaluateOnNewDocument((l) => { try { localStorage.setItem('eai.lang', l); } catch (e) {} }, LANG);

const hits = {};
const scanNow = async (label) => {
  let found = [];
  try {
    found = await page.evaluate(() => {
      const AR = /[\u0600-\u06FF]/;
      const o = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let t; while ((t = w.nextNode())) { if (AR.test(t.nodeValue)) o.push('T:' + t.nodeValue.trim().slice(0, 100)); }
      document.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (AR.test(a.value)) o.push('A:' + e.tagName + '.' + a.name + '=' + a.value.slice(0, 90)); });
      if (AR.test(document.title)) o.push('TITLE:' + document.title);
      return o;
    });
  } catch { return; }
  if (found.length) hits[label] = [...new Set(found)];
};
const go = async (h) => {
  try { await page.evaluate((x) => { location.hash = '#/' + x; }, h); } catch { return; }
  await new Promise((x) => setTimeout(x, 220));
};

await page.goto('http://127.0.0.1:4175/#/', { waitUntil: 'networkidle2' });
await scanNow('signin-page');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((x) => /Google email|بريد/.test(x.textContent || '')), { timeout: 20000 }).catch(() => undefined);
for (let k = 0; k < 3; k++) {
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Google email|بريد/.test(x.textContent || '') && !/Link|ربط/.test(x.textContent || '')); if (b) b.click(); }).catch(() => undefined);
  await new Promise((x) => setTimeout(x, 400));
  if (await page.$('input[type=email]')) break;
}
await page.type('input[type=email]', EMAIL);
await page.type('input[type=password]', PASSWORD);
await page.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await page.waitForFunction(() => !document.querySelector('input[type=password]'), { timeout: 25000 });
await new Promise((x) => setTimeout(x, 800));

const routes = ['', 'search', 'explore', 'surfaces', 'companies', 'tree', 'compare', 'mine', 'models', 'guide', 'news', 'sources', 'about', 'settings', 'account', 'library', 'personalize', 'admin'];
const extra = JSON.parse(fs.readFileSync('/tmp/routes-extra.json', 'utf8'));
const cats = JSON.parse(fs.readFileSync('/tmp/routes-cats.json', 'utf8'));
let n = 0;
if (MODE !== 'states') {
  for (const r of [...routes, ...extra, ...cats]) {
    await go(r);
    await scanNow(r || 'home');
    if (SHOTS && ['', 'explore', 't/1', 'models', 'c/assistants', 'settings', 'search', 'surfaces', 'guide', 'about'].includes(r)) await page.screenshot({ path: `${SHOTS}-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
    n++;
  }
}
if (MODE !== 'routes') {
  for (const r of ['search', 'explore', 'c/assistants']) {
    await go(r);
    for (const q of ['zzzzqq', 'code']) {
      await page.evaluate((v) => { const i = document.querySelector('input[type=search], input[type=text]'); if (!i) return; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, q).catch(() => undefined);
      await new Promise((x) => setTimeout(x, 250));
      await scanNow(`state:${r}:search:${q}`);
      n++;
    }
    const nsel = await page.evaluate(() => document.querySelectorAll('select').length).catch(() => 0);
    for (let i = 0; i < nsel; i++) {
      const opts = await page.evaluate((i) => [...document.querySelectorAll('select')[i].options].map((o) => o.value), i).catch(() => []);
      for (const v of opts.slice(0, 30)) {
        await page.evaluate((i, v) => { const el = document.querySelectorAll('select')[i]; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, i, v).catch(() => undefined);
        await new Promise((x) => setTimeout(x, 90));
        await scanNow(`state:${r}:select${i}=${v}`);
        n++;
      }
    }
    const nchip = await page.evaluate(() => document.querySelectorAll('button.chip, .chips button, .pf-chip, [role=tab]').length).catch(() => 0);
    for (let i = 0; i < Math.min(nchip, 20); i++) {
      await page.evaluate((i) => document.querySelectorAll('button.chip, .chips button, .pf-chip, [role=tab]')[i]?.click(), i).catch(() => undefined);
      await new Promise((x) => setTimeout(x, 90));
      await scanNow(`state:${r}:chip${i}`);
      n++;
    }
  }
}

if (MODE === 'click') {
  for (const r of ['', 'explore', 't/35', 'models', 'surfaces', 'settings', 'guide', 'mine', 'companies']) {
    await go(r);
    const nb = await page.evaluate(() => document.querySelectorAll('button').length).catch(() => 0);
    for (let i = 0; i < Math.min(nb, 40); i++) {
      const txt = await page.evaluate((i) => { const b = document.querySelectorAll('button')[i]; return b ? (b.textContent || '') : ''; }, i).catch(() => '');
      if (/delete|remove|reset|clear|sign out|حذف|مسح|تصفير|خروج/i.test(txt) || /^(Arabic|EN|عربي)$/.test(txt.trim())) continue;
      await page.evaluate((i) => document.querySelectorAll('button')[i]?.click(), i).catch(() => undefined);
      await new Promise((x) => setTimeout(x, 110));
      await scanNow(`click:${r || 'home'}:b${i}:${txt.trim().slice(0, 24)}`);
      n++;
      await go(r);
    }
  }
}
fs.writeFileSync(OUT, JSON.stringify(hits, null, 1));
console.log('lang', LANG, 'mode', MODE, 'scanned', n, 'with-arabic', Object.keys(hits).length);
await browser.close(); server.close(); process.exit(0);
