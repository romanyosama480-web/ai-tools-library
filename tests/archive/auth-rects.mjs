import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-anon', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(3000);
const rects = () => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b2 = e.getBoundingClientRect(); return { l: Math.round(b2.left), r: Math.round(b2.right), w: Math.round(b2.width) }; };
  return { dir: document.documentElement.dir, bodyDir: getComputedStyle(document.body).direction, vw: window.innerWidth, docW: document.documentElement.clientWidth, bar: r('.appbar'), inner: r('.appbar-inner'), brand: r('.appbar-brand'), lang: r('.appbar-actions .lang'), justify: getComputedStyle(document.querySelector('.appbar-inner')).justifyContent };
});
const out = {};
out.asLoaded = await rects();
// flip language
await p.evaluate(() => { const x = [...document.querySelectorAll('.appbar button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1400);
out.afterFlip = await rects();
console.log(JSON.stringify(out, null, 1));
await b.close();
