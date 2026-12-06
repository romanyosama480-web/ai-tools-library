import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const DANGER = /(خروج|حذف|مسح|إزالة|الغاء|إلغاء|sign out|log out|delete|remove|revoke|احفظ|save|invite|دعوة|رجّع الافتراضي|reset)/i;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
let errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,120)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0,120)); });
await p.setViewport({ width: 1440, height: 950, deviceScaleFactor: 1 });
const routes = ['/', '/explore', '/models', '/settings'];
const report = [];
for (const lang of ['ar', 'en']) {
  for (const r of routes) {
    await p.goto(B + '#' + r, { waitUntil: 'networkidle2', timeout: 45000 });
    await p.evaluate((l) => localStorage.setItem('eai.lang', l), lang);
    await p.reload({ waitUntil: 'networkidle2' });
    await new Promise(x => setTimeout(x, 1400));
    const targets = await p.evaluate((dangerSrc) => {
      const danger = new RegExp(dangerSrc, 'i');
      const els = [...document.querySelectorAll('button:not([disabled]), a[href^="#"], summary, [role="tab"]')];
      return els.map((e, i) => ({
        i,
        text: (e.textContent || '').trim().slice(0, 42),
        tag: e.tagName.toLowerCase(),
        testid: e.getAttribute('data-testid') || '',
        skip: danger.test(e.textContent || '') || !e.offsetParent,
      })).filter((x) => !x.skip).slice(0, 14);
    }, DANGER.source);
    let clicked = 0; const bad = [];
    for (const t of targets) {
      errs = [];
      const before = p.url();
      try {
        const ok = await p.evaluate((i) => {
          const els = [...document.querySelectorAll('button:not([disabled]), a[href^="#"], summary, [role="tab"]')];
          const el = els[i];
          if (!el) return false;
          el.click(); return true;
        }, t.i);
        if (!ok) continue;
      } catch { continue; }
      await new Promise(x => setTimeout(x, 320));
      clicked++;
      if (errs.length) bad.push({ target: t.text, errs: errs.slice(0, 2) });
      if (p.url() !== before) { await p.goto(before, { waitUntil: 'networkidle2' }); await new Promise(x => setTimeout(x, 500)); }
    }
    report.push({ lang, r, clicked, bad });
    console.log(lang, r, 'clicked', clicked, 'problems', bad.length);
  }
}
const problems = report.filter((x) => x.bad.length);
console.log('PROBLEMS', JSON.stringify(problems).slice(0, 1200));
await b.close();
