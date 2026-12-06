import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2500));
console.log('BTNS', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim().slice(0, 26)).slice(0, 14))));
console.log('INPUTS', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('input')].map((e) => e.type + ':' + (e.getAttribute('data-testid') || e.name || '')))));
await p.screenshot({ path: '/downloads/gate-now.png' });
await b.close();
