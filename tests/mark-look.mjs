// The logo mark as it renders: header and gate, in both languages, plus the tab icon it
// generates from the same tokens. Crops the mark so the colour can be read, not guessed.
//   node tests/mark-look.mjs <prefix> [origin]
import puppeteer from 'puppeteer-core';
const PREFIX = process.argv[2] || 'mark';
const ORIGIN = process.argv[3] || 'http://localhost:4410';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 3 });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await p.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(1500);
const read = () => p.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const tiles = [...document.querySelectorAll('header svg rect')].map(r => r.getAttribute('fill'));
  const icon = document.querySelector('link[rel=icon]');
  const svg = icon && icon.href.startsWith('data:') ? decodeURIComponent(icon.href) : null;
  return {
    logo4: cs.getPropertyValue('--t-logo-4').trim(),
    brand: cs.getPropertyValue('--t-brand').trim(),
    tiles,
    iconTile4: svg ? (svg.match(/fill="(#[0-9A-Fa-f]{6})"\/><\/g>/) || [])[1] || svg.slice(-120) : null,
    iconRedLeft: svg ? /#5C1C14/i.test(svg) : null,
  };
});
const shot = async (name) => {
  const el = await p.$('[data-testid=appbar] .logo-lockup, [data-testid=appbar] svg');
  const box = await el.boundingBox();
  await p.screenshot({ path: `/downloads/${PREFIX}-${name}.png`, clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 } });
};
console.log('AR ' + JSON.stringify(await read()));
await shot('ar');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(y => ['EN','Arabic','عربي','English'].includes((y.textContent||'').trim())); if (x) x.click(); });
await wait(1200);
console.log('EN ' + JSON.stringify(await read()));
await shot('en');
// the gate uses the same header; capture it too, since the gate is where a signed-out visitor meets the mark
await p.goto(ORIGIN + '/#/signin', { waitUntil: 'domcontentloaded', timeout: 60000 });
await wait(1500);
console.log('GATE ' + JSON.stringify(await read()));
await shot('gate');
await b.close();
