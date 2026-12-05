import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 940, height: 1400, deviceScaleFactor: 2 });
await p.goto('file:///tmp/mirror/logos.html', { waitUntil: 'networkidle0' });
for (const [id, file] of [['optA','/tmp/logo-a.png'],['optB','/tmp/logo-b.png'],['optC','/tmp/logo-c.png'],['palette','/tmp/palette-new.png']]) {
  const el = await p.$('#' + id);
  await el.screenshot({ path: file });
  console.log('wrote', file);
}
await b.close();
