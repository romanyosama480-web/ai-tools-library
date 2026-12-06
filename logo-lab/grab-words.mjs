import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 4 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,1500));
const info = await p.evaluate(() => {
  const w = document.querySelector('.logo-words');
  const l = document.querySelector('.logo-lockup');
  const m = document.querySelector('.logo-tiles');
  const r = (e) => { const b = e.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height}; };
  const cs = w ? getComputedStyle(w.querySelector('b')) : null;
  return { words: w?r(w):null, lockup: l?r(l):null, mark: m?r(m):null,
    font: cs ? cs.fontFamily+' | '+cs.fontSize+' | '+cs.fontWeight : null,
    pageBg: getComputedStyle(document.body).backgroundColor };
});
console.log(JSON.stringify(info));
if (info.words) {
  const pad = 6;
  await p.screenshot({ path: '/downloads/wordmark-eai.png', clip: { x: info.words.x-pad, y: info.words.y-pad, width: info.words.w+pad*2, height: info.words.h+pad*2 } });
  await p.screenshot({ path: '/downloads/lockup-real.png', clip: { x: info.lockup.x-8, y: info.lockup.y-8, width: info.lockup.w+16, height: info.lockup.h+16 } });
  console.log('cropped');
}
await b.close();
