// A change made with no connection: it must be kept, said out loud, and synced when the line
// comes back. Local build, real Chrome, real offline.
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import puppeteer from 'puppeteer-core';

const dist = process.argv[2] || '/tmp/dist-r4';
const PORT = 8101;
const BASE = `http://127.0.0.1:${PORT}/`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, BASE);
  let p = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (!existsSync(p) || statSync(p).isDirectory()) p = join(dist, 'index.html');
  const type = MIME[extname(p)] || 'application/octet-stream';
  res.setHeader('content-type', type);
  if (/text|javascript|json|svg/.test(type) && /gzip/.test(String(req.headers['accept-encoding'] || ''))) {
    res.setHeader('content-encoding', 'gzip');
    res.end(gzipSync(readFileSync(p)));
    return;
  }
  res.end(readFileSync(p));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
const shot = async (n) => {
  try {
    await page.screenshot({ path: `/downloads/prod-fault-${n}.png` });
    return true;
  } catch {
    return false;
  }
};
const out = {};

await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 20000 }).catch(() => undefined);
await page.evaluate(() => {
  localStorage.setItem('eai.session.v1', JSON.stringify({ value: { uid: 'qa-offline', email: 'qa@example.com', name: 'QA', emailVerified: true, provider: 'password', photo: null }, ts: Date.now(), uid: 'qa-offline' }));
});
await page.evaluate(async () => {
  await navigator.serviceWorker.ready;
});
await wait(1500);
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
out.offlineBanner = (await text()).includes('مفيش اتصال');

// a real write: the language switch is saved to the account as well as the device
await page.click('.appbar-actions .lang').catch(() => undefined);
await wait(1800);
const queued = await text();
out.queued = /مستني يترفع/.test(queued);
out.queuedText = queued.slice(0, 130);
out.queuedShot = await shot('12-write-queued');

await page.setOfflineMode(false);
await wait(7000);
const after = await text();
out.synced = !/مستني يترفع/.test(after);
out.afterText = after.slice(0, 130);
out.syncedShot = await shot('13-write-synced');

console.log(JSON.stringify(out));
await browser.close();
server.close();
