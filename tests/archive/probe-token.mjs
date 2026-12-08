import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932 });
await p.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForSelector('.tcard .tact', { timeout: 45000 });
await new Promise((r) => setTimeout(r, 600));
console.log(JSON.stringify(await p.evaluate(() => {
  const el = document.querySelector('.tcard .tact');
  const out = [];
  const snap = (tag) => {
    const cs = getComputedStyle(el);
    out.push({ tag, bg: cs.backgroundColor, tok: cs.getPropertyValue('--pf-tact-bg').trim(), inline: el.getAttribute('style') });
  };
  snap('as-is');
  el.style.setProperty('--pf-tact-bg', 'rgb(1, 2, 3)');
  snap('after set on the button');
  document.documentElement.style.setProperty('--pf-tact-bg', 'rgb(9, 9, 9)');
  snap('after root set');
  out.push({ matches: el.matches('.tcard :is(.tact, .pf-bb)'), cls: el.className, parent: el.parentElement.className });
  return out;
}), null, 1));
await b.close();
