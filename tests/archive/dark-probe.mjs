import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(1200);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === 'Dark'); if (x) x.click(); });
await wait(1500);
const probe = await p.evaluate(() => {
  const at = (x, y) => { const e = document.elementFromPoint(x, y); if (!e) return null; const cs = getComputedStyle(e); return { tag: e.tagName, cls: (e.className || '').toString().slice(0, 60), bg: cs.backgroundColor, bgImg: cs.backgroundImage.slice(0, 40) }; };
  const chain = [];
  let e = document.elementFromPoint(700, 700);
  while (e && chain.length < 8) { const cs = getComputedStyle(e); chain.push({ tag: e.tagName, cls: (e.className || '').toString().slice(0, 40), bg: cs.backgroundColor }); e = e.parentElement; }
  return { theme: document.documentElement.dataset.theme, at, chain };
});
console.log(JSON.stringify(probe, null, 1));
await b.close();
