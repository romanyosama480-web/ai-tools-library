import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 3500));
const t = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 420));
console.log('TEXT', t);
console.log('LEN', await p.evaluate(() => document.body.innerText.length));
await b.close();
