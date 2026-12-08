import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => p.evaluate(() => {
  const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0];
  const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
  return {
    shown: btn ? btn.querySelector('.pick-value').textContent.trim() : null,
    expanded: btn ? btn.getAttribute('aria-expanded') : null,
    rows: list ? [...list.querySelectorAll('[role=option]')].map((o) => ({ t: o.textContent.replace('✓','').trim(), cls: o.className })) : null,
  };
});
await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await wait(800);
await p.evaluate(() => document.querySelectorAll('.cat-toolbar .pick-btn')[0].click());
await wait(300);
await p.evaluate(() => { const l = document.querySelectorAll('.cat-toolbar .pick-list')[0]; const o = [...l.querySelectorAll('[role=option]')].find((x) => x.textContent.includes('مدفوع')); o.click(); });
await wait(500);
console.log('after choosing:', JSON.stringify(await state()));
await p.evaluate(() => document.querySelectorAll('.cat-toolbar .pick-btn')[0].click());
await wait(300);
console.log('reopened:', JSON.stringify(await state()));
await p.keyboard.press('ArrowDown');
await wait(200);
console.log('after ArrowDown:', JSON.stringify(await state()));
await p.keyboard.press('Enter');
await wait(400);
console.log('after Enter:', JSON.stringify(await state()));
await b.close();
