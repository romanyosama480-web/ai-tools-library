import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const rows = [];
for (const [lang, width] of [['ar', 320], ['ar', 390], ['en', 320], ['en', 390]]) {
  const p = await browser.newPage();
  await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch {} }, lang);
  await p.goto(B + '#/signin', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1500));
  await p.screenshot({ path: `/downloads/gate-${lang}-${width}-1-email.png` });
  let ok = false;
  for (let i = 0; i < 3 && !ok; i += 1) {
    await p.evaluate((v) => {
      const el = document.querySelector('input[type=email]');
      if (!el) return;
      const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      el.focus(); s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
    }, 'someone@example.com');
    await p.evaluate(() => { const b = document.querySelector('form.auth-form button[type=submit]'); if (b && !b.disabled) b.click(); });
    try { await p.waitForSelector('input[type=password]', { timeout: 4000 }); ok = true; } catch { await p.waitForSelector('input[type=email]', { timeout: 15000 }).catch(() => {}); await new Promise((r) => setTimeout(r, 800)); }
  }
  await new Promise((r) => setTimeout(r, 400));
  await p.screenshot({ path: `/downloads/gate-${lang}-${width}-2-password.png` });
  rows.push(await p.evaluate((l, w) => ({
    lang: l, width: w,
    title: document.querySelector('#auth-title')?.textContent,
    hasPw: !!document.querySelector('input[type=password]'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cardH: Math.round((document.querySelector('.auth-card')?.getBoundingClientRect().height) || 0),
    viewH: window.innerHeight,
    rows: [...document.querySelectorAll('.gate-list .oauth-btn, .gate-section')].map((b) => (b.textContent || '').trim()),
    gaps: (() => { const i = document.querySelector('input[type=password]'); const t = document.querySelector('.pw-toggle'); if (!i || !t) return null; const r = i.getBoundingClientRect(); const q = t.getBoundingClientRect(); return Math.round(Math.max(r.left, q.left) - Math.min(r.right, q.right)); })(),
  }), lang, width));
  await p.close();
}
for (const r of rows) console.log(JSON.stringify(r));
await browser.close();
