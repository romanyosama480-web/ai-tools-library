import puppeteer from 'puppeteer-core';
import crypto from 'node:crypto';
import fs from 'node:fs';
const B = 'https://eai-world.pages.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await p.goto(B, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 2200));
const langNow = () => p.evaluate(() => {
  const ph = (document.querySelector('input[type=search]') || {}).placeholder || '';
  return { lang: document.documentElement.lang, dir: document.documentElement.dir, ph, arabic: /[\u0600-\u06FF]/.test(ph) };
});
const shot = async (n) => { const el = await p.$('.appbar'); const bx = await el.boundingBox();
  await p.screenshot({ path: `/downloads/${n}.png`, clip: { x: 0, y: 0, width: 1440, height: Math.ceil(bx.height + 14) } }); };
const toggle = async () => { await p.click('.appbar .lang'); await new Promise(r => setTimeout(r, 1200)); };
await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
let st = await langNow();
if (st.arabic) { await toggle(); st = await langNow(); }
console.log('EN state', JSON.stringify(st));
await shot('f2-header-en-light');
await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
await new Promise(r => setTimeout(r, 500));
await shot('f2-header-en-dark');
await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
await toggle();
st = await langNow();
console.log('AR state', JSON.stringify(st));
await shot('f2-header-ar-light');
await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
await new Promise(r => setTimeout(r, 500));
await shot('f2-header-ar-dark');
for (const f of ['f2-header-en-light','f2-header-en-dark','f2-header-ar-light','f2-header-ar-dark']) {
  const h = crypto.createHash('md5').update(fs.readFileSync(`/downloads/${f}.png`)).digest('hex').slice(0, 10);
  console.log(f, h);
}
await b.close();
