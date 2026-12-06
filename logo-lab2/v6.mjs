import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const B = 'https://eai-world.pages.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,140)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0,140)); });
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await p.goto(B, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));
const shot = async (n, clip) => p.screenshot({ path: `/downloads/${n}.png`, clip });
const hb = async () => { const el = await p.$('.appbar'); const bx = await el.boundingBox(); return { x: 0, y: 0, width: 1440, height: Math.ceil(bx.height + 14) }; };
await p.evaluate(() => { if (localStorage.getItem('eai.lang') !== 'ar') localStorage.setItem('eai.lang', 'ar'); });
await p.reload({ waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 2000));
await shot('f-header-ar', await hb());
const f1 = await p.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map(r => getComputedStyle(r).fill));
const icon = await p.evaluate(() => (document.querySelector('link[rel="icon"]') || {}).href || '');
console.log('AR', JSON.stringify(f1), 'iconHasDark', icon.includes('prefers-color-scheme'));
fs.writeFileSync('/downloads/f-favicon.svg', decodeURIComponent(icon.replace('data:image/svg+xml,', '')));
await p.evaluate(() => localStorage.setItem('eai.lang', 'en'));
await p.reload({ waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 1800));
await shot('f-header-en', await hb());
await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await new Promise(r => setTimeout(r, 500));
await shot('f-header-en-dark', await hb());
await p.screenshot({ path: '/downloads/f-home-en-dark.png' });
await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await new Promise(r => setTimeout(r, 600));
await shot('f-header-mobile', { x: 0, y: 0, width: 390, height: 76 });
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
// custom colours once more, on the final build
await p.evaluate(() => {
  const shape = { radius: 14, scale: 97, density: 90, controlRadius: 10 };
  const tokens = { logo1: { family: 'red', shade: '600' }, logo2: { family: 'blue', shade: '700' }, logo3: { family: 'yellow', shade: '400' }, logo4: { family: 'green', shade: '800' } };
  localStorage.setItem('eai.theme.v1', JSON.stringify({ tokens, shape }));
});
await p.reload({ waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 1800));
await shot('f-header-custom', await hb());
await p.screenshot({ path: '/downloads/f-home-custom.png' });
console.log('CUSTOM', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map(r => getComputedStyle(r).fill))));
await p.evaluate(() => localStorage.removeItem('eai.theme.v1'));
// quick regression: routes in both languages
const routes = ['/', '/explore', '/models', '/guide', '/settings'];
const bad = [];
for (const r of routes) {
  await p.goto(B + '#' + r, { waitUntil: 'networkidle2', timeout: 40000 });
  await new Promise(x => setTimeout(x, 600));
  const st = await p.evaluate(() => ({ len: (document.body.innerText || '').length, ov: document.documentElement.scrollWidth > window.innerWidth + 2 }));
  if (st.len < 200 || st.ov) bad.push({ r, ...st });
}
console.log('BAD', JSON.stringify(bad), 'ERRORS', JSON.stringify([...new Set(errs)].slice(0, 6)));
await b.close();
