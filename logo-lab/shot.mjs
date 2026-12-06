import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1400, height: 1200, deviceScaleFactor: 2 });
for (const [file, out, full] of [['light.html', '/downloads/logo-variants-light.png', true], ['dark.html', '/downloads/logo-variants-dark.png', true], ['zoom.html', '/downloads/logo-corner-zoom.png', true]]) {
  await p.goto('file:///tmp/mirror/logo-lab/' + file, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 400));
  await p.screenshot({ path: out, fullPage: full });
  console.log('shot', out);
}
await b.close();
