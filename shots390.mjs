import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
for (const r of ['', 'settings', 'surfaces', 't/1', 'co/openai']) {
  await p.goto(`http://127.0.0.1:8901/#/${r}`, { waitUntil: 'networkidle0' });
  await new Promise((x) => setTimeout(x, 300));
  const name = r === '' ? 'home' : r.replace('/', '-');
  await p.screenshot({ path: `/downloads/r61-phone-${name}.png` });
}
await b.close();
