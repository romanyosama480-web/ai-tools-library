// Temporary harness: the six-option gate on both tabs, Arabic and English, phone width.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = '/tmp/mirror/dist-emu/';
const PORT = 4187;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const base = `http://127.0.0.1:${PORT}/`;
const out = {};

const open = async (w, h, lang) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false }));
  }, lang);
  await p.setRequestInterception(true);
  p.on('request', (req) => {
    const u = req.url();
    if (u.includes('/api/tg/start')) return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token: 'a'.repeat(32), link: 'https://t.me/eaiworld_verify_bot?start=' + 'a'.repeat(32) }) });
    if (u.includes('/api/tg/status')) return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'awaiting_chat' }) });
    return req.continue();
  });
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1400));
  return p;
};
const labels = (p) => p.evaluate(() => [...document.querySelectorAll('.gate-list > .oauth-btn')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
const shot = async (p, name) => {
  await new Promise((r) => setTimeout(r, 500));
  const el = await p.$('.auth-card');
  await (el || p).screenshot({ path: `/tmp/gate6-${name}.png` });
  console.log('shot', name);
};

for (const [lang, w] of [['ar', 390], ['en', 390]]) {
  const p = await open(w, 844, lang);
  out[`${lang}SignIn`] = await labels(p);
  await shot(p, `${lang}-in-390`);
  // second tab
  await p.evaluate(() => {
    const t = [...document.querySelectorAll('.auth-tabs button')][1];
    t.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  out[`${lang}SignUp`] = await labels(p);
  out[`${lang}Same`] = JSON.stringify(out[`${lang}SignIn`]) === JSON.stringify(out[`${lang}SignUp`]);
  await shot(p, `${lang}-up-390`);
}

// the Microsoft link says what it waits on
const m = await open(390, 844, 'ar');
await m.click('[data-testid=opt-microsoft-link]');
await new Promise((r) => setTimeout(r, 400));
out.msNote = await m.evaluate(() => document.querySelector('[data-testid=ms-note]')?.innerText.trim());
await shot(m, 'ms-note-390-ar');

// a Telegram panel opens in place of its own button
const t = await open(390, 844, 'ar');
await t.click('[data-testid=tg-option]');
await new Promise((r) => setTimeout(r, 1200));
out.tgPanelInline = await t.evaluate(() => {
  const list = document.querySelector('.gate-list');
  return [...list.children].map((c) => (c.getAttribute('data-testid') || c.className.split(' ')[0]));
});
await shot(t, 'tg-inline-390-ar');

console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
