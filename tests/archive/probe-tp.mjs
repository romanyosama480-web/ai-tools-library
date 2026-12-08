import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = () => p.evaluate(() => ({
  hash: location.hash,
  heads: [...document.querySelectorAll('h1,h2,h3')].map((e) => e.textContent.trim()).slice(0, 2),
  acts: [...document.querySelectorAll('.pf-acts button')].map((e) => e.textContent.trim()),
  chips: [...document.querySelectorAll('.pf-chip')].map((e) => e.textContent.trim()).slice(0, 3),
  text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 120),
}));
await p.goto(ORIGIN + '/#/t/1', { waitUntil: 'domcontentloaded', timeout: 60000 });
await wait(1500);
console.log('fresh load:', JSON.stringify(await snap()));
await p.reload({ waitUntil: 'domcontentloaded' });
await wait(2500);
console.log('after reload:', JSON.stringify(await snap()));
// find a tool page that has related chips
for (const id of [12, 30, 55, 90]) {
  await p.goto(ORIGIN + '/#/t/' + id, { waitUntil: 'domcontentloaded' });
  await wait(1200);
  const s = await snap();
  console.log('t/' + id + ':', JSON.stringify({ head: s.heads[0], chips: s.chips, acts: s.acts.length }));
}
await b.close();
