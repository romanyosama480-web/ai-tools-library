import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const lang of ['ar', 'en']) {
  await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForSelector('.tcard', { timeout: 60000 });
  await wait(800);
  if (lang === 'en') {
    const cur = await p.evaluate(() => (document.querySelector('.pf-wrap') || {}).getAttribute ? document.querySelector('.pf-wrap').getAttribute('data-lang') : 'ar');
    if (cur !== 'en') { await p.evaluate(() => document.querySelector('[data-testid="lang-switch"]').click()); await wait(700); }
  }
  for (let k = 0; k < 4; k++) {
    const open = await p.evaluate(() => { const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0]; return btn ? btn.getAttribute('aria-expanded') : null; });
    if (open === 'true') break;
    await p.evaluate(() => document.querySelectorAll('.cat-toolbar .pick-btn')[0].click());
    await wait(300);
  }
  await p.evaluate((l) => {
    const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
    const want = l === 'ar' ? 'مدفوع' : 'Paid';
    const o = [...list.querySelectorAll('[role=option]')].find((x) => x.textContent.includes(want));
    if (o) o.click();
  }, lang);
  await wait(500);
  for (let k = 0; k < 4; k++) {
    const open = await p.evaluate(() => { const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0]; return btn ? btn.getAttribute('aria-expanded') : null; });
    if (open === 'true') break;
    await p.evaluate(() => document.querySelectorAll('.cat-toolbar .pick-btn')[0].click());
    await wait(300);
  }
  const el = await p.$('.cat-toolbar .pick-list');
  await el.screenshot({ path: `/downloads/pick-r93-${lang}-list.png` });
  console.log(lang, 'list captured');
}
await b.close();
