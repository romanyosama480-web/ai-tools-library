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
const signedIn = await p.evaluate(() => !document.querySelector('[data-testid="login-gate"]'));
console.log('signedIn', signedIn);
const shotHeader = async (n) => {
  const el = await p.$('.appbar'); const bx = await el.boundingBox();
  await p.screenshot({ path: `/downloads/${n}.png`, clip: { x: 0, y: 0, width: 1440, height: Math.ceil(bx.height + 14) } });
};
const info = () => p.evaluate(() => ({
  fills: [...document.querySelectorAll('.logo-tiles rect')].map(r => getComputedStyle(r).fill),
  icon: (document.querySelector('link[rel="icon"]') || {}).href ? 'set' : 'missing',
  iconSvg: (document.querySelector('link[rel="icon"]') || {}).href || '',
}));
await shotHeader('p-header-ar');
const i1 = await info(); console.log('AR', JSON.stringify(i1.fills), i1.icon);
await p.click('.appbar .lang'); await new Promise(r => setTimeout(r, 800));
await shotHeader('p-header-en');
await p.screenshot({ path: '/downloads/p-home-en.png' });
// custom tiles
await p.evaluate(() => {
  const shape = { radius: 14, scale: 97, density: 90, controlRadius: 10 };
  const tokens = { logo1: { family: 'red', shade: '600' }, logo2: { family: 'blue', shade: '700' }, logo3: { family: 'yellow', shade: '400' }, logo4: { family: 'green', shade: '800' } };
  localStorage.setItem('eai.theme.v1', JSON.stringify({ tokens, shape }));
});
await p.reload({ waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 1800));
await shotHeader('p-header-custom');
const i2 = await info(); console.log('CUSTOM', JSON.stringify(i2.fills));
await p.evaluate(() => localStorage.removeItem('eai.theme.v1'));
await p.reload({ waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 1800));
// dark
await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await new Promise(r => setTimeout(r, 500));
await shotHeader('p-header-dark');
await p.screenshot({ path: '/downloads/p-home-dark.png' });
const i3 = await info(); console.log('DARK', JSON.stringify(i3.fills));
fs.writeFileSync('/downloads/p-favicon.svg', decodeURIComponent(i3.iconSvg.replace('data:image/svg+xml,', '')));
// route sweep, light and dark, English
await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
const routes = ['/', '/explore', '/surfaces', '/companies', '/tree', '/compare', '/mine', '/search', '/models', '/guide', '/news', '/sources', '/about', '/settings', '/account'];
const bad = [];
for (const r of routes) {
  await p.goto(B + '#' + r, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r2 => setTimeout(r2, 700));
  const st = await p.evaluate(() => ({
    h1: (document.querySelector('h1') || {}).textContent || '',
    len: (document.body.innerText || '').length,
    gate: Boolean(document.querySelector('[data-testid="login-gate"]')),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
  }));
  if (st.gate || st.len < 200 || st.overflow) bad.push({ r, ...st });
  console.log('route', r, st.len, st.overflow ? 'OVERFLOW' : 'ok');
}
console.log('BADROUTES', JSON.stringify(bad));
console.log('ERRORS', JSON.stringify([...new Set(errs)].slice(0, 8)));
await b.close();
