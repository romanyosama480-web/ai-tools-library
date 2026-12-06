import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1080, height: 500, deviceScaleFactor: 2 });
await p.goto('file:///tmp/mirror/logo-lab2/overview.html', { waitUntil: 'networkidle0' });
await new Promise(r=>setTimeout(r,300));
await p.screenshot({ path: '/downloads/marks-overview.png', fullPage: true });
console.log('shot overview');
await b.close();
