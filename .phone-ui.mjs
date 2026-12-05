// Temporary harness: the fifth option's four states, with the server stubbed.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = '/tmp/mirror/dist-emu/';
const PORT = 4181;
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
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('ailib.prefs.v1', JSON.stringify({ lang: l, view: 'cards', big: false }));
  }, lang);
  await p.setRequestInterception(true);
  let status = 'awaiting_chat';
  p.on('request', (req) => {
    const u = req.url();
    if (u.includes('/api/tg/start')) {
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token: 'a'.repeat(32), link: 'https://t.me/eaiworld_verify_bot?start=' + 'a'.repeat(32) }) });
    }
    if (u.includes('/api/tg/status')) {
      const body = status === 'code_sent' ? { ok: true, status, phone: '+20•••409' } : { ok: true, status: 'awaiting_chat', phone: null };
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (u.includes('/api/tg/verify')) {
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, phone: '+201097214409', verifiedBy: 'telegram' }) });
    }
    return req.continue();
  });
  p.__setStatus = (s) => (status = s);
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1200));
  return p;
};

const shot = async (p, name) => {
  await new Promise((r) => setTimeout(r, 600));
  const el = await p.$('.auth-card');
  if (el) await el.screenshot({ path: `/tmp/phone-${name}.png` });
  else await p.screenshot({ path: `/tmp/phone-${name}.png` });
  console.log('shot', name);
};

// --- Arabic phone
const p = await open(390, 844, 'ar');
out.optionVisible = await p.evaluate(() => !!document.querySelector('[data-testid=phone-option]'));
out.optionText = await p.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.trim());
await shot(p, 'off-390-ar');

await p.click('[data-testid=phone-option] button');
await new Promise((r) => setTimeout(r, 1200));
out.waiting = await p.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.replace(/\s+/g, ' ').trim());
out.openHref = await p.evaluate(() => document.querySelector('.phone-open')?.getAttribute('href'));
await shot(p, 'waiting-390-ar');

// the server says the code went out
p.__setStatus('code_sent');
await new Promise((r) => setTimeout(r, 6000));
out.codeState = await p.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.replace(/\s+/g, ' ').trim());
await shot(p, 'code-390-ar');

await p.type('.phone-panel input', '275034');
await new Promise((r) => setTimeout(r, 300));
await p.evaluate(() => {
  const b = [...document.querySelectorAll('.phone-panel button')].find((x) => x.tagName === 'BUTTON' && x.type !== 'button');
  const any = b || document.querySelector('.phone-panel .btn');
  any.click();
});
await new Promise((r) => setTimeout(r, 1200));
out.doneState = await p.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.replace(/\s+/g, ' ').trim());
await shot(p, 'done-390-ar');

// --- English, desktop
const pd = await open(1280, 900, 'en');
out.optionTextEn = await pd.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.trim());
await pd.click('[data-testid=phone-option] button');
await new Promise((r) => setTimeout(r, 1200));
out.waitingEn = await pd.evaluate(() => document.querySelector('[data-testid=phone-option]')?.innerText.replace(/\s+/g, ' ').trim());
await shot(pd, 'waiting-1280-en');

// --- with the switch off nothing renders
out.switchOffRenders = 'see build without VITE_PHONE_SIGNIN';

console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
