import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const errs = [];
for (const lang of ['ar', 'en']) {
  for (const width of [390, 320]) {
    const p = await browser.newPage();
    p.on('pageerror', (e) => errs.push(`${lang}${width}: ${String(e).slice(0, 120)}`));
    await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
    await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch {} }, lang);
    await p.goto(B + '#/signin', { waitUntil: 'networkidle2' });
    await p.waitForSelector('input[type=email]', { timeout: 25000 });
    const step1 = await p.evaluate(() => ({
      title: document.querySelector('#auth-title')?.textContent,
      sub: document.querySelector('.auth-sub')?.textContent,
      buttons: [...document.querySelectorAll('form.auth-form button, .gate-list button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 8),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    await p.screenshot({ path: `/tmp/live-${lang}-${width}-1email.png`, fullPage: false });
    await p.evaluate((v) => {
      const el = document.querySelector('input[type=email]');
      const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      el.focus(); s.call(el, 'someone@example.com'); el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
    await new Promise((r) => setTimeout(r, 800));
    const step2 = await p.evaluate(() => ({
      title: document.querySelector('#auth-title')?.textContent,
      sub: document.querySelector('.auth-sub')?.textContent,
      hasPw: !!document.querySelector('input[type=password]'),
      buttons: [...document.querySelectorAll('form.auth-form button')].map((b) => (b.textContent || '').trim()).filter(Boolean),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      pad: document.querySelector('input[type=password]') ? getComputedStyle(document.querySelector('input[type=password]')).paddingInlineEnd : null,
    }));
    await p.screenshot({ path: `/tmp/live-${lang}-${width}-2pw.png` });
    console.log(lang, width, 'STEP1', JSON.stringify(step1));
    console.log(lang, width, 'STEP2', JSON.stringify(step2));
    await p.close();
  }
}
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
