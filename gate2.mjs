import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width:1280, height:1000, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',(e)=>errs.push(String(e).slice(0,140)));
await p.goto('https://eai-world.pages.dev/#/signin', { waitUntil:'networkidle2', timeout:45000 });
await p.waitForSelector('[data-testid=login-gate]', { timeout:25000 });
await new Promise(r=>setTimeout(r,1200));
console.log(JSON.stringify(await p.evaluate(() => ({
  buttons: [...document.querySelectorAll('[data-testid=login-gate] button')].map(e => (e.textContent||'').trim().slice(0,38)),
  badge: !!document.querySelector('[data-testid=ms-link-soon]'),
  addRow: !!document.querySelector('[data-testid=opt-add-email]'),
}))));
await p.screenshot({ path:'/downloads/r70-gate.png', clip:{ x:0, y:0, width:1280, height:1000 } });
console.log('ERRORS', errs.length);
await b.close();
