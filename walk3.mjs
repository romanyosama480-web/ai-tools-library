import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
for (const r of ['#/', '#/explore', '#/my-list']) {
  await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise((s) => setTimeout(s, 900));
  const tiny = await p.evaluate(() => [...document.querySelectorAll('a,button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 26 || r.width < 26); }).slice(0, 12).map((e) => ({ t: (e.textContent || '').trim().slice(0, 22), c: (e.className || '').toString().slice(0, 30), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
  console.log('TINY', r, JSON.stringify(tiny));
  if (r === '#/my-list') console.log('MYLIST', JSON.stringify((await p.evaluate(() => document.body.innerText)).slice(0, 330)));
  await p.screenshot({ path: '/downloads/w-phone' + r.replace(/[#/]/g, '-') + '.png', fullPage: false });
}
await b.close();
