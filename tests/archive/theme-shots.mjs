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
await wait(1800);
const click = async (label) => p.evaluate((l) => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === l); if (!x) return false; x.click(); return true; }, label);
const state = () => p.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  headColor: getComputedStyle(document.querySelector('.file-group-heading') || document.body).color,
  bodyBg: getComputedStyle(document.body).backgroundColor,
  wrapBg: (() => { const w = document.querySelector('.pf-wrap'); return w ? getComputedStyle(w).backgroundColor : 'none'; })(),
}));
const out = {};
out.before = await state();
await click('Dark'); await wait(1200);
out.dark = await state();
await p.screenshot({ path: '/downloads/theme-dark-settings.png' }).catch(() => undefined);
await click('Follow device'); await wait(1200);
out.auto = await state();
await p.screenshot({ path: '/downloads/fix-settings-en.png' }).catch(() => undefined);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1500);
await p.screenshot({ path: '/downloads/fix-settings-ar.png' }).catch(() => undefined);
console.log(JSON.stringify(out, null, 1));
await b.close();
