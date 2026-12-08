import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
const out = await p.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
  bodyBg: getComputedStyle(document.body).backgroundColor,
  brand: getComputedStyle(document.documentElement).getPropertyValue('--t-brand'),
  prefsKeys: Object.keys(localStorage).filter((k) => /pref|theme/i.test(k)),
}));
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(2500);
const heads = await p.evaluate(() => [...document.querySelectorAll('h1,h2')].slice(0, 6).map((e) => ({ t: e.textContent.trim().slice(0, 24), c: getComputedStyle(e).color, cls: e.className })));
console.log(JSON.stringify({ out, heads }, null, 1));
await b.close();
