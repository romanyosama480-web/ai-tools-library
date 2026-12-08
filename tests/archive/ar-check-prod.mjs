import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await p.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await wait(2500);
const flip = async (label) => { await p.evaluate((l) => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }, label); await wait(1200); };
const ar = () => p.evaluate(() => { const s = document.body.innerText; const m = s.match(/[\u0600-\u06FF]/g); return m ? m.length : 0; });
const out = {};
for (const r of ['', 'explore', 't/1', 'settings']) {
  await p.evaluate((h) => { location.hash = '#/' + h; }, r); await wait(400);
  out['en:' + (r || 'home')] = await ar();
}
await flip();
await wait(600);
for (const r of ['', 'explore', 't/1', 'settings']) {
  await p.evaluate((h) => { location.hash = '#/' + h; }, r); await wait(400);
  out['ar:' + (r || 'home')] = await ar();
}
await p.screenshot({ path: '/downloads/en-prod-arabic-side.png' });
console.log(JSON.stringify(out));
await b.close();
