import puppeteer from 'puppeteer-core';
const ROUTES = ['#/', '#/explore', '#/where', '#/companies', '#/structure', '#/compare', '#/my-list', '#/search', '#/models', '#/guide', '#/new', '#/sources', '#/about', '#/settings', '#/account'];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 100)));
async function setLang(lang) {
  for (let i = 0; i < 3; i++) {
    const cur = await p.evaluate(() => document.documentElement.lang || '');
    if (cur.startsWith(lang)) return true;
    await p.evaluate(() => { const b = document.querySelector('.appbar .lang'); if (b) b.click(); });
    await new Promise((s) => setTimeout(s, 700));
  }
  return (await p.evaluate(() => document.documentElement.lang || '')).startsWith(lang);
}
let bad = 0;
await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 3000));
console.log('SIGNED-IN', await p.evaluate(() => !/لازم حساب|سجّل دخولك/.test(document.body.innerText)));
for (const scheme of ['light', 'dark']) {
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  for (const lang of ['ar', 'en']) {
    for (const r of ROUTES) {
      const before = errs.length;
      await p.goto('https://eai-world.pages.dev/' + r, { waitUntil: 'networkidle2', timeout: 30000 });
      await new Promise((s) => setTimeout(s, 800));
      await setLang(lang);
      const info = await p.evaluate(() => ({
        len: document.body.innerText.length,
        ov: document.documentElement.scrollWidth > window.innerWidth + 1,
        gated: /لازم حساب|سجّل دخولك/.test(document.body.innerText),
        dir: document.documentElement.dir,
      }));
      const newErrs = errs.length - before;
      if (info.ov || info.len < 300 || newErrs || info.gated) { bad++; console.log('ISSUE', scheme, lang, r, JSON.stringify({ ...info, newErrs })); }
    }
  }
}
console.log('BAD', bad, 'ERRORS', errs.length, JSON.stringify(errs.slice(0, 5)));
await b.close();
