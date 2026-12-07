import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3000));
console.log(JSON.stringify(await p.evaluate(() => ({
  url: location.href,
  title: document.title,
  gate: !!document.querySelector('[data-testid=login-gate]'),
  cat: !!document.querySelector('[data-testid=catalogue]'),
  hasToggle: !!document.querySelector('[data-testid=filters-toggle]'),
  bodyStart: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 220),
}))));
await p.screenshot({ path: '/downloads/r61-live-phone-explore.png' });
await b.close();
