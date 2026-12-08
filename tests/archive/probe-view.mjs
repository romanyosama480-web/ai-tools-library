import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errs=[]; p.on('pageerror', e=>errs.push(String(e).slice(0,160)));
for (const route of ['#/', '#/search', '#/c/writing']) {
  await p.goto('http://localhost:4410/' + route, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r=>setTimeout(r,2200));
  const out = await p.evaluate(() => ({
    catView: document.querySelectorAll('.cat-view').length,
    toolbar: document.querySelectorAll('.cat-toolbar').length,
    hashes: [...document.querySelectorAll('[class*=cat-]')].map(e=>e.className).slice(0,6),
    text: document.body.innerText.replace(/\s+/g,' ').slice(0, 120),
  }));
  console.log(route, JSON.stringify(out));
}
console.log('ERR', JSON.stringify(errs.slice(0,2)));
await b.close();
