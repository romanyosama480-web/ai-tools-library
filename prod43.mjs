import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 120)));
const routes = ['#/', '#/explore', '#/companies', '#/compare', '#/guide', '#/admin'];
for (const r of routes) {
  await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise((s) => setTimeout(s, 900));
  const t = await p.evaluate(() => document.body.innerText.length);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  console.log(r, 'text', t, ov ? 'OVERFLOW' : 'ok');
}
console.log('errors', errs.length, JSON.stringify(errs.slice(0, 4)));
await b.close();
