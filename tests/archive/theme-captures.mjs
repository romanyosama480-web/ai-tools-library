import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ready = async () => { for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('[role="radio"]').length); if (n === 3) break; await wait(250); } await wait(600); };
const click = (re) => p.evaluate((r) => { const el = [...document.querySelectorAll('button')].find((x) => new RegExp(r).test(x.textContent || '')); if (el) { el.click(); return true; } return false; }, re);
for (const [label, re] of [['dark', 'غامق'], ['light', 'فاتح']]) {
  await p.goto(ORIGIN + '/#/settings', { waitUntil: 'load' }); await ready();
  await click(re); await wait(900);
  const shot = async (suffix) => {
    const el = await p.evaluateHandle(() => { const g = document.querySelector('[role="radiogroup"]'); return g.closest('.file-control') || g; });
    await el.asElement().screenshot({ path: `/downloads/switch-${label}-${suffix}.png` });
  };
  await shot('ar');
  console.log(label, await p.evaluate(() => document.documentElement.getAttribute('data-theme') + ' body=' + getComputedStyle(document.body).backgroundColor + ' header=' + (document.querySelector('header') ? getComputedStyle(document.querySelector('header')).backgroundColor : 'none')));
  await click('English'); await wait(1400);
  await shot('en');
  await click('عربي'); await wait(800);
}
await b.close();
