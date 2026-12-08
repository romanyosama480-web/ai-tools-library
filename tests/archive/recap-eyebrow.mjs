import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
const keys = await p.evaluate(() => Object.keys(localStorage));
const patched = await p.evaluate(() => {
  let done = [];
  for (const k of Object.keys(localStorage)) {
    if (!/pref/i.test(k)) continue;
    try {
      const v = JSON.parse(localStorage.getItem(k));
      if (v && typeof v === 'object') { v.tone = 'umber'; v.theme = 'auto'; v.font = 'n'; v.big = false; localStorage.setItem(k, JSON.stringify(v)); done.push(k); }
    } catch (e) {}
  }
  return done;
});
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(2500);
const ar = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await ar()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); }
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(2000);
await p.screenshot({ path: '/downloads/fix-settings-en.png' }).catch(() => undefined);
const enLabels = await p.evaluate(() => [...document.querySelectorAll('.file-group-label')].map((e) => e.textContent.trim()));
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1600);
await p.screenshot({ path: '/downloads/fix-settings-ar.png' }).catch(() => undefined);
const arLabels = await p.evaluate(() => [...document.querySelectorAll('.file-group-label')].map((e) => e.textContent.trim()));
console.log(JSON.stringify({ keys, patched, enLabels, arLabels }, null, 1));
await b.close();
