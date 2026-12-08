import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const route of ['', '#/explore']) {
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
  const t0 = Date.now();
  await p.goto('https://eai-world.pages.dev/' + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let ms = null;
  for (let i = 0; i < 60; i++) {
    const ready = await p.evaluate(() => !!document.querySelector('[data-testid=login-gate]'));
    if (ready) { ms = Date.now() - t0; break; }
    await wait(200);
  }
  const asset = await p.evaluate(() => (document.querySelector('script[src*="assets/index-"]') || {}).src || '');
  console.log(`${route || '(root)'}: gate ready in ${ms ?? 'never'}ms, bundle ${asset.split('/').pop()}`);
  await p.close();
}
await b.close();
