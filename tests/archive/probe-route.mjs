import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
for (const r of ['#/', '#/explore', '#/browse', '#/search']) {
  await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await new Promise((x) => setTimeout(x, 2500));
  const info = await p.evaluate(() => ({ url: location.hash, hasGrid: !!document.querySelector('.tgrid'), hasCat: !!document.querySelector('.cat-toolbar'), text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 180) }));
  console.log(r, JSON.stringify(info));
}
await b.close();
