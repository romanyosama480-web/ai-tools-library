import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0,200)));
await p.goto('http://localhost:4410/#/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
console.log(JSON.stringify(await p.evaluate(() => ({
  text: document.body.innerText.slice(0, 80),
  vars: ['--pf-undo-bg','--pf-undo-radius','--pf-undo-size','--pf-undo-shadow','--pf-undo-alpha','--pf-undo-font'].map(v => v + '=' + getComputedStyle(document.documentElement).getPropertyValue(v).trim()),
}))));
console.log('ERRORS ' + JSON.stringify(errs));
await b.close();
