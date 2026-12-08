import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
const ar = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await ar()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); }
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(1500);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === 'Dark'); if (x) x.click(); });
await wait(800);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(4000);
const st = await p.evaluate(() => {
  const wrap = document.querySelector('.pf-wrap');
  const cs = wrap ? getComputedStyle(wrap) : null;
  const app = document.querySelector('.file-card, .app, #root > *');
  return {
    theme: document.documentElement.dataset.theme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    wrapBg: cs ? cs.backgroundColor : 'none',
    appBg: app ? getComputedStyle(app).backgroundColor : 'none',
    headingColor: getComputedStyle(document.querySelector('.file-group-heading') || document.body).color,
    shot: 1,
  };
});
await p.screenshot({ path: '/downloads/theme-dark-reload.png' }).catch(() => undefined);
console.log(JSON.stringify(st, null, 1));
await b.close();
