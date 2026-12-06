import puppeteer from 'puppeteer-core';
const B = 'http://localhost:8899/';
const out = (n) => `/downloads/${n}.png`;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0,200)); });
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,200)));
p.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url().slice(0,120)));
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

const header = async (name) => {
  const el = await p.$('.appbar');
  const box = await el.boundingBox();
  await p.screenshot({ path: out(name), clip: { x: 0, y: 0, width: 1440, height: Math.ceil(box.height + 16) } });
};
const markInfo = () => p.evaluate(() => {
  const svg = document.querySelector('.logo-tiles');
  if (!svg) return null;
  const rects = [...svg.querySelectorAll('rect')].map((r) => {
    const cs = getComputedStyle(r);
    return { fill: cs.fill };
  });
  const bb = svg.getBoundingClientRect();
  const icon = document.querySelector('link[rel="icon"]');
  return { rects, size: { w: Math.round(bb.width), h: Math.round(bb.height) }, iconLen: icon ? icon.href.length : 0 };
});

await p.goto(B, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 1200));
await header('v-header-ar-light');
console.log('AR', JSON.stringify(await markInfo()));

await p.click('.appbar .lang');
await new Promise(r => setTimeout(r, 700));
await header('v-header-en-light');
console.log('EN', JSON.stringify(await markInfo()));

await p.evaluate(() => {
  const shape = { radius: 14, scale: 97, density: 90, controlRadius: 10 };
  const tokens = {
    logo1: { family: 'red', shade: '600' },
    logo2: { family: 'blue', shade: '700' },
    logo3: { family: 'yellow', shade: '400' },
    logo4: { family: 'green', shade: '800' },
  };
  localStorage.setItem('eai.theme.v1', JSON.stringify({ tokens, shape }));
});
await p.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1200));
await header('v-header-custom-tiles');
console.log('CUSTOM', JSON.stringify(await markInfo()));

await p.evaluate(() => {
  const shape = { radius: 14, scale: 97, density: 90, controlRadius: 10 };
  localStorage.setItem('eai.theme.v1', JSON.stringify({ tokens: { logoMark: { family: 'red', shade: '500' }, brand: { family: 'blue', shade: '700' } }, shape }));
});
await p.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1000));
console.log('LEGACY', JSON.stringify(await markInfo()));

await p.evaluate(() => { localStorage.removeItem('eai.theme.v1'); });
await p.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1000));
await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
await new Promise(r => setTimeout(r, 400));
await header('v-header-en-dark');
console.log('DARK', JSON.stringify(await markInfo()));
await p.evaluate(() => { document.documentElement.dataset.theme = 'auto'; });

await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await new Promise(r => setTimeout(r, 500));
const el = await p.$('.appbar');
const box = await el.boundingBox();
await p.screenshot({ path: out('v-header-mobile'), clip: { x: 0, y: 0, width: 390, height: Math.ceil(box.height + 12) } });

const iconHref = await p.evaluate(() => { const i = document.querySelector('link[rel="icon"]'); return i ? i.href : null; });
if (iconHref) {
  const fs = await import('node:fs');
  fs.writeFileSync('/downloads/live-favicon.svg', decodeURIComponent(iconHref.replace('data:image/svg+xml,', '')));
}
console.log('ERRORS', JSON.stringify(errs.slice(0, 10)));
await b.close();
