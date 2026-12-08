import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const route of ['#/t/1', '#/t/30', '#/', '#/explore']) {
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
  const t0 = Date.now();
  await p.goto(ORIGIN + '/' + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let seen = null;
  for (let i = 0; i < 60; i++) {
    const st = await p.evaluate(() => ({
      splash: /بنفتح الموقع|Opening the site/.test(document.body.innerText || ''),
      ready: !!(document.querySelector('.pf-acts') || document.querySelector('.tcard') || document.querySelector('.cat-toolbar')),
      head: (document.querySelector('h1,h2') || {}).textContent || '',
    }));
    if (st.ready) { seen = { ms: Date.now() - t0, head: st.head.trim().slice(0, 30) }; break; }
    await wait(250);
  }
  console.log(route, seen ? `ready in ${seen.ms}ms (${seen.head})` : 'NEVER RENDERED in 15s');
  await p.close();
}
await b.close();
