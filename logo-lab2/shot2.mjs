import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files'] });
const p = await b.newPage();
await p.setViewport({ width: 1080, height: 1200, deviceScaleFactor: 2 });
for (const [f, out] of [['sheet-a.html','/downloads/marks-a.png'],['sheet-b.html','/downloads/marks-b.png']]) {
  await p.goto('file:///tmp/mirror/logo-lab2/' + f, { waitUntil: 'networkidle0' });
  await new Promise(r=>setTimeout(r,400));
  await p.screenshot({ path: out, fullPage: true });
  console.log('shot', out);
}
await b.close();
