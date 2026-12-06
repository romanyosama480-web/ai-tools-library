import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
await p.goto('file:///tmp/fav/mark.html', { waitUntil: 'networkidle0' });
await p.screenshot({ path: '/tmp/fav/mark512.png', omitBackground: true });
console.log('shot');
await b.close();
