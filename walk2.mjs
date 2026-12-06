import puppeteer from 'puppeteer-core';
const ROUTES = ['#/', '#/explore', '#/companies', '#/compare', '#/models', '#/guide', '#/my-list', '#/account'];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 90)); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 90)));
// phone pass
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
let issues = 0;
for (const scheme of ['light', 'dark']) {
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  for (const r of ROUTES) {
    await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise((s) => setTimeout(s, 700));
    const i = await p.evaluate(() => ({
      ov: document.documentElement.scrollWidth > window.innerWidth + 1,
      sw: document.documentElement.scrollWidth,
      tiny: [...document.querySelectorAll('a,button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 26 || r.width < 26); }).length,
      len: document.body.innerText.length,
    }));
    if (i.ov || i.tiny > 0 || i.len < 300) { issues++; console.log('PHONE', scheme, r, JSON.stringify(i)); }
  }
}
await p.screenshot({ path: '/downloads/w-phone-ar.png' });
// click pass at desktop
await p.setViewport({ width: 1440, height: 900 });
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
let clicks = 0, dead = 0;
for (const r of ROUTES) {
  await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise((s) => setTimeout(s, 900));
  const n = await p.evaluate(() => document.querySelectorAll('main button, main a[href^="#/"], .appbar button').length);
  for (let i = 0; i < Math.min(n, 10); i++) {
    const url0 = await p.evaluate(() => location.hash);
    const ok = await p.evaluate((idx) => {
      const els = [...document.querySelectorAll('main button, main a[href^="#/"], .appbar button')];
      const el = els[idx]; if (!el) return false;
      if (/lang/.test(el.className || '') || /تسجيل الخروج|Sign out/.test(el.textContent || '')) return false;
      el.scrollIntoView({ block: 'center' }); el.click(); return true;
    }, i);
    if (!ok) continue;
    clicks++;
    await new Promise((s) => setTimeout(s, 450));
    const after = await p.evaluate(() => ({ h: location.hash, len: document.body.innerText.length, stuck: /جاري|loading/i.test(document.body.innerText.slice(0, 60)) }));
    if (after.len < 150 || after.stuck) { dead++; console.log('CLICK-ISSUE', r, i, JSON.stringify(after)); }
    if (after.h !== url0) { await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 }); await new Promise((s) => setTimeout(s, 700)); }
  }
}
console.log('PHONE-ISSUES', issues, 'CLICKS', clicks, 'DEAD', dead, 'ERRORS', errs.length, JSON.stringify(errs.slice(0, 4)));
await b.close();
