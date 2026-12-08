import puppeteer from 'puppeteer-core';
const urls = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const run = async (url) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  const client = await p.createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const reqs = new Map(); const scripts = []; let statusCalls = 0; let lsWrites = 0;
  client.on('Network.responseReceived', (e) => {
    reqs.set(e.requestId, { url: e.response.url, type: e.type });
    if (e.response.url.includes('/api/tg/status')) statusCalls += 1;
  });
  client.on('Network.loadingFinished', (e) => {
    const r = reqs.get(e.requestId);
    if (r && r.type === 'Script') scripts.push({ url: r.url.split('/').pop(), len: e.encodedDataLength });
  });
  await p.evaluateOnNewDocument(() => {
    window.__lt = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ d: Math.round(e.duration), s: e.startTime | 0 }); }).observe({ type: 'longtask', buffered: true });
    window.__ls = 0;
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...a) { window.__ls += 1; return orig.apply(this, a); };
  });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  let gate = 'never';
  try { await p.waitForSelector('input[type=email]', { timeout: 45000, visible: true }); gate = await p.evaluate(() => Math.round(performance.now())); } catch { gate = 'never'; }
  const m = await p.evaluate(() => {
    const fp = performance.getEntriesByName('first-paint')[0]; const nav = performance.getEntriesByType('navigation')[0];
    const lt = (window.__lt || []).filter((x) => x.d >= 50);
    return { firstPaint: fp ? Math.round(fp.startTime) : null, dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null, longTasks: lt.length, worst: lt.slice().sort((a, b) => b.d - a.d)[0] || null, heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576), lsWritesAtGate: window.__ls };
  });
  // idle for 15s with the gate up: is anything polling?
  const before = statusCalls; const lsBefore = await p.evaluate(() => window.__ls);
  await new Promise((r) => setTimeout(r, 15000));
  const idle = await p.evaluate(() => window.__ls);
  scripts.sort((a, b) => b.len - a.len);
  const total = scripts.reduce((s, x) => s + x.len, 0);
  await p.screenshot({ path: `/tmp/perf-${new URL(url).host.split('.')[0]}.png` });
  await p.close();
  return { build: new URL(url).host.split('.')[0], gateUsableMs: gate, ...m, jsKB: Math.round(total / 1024), largestKB: scripts[0] ? Math.round(scripts[0].len / 1024) : 0, largest: scripts[0]?.url || null, scriptCount: scripts.length, statusCallsAtGate: before, statusCallsAfter15sIdle: statusCalls - before, lsWritesIn15sIdle: idle - lsBefore };
};
for (const u of urls) console.log(JSON.stringify(await run(u)));
await browser.close();
