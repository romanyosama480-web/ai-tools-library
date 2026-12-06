import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
await p.goto('http://localhost:8898/#/admin', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 3000));
const info = await p.evaluate(() => ({
  testids: [...document.querySelectorAll('[data-testid]')].slice(0,12).map(e => e.getAttribute('data-testid')),
  text: (document.body.innerText || '').slice(0, 300),
}));
console.log(JSON.stringify(info, null, 1));
await p.screenshot({ path: '/downloads/v-debug-admin.png' });
await b.close();
