import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const DANGER = /(خروج|حذف|مسح|إزالة|الغاء|إلغاء|sign out|log out|delete|remove|revoke|احفظ|save|invite|دعوة|رجّع الافتراضي|reset)/i;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
let errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,100)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0,100)); });
await p.setViewport({ width: 1440, height: 950, deviceScaleFactor: 1 });
const out = [];
for (const lang of ['ar', 'en']) {
  for (const r of ['/', '/explore', '/settings']) {
    try {
      await p.goto(B + '#' + r, { waitUntil: 'networkidle2', timeout: 40000 });
      await new Promise(x => setTimeout(x, 1500));
      const isAr = await p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('input[type=search]') || {}).placeholder || ''));
      if ((lang === 'en') === isAr) { await p.click('.appbar .lang'); await new Promise(x => setTimeout(x, 1200)); }
      const n = await p.evaluate((src) => {
        const danger = new RegExp(src, 'i');
        const els = [...document.querySelectorAll('button:not([disabled]), summary, [role="tab"]')]
          .filter((e) => e.offsetParent && !danger.test(e.textContent || ''));
        return els.length;
      }, DANGER.source);
      let clicked = 0; const bad = [];
      for (let i = 0; i < Math.min(n, 10); i++) {
        errs = [];
        try {
          const ok = await p.evaluate((src, idx) => {
            const danger = new RegExp(src, 'i');
            const els = [...document.querySelectorAll('button:not([disabled]), summary, [role="tab"]')]
              .filter((e) => e.offsetParent && !danger.test(e.textContent || ''));
            const el = els[idx];
            if (!el) return null;
            const label = (el.textContent || '').trim().slice(0, 40);
            el.click(); return label;
          }, DANGER.source, i);
          if (ok === null) continue;
          await new Promise(x => setTimeout(x, 300));
          clicked++;
          if (errs.length) bad.push({ t: ok, e: errs[0] });
        } catch (e) { bad.push({ t: 'click', e: String(e).slice(0, 60) }); }
      }
      out.push({ lang, r, available: n, clicked, bad });
      console.log(lang, r, 'buttons', n, 'clicked', clicked, 'problems', bad.length, bad.slice(0,2).map(x=>x.t).join('|'));
    } catch (e) {
      console.log(lang, r, 'ROUTE ERROR', String(e).slice(0, 80));
      out.push({ lang, r, error: String(e).slice(0, 80) });
    }
  }
}
console.log('SUMMARY', JSON.stringify(out.map(x => ({ l: x.lang, r: x.r, c: x.clicked, p: (x.bad || []).length }))));
await b.close();
