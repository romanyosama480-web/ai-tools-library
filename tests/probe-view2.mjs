import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'http://localhost:4411';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.goto(ORIGIN + '/#/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1800));
console.log(JSON.stringify(await p.evaluate(() => {
  const sw = document.querySelector('.cat-view');
  const bar = sw && sw.closest('.cat-toolbar');
  return { sw: !!sw, bar: !!bar, cls: sw ? sw.className : null, parent: sw && sw.parentElement ? sw.parentElement.className : null, count: document.querySelectorAll('.cat-view').length, url: location.href };
})));
console.log('ERR', JSON.stringify(errs.slice(0, 2)));
await b.close();
