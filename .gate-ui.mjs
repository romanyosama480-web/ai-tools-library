// Temporary harness: the three-group gate and both Telegram doors, with the server stubbed.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = '/tmp/mirror/dist-emu/';
const PORT = 4183;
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
  let status = 'awaiting_chat';
  const seen = [];
  p.on('request', (req) => {
    const u = req.url();
    if (u.includes('/api/tg/')) seen.push(u.replace(/^https?:\/\/[^/]+/, '').split('?')[0] + ' ' + (req.postData() || ''));
    if (u.includes('/api/tg/start')) {
      const mode = JSON.parse(req.postData() || '{}').mode;
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token: 'a'.repeat(32), link: 'https://t.me/eaiworld_verify_bot?start=' + 'a'.repeat(32), mode }) });
    }
    if (u.includes('/api/tg/status')) {
      const body = status === 'code_sent' ? { ok: true, status, phone: '+20•••409' } : { ok: true, status, phone: null };
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (u.includes('/api/tg/verify')) {
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, phone: '+201097214409', verifiedBy: 'telegram' }) });
    }
    // the signing key is not configured yet: the honest current state of production
    if (u.includes('/api/tg/session')) {
      return req.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'not_configured' }) });
    }
    return req.continue();
  });
  p.__setStatus = (s) => (status = s);
  p.__seen = () => seen;
  await p.goto(base + '#/', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1400));
  return p;
};

const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() || null, sel);
const shot = async (p, name) => {
  await new Promise((r) => setTimeout(r, 500));
  const el = await p.$('.auth-card');
  if (el) await el.screenshot({ path: `/tmp/gate-${name}.png` });
  else await p.screenshot({ path: `/tmp/gate-${name}.png` });
  console.log('shot', name);
};

// --- the whole gate, Arabic phone width
const p = await open(390, 844, 'ar');
out.groupsAr = await p.evaluate(() => [...document.querySelectorAll('.gate-group-title')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
out.tapButtons = await p.evaluate(() => [...document.querySelectorAll('.gate-group')][0]?.querySelectorAll('.oauth-btn').length || 0);
out.tapLabels = await p.evaluate(() => [...document.querySelectorAll('.gate-group')][0] ? [...document.querySelectorAll('.gate-group')][0].querySelectorAll('.oauth-btn').length && [...[...document.querySelectorAll('.gate-group')][0].querySelectorAll('.oauth-btn')].map((b) => b.innerText.trim()) : []);
out.phoneGroupLabels = await p.evaluate(() => [...[...document.querySelectorAll('.gate-group')][2]?.querySelectorAll('.oauth-btn') || []].map((b) => b.innerText.trim()));
await shot(p, 'full-390-ar');

// --- phone door: waiting -> code -> verify -> confirmed without a key
await p.click('[data-testid=phone-option] button');
await new Promise((r) => setTimeout(r, 1200));
out.phoneWaiting = await text(p, '[data-testid=phone-option]');
await shot(p, 'phone-waiting-390-ar');
p.__setStatus('code_sent');
await new Promise((r) => setTimeout(r, 6500));
out.phoneCode = await text(p, '[data-testid=phone-option]');
await p.type('.phone-panel input', '275034');
await new Promise((r) => setTimeout(r, 300));
await p.evaluate(() => {
  const b = [...document.querySelectorAll('.phone-panel button')].find((x) => x.className.includes('btn') || x.type === 'button');
  b.click();
});
await new Promise((r) => setTimeout(r, 1500));
out.phoneDone = await text(p, '[data-testid=phone-option]');
await shot(p, 'phone-done-390-ar');
out.phoneCalls = p.__seen();

// --- Telegram door: waiting -> identity confirmed -> confirmed without a key
const q = await open(390, 844, 'ar');
await q.click('[data-testid=tg-option]');
await new Promise((r) => setTimeout(r, 1200));
out.tgWaiting = await text(q, '[data-testid=tg-panel]');
await shot(q, 'tg-waiting-390-ar');
q.__setStatus('identity_confirmed');
await new Promise((r) => setTimeout(r, 7000));
out.tgDone = await text(q, '[data-testid=tg-panel]');
await shot(q, 'tg-done-390-ar');
out.tgCalls = q.__seen();

// --- English desktop + tablet
const d = await open(1280, 900, 'en');
out.groupsEn = await d.evaluate(() => [...document.querySelectorAll('.gate-group-title')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
await shot(d, 'full-1280-en');
const t = await open(834, 1112, 'en');
await t.click('[data-testid=tg-option]');
await new Promise((r) => setTimeout(r, 1200));
await shot(t, 'tg-waiting-834-en');

console.log('RESULT ' + JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
