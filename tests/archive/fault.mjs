// Fault tests: the site is opened in a real Chrome and the network is broken on purpose.
// Usage: node tests/fault.mjs <distDir> <set>   (set: a | b)
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const dist = process.argv[2] || '/tmp/dist-r1';
const set = process.argv[3] || 'a';
const PORT = 8099;
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = '/downloads';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, BASE);
  let p = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (!existsSync(p) || statSync(p).isDirectory()) p = join(dist, 'index.html');
  const type = MIME[extname(p)] || 'application/octet-stream';
  res.setHeader('content-type', type);
  res.setHeader('cache-control', 'no-store');
  // Cloudflare serves these compressed; a test server that does not would make the weak
  // connection look far worse than the real site.
  if (/text|javascript|json|svg/.test(type) && /gzip/.test(String(req.headers['accept-encoding'] || ''))) {
    const body = gzipSync(readFileSync(p));
    res.setHeader('content-encoding', 'gzip');
    res.end(body);
    return;
  }
  res.end(readFileSync(p));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'],
});

const results = [];
const log = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};

const newPage = async (ctx) => {
  const page = await (ctx || browser).newPage();
  await page.setViewport({ width: 1280, height: 900 });
  return page;
};
const shot = async (page, name) => {
  await page.screenshot({ path: `${OUT}/fault-${name}.png`, fullPage: false });
};
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 600));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  if (set === 'a') {
    const page = await newPage();
    const t0 = Date.now();
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.appbar', { timeout: 20000 }).catch(() => undefined);
    const loadMs = Date.now() - t0;
    await shot(page, '01-normal');
    const body = await text(page);
    log('normal-load', body.includes('EAI') || body.includes('المكتبة') || body.includes('الرئيسية'), `first paint ${loadMs}ms, ${body.slice(0, 90)}`);

    // wait for the service worker to finish caching the shell
    const swState = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'unsupported';
      const reg = await navigator.serviceWorker.ready;
      return reg.active ? 'active' : 'pending';
    });
    await wait(1500);
    log('service-worker', swState === 'active', swState);

    // This device has been here before: a saved session is what lets the library open with
    // no network at all (a first-time visitor is shown the sign-in wall, which needs a line).
    await page.evaluate(() => {
      localStorage.setItem(
        'eai.session.v1',
        JSON.stringify({
          value: { uid: 'qa-offline', email: 'qa@example.com', name: 'QA', emailVerified: true, provider: 'password', photo: null },
          ts: Date.now(),
          uid: 'qa-offline',
        }),
      );
      localStorage.setItem('eai.role.v1', JSON.stringify({ value: 'user', ts: Date.now(), uid: 'qa-offline' }));
    });

    // --- full offline, same page, reload
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch((e) => log('offline-reload-nav', false, String(e).slice(0, 80)));
    await wait(2500);
    await shot(page, '02-offline-reload');
    const offBody = await text(page);
    log(
      'offline-reload',
      offBody.includes('مفيش اتصال') && (offBody.includes('الرئيسية') || offBody.includes('استكشاف')),
      offBody.slice(0, 160),
    );

    // --- offline, another article page
    await page.evaluate(() => {
      window.location.hash = '#/t/1';
    });
    await wait(1500);
    await shot(page, '03-offline-article');
    const art = await text(page);
    log('offline-article', art.length > 300 && /ChatGPT|شات/.test(art), art.slice(0, 160));

    // --- offline, the guide
    await page.evaluate(() => {
      window.location.hash = '#/guide';
    });
    await wait(1200);
    await shot(page, '04-offline-guide');
    log('offline-guide', (await text(page)).length > 200, (await text(page)).slice(0, 100));

    // --- back online
    await page.setOfflineMode(false);
    await wait(2500);
    await shot(page, '05-back-online');
    log('back-online', (await text(page)).length > 200, (await text(page)).slice(0, 100));
    await page.close();
  }

  if (set === 'b') {
    // --- slow connection: 400 kbps, 400 ms latency
    const page = await newPage();
    const client = await page.target().createCDPSession();
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 400,
      downloadThroughput: (400 * 1024) / 8,
      uploadThroughput: (200 * 1024) / 8,
    });
    const t0 = Date.now();
    await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(6000);
    await shot(page, '06-slow-network');
    const slowBody = await text(page);
    log('slow-network', slowBody.length > 80, `${Date.now() - t0}ms, ${slowBody.slice(0, 120)}`);
    await page.close();

    // --- Firebase blocked while online
    const page2 = await newPage();
    await page2.setRequestInterception(true);
    // Firebase answers nothing at all: the request is held, which is what a service that is
    // up but not responding looks like from the browser.
    page2.on('request', (req) => {
      const u = req.url();
      if (/googleapis\.com|firebaseapp\.com|firebaseio|identitytoolkit/.test(u)) return;
      req.continue().catch(() => undefined);
    });
    await page2.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(9000);
    await shot(page2, '07-firebase-blocked');
    const fbBody = await text(page2);
    log(
      'firebase-blocked',
      fbBody.includes('الشبكة بطيئة') || fbBody.includes('الموقع مش قادر') || fbBody.includes('مش قادرين نتأكد') || fbBody.includes('النسخة المحفوظة'),
      fbBody.slice(0, 160),
    );
    await page2.close();

    // --- the JavaScript bundle never arrives on a first visit: the page must say so,
    //     not sit blank. A fresh context has no service worker, so nothing is served from cache.
    const freshCtx = await browser.createBrowserContext();
    const page3 = await freshCtx.newPage();
    await page3.setViewport({ width: 1280, height: 900 });
    await page3.setRequestInterception(true);
    page3.on('request', (req) => {
      if (/\/assets\/.*\.js$/.test(req.url())) req.abort('failed').catch(() => undefined);
      else req.continue().catch(() => undefined);
    });
    await page3.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(11500);
    await shot(page3, '08-bundle-blocked');
    const bootBody = await text(page3);
    log('bundle-blocked', bootBody.includes('الموقع واخد وقت أطول') || bootBody.includes('بنفتح الموقع'), bootBody.slice(0, 140));
    await page3.close();
    await freshCtx.close();
  }

  if (set === 'c') {
    // --- the account service is held (up, but not answering): signing in must end in a clear
    //     Arabic message instead of a button that spins for ever.
    const page = await newPage();
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = req.url();
      if (/googleapis\.com|firebaseapp\.com|identitytoolkit/.test(u)) return;
      req.continue().catch(() => undefined);
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(2500);
    const t0 = Date.now();
    await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
    await wait(400);
    await page.type('input[type="email"]', 'qa@example.com').catch(() => undefined);
    await page.type('input[type="password"]', 'not-a-real-password').catch(() => undefined);
    await page.keyboard.press('Enter');
    // give it the full bounded wait, then look at what the screen says
    let msg = '';
    for (let i = 0; i < 30; i += 1) {
      await wait(1000);
      const body = await text(page);
      if (/ماردّش|ما وصلش|بطيئة|مشكلة في السيرفر|مفيش اتصال/.test(body)) {
        msg = body;
        break;
      }
    }
    await shot(page, '09-auth-held');
    log('auth-held', Boolean(msg), `${Math.round((Date.now() - t0) / 1000)}s, ${(msg || (await text(page))).slice(0, 150)}`);
    await page.close();

    // --- a change made with no connection: kept on the device, shown honestly, then synced
    const page2 = await newPage();
    await page2.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await page2.waitForSelector('.appbar', { timeout: 20000 }).catch(() => undefined);
    await page2.evaluate(() => {
      localStorage.setItem(
        'eai.session.v1',
        JSON.stringify({
          value: { uid: 'qa-offline', email: 'qa@example.com', name: 'QA', emailVerified: true, provider: 'password', photo: null },
          ts: Date.now(),
          uid: 'qa-offline',
        }),
      );
    });
    await page2.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page2.setOfflineMode(true);
    await page2.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(2500);
    // the language switch is a real write (it is saved to the account too)
    await page2.click('.appbar-actions .lang').catch(() => undefined);
    await wait(1500);
    const queued = await text(page2);
    await shot(page2, '10-write-queued');
    log('write-queued', /مستني يترفع|محفوظ على الجهاز/.test(queued), queued.slice(0, 150));
    await page2.setOfflineMode(false);
    await wait(6000);
    const after = await text(page2);
    await shot(page2, '11-write-synced');
    log('write-synced', !/مستني يترفع/.test(after), after.slice(0, 150));
    await page2.close();
  }
} finally {
  await browser.close();
  server.close();
  console.log(JSON.stringify(results));
}
