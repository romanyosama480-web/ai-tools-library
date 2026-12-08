import puppeteer from 'puppeteer-core';
const PORT = process.argv[2];
const setVal = (el, v) => { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; el.focus(); s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
for (const lang of ['ar', 'en']) {
  for (const width of [390, 320]) {
    const p = await browser.newPage();
    await p.setViewport({ width, height: 780 });
    await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch {} }, lang);
    await p.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
    await p.waitForSelector('input[type=email]', { timeout: 20000 });
    await p.evaluate((v, f) => { const el = document.querySelector('input[type=email]'); (0, eval)(`(${f})`)(el, v); }, 'someone@example.com', setVal.toString());
    await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
    await new Promise((r) => setTimeout(r, 700));
    await p.evaluate((v, f) => { const el = document.querySelector('input[type=password]'); (0, eval)(`(${f})`)(el, v); }, 'Abcdefghij1234567890Klmnopqrs', setVal.toString());
    const m = await p.evaluate(() => {
      const inp = document.querySelector('input[type=password]');
      const tog = document.querySelector('.pw-toggle');
      const r = inp.getBoundingClientRect(); const t = tog.getBoundingClientRect();
      const cs = getComputedStyle(inp);
      return { overlap: Math.round(Math.min(r.right, t.right) - Math.max(r.left, t.left)), padEnd: cs.paddingInlineEnd, val: inp.value.length, w: Math.round(r.width) };
    });
    console.log(lang, width, JSON.stringify(m));
    await p.screenshot({ path: `/tmp/shot-pw-${lang}-${width}.png` });
    await p.close();
  }
}
// the new-account screen: password + confirm
const p = await browser.newPage();
await p.setViewport({ width: 390, height: 844 });
await p.evaluateOnNewDocument(() => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: 'ar' })); } catch {} });
await p.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2' });
await p.waitForSelector('[role=tab]', { timeout: 20000 });
await p.evaluate(() => { const t = [...document.querySelectorAll('[role=tab],button')].find((x) => /^(حساب جديد|Sign up)$/.test((x.textContent || '').trim())); t && t.click(); });
await new Promise((r) => setTimeout(r, 600));
await p.evaluate((v, f) => { const el = document.querySelector('input[type=email]'); (0, eval)(`(${f})`)(el, v); }, 'new@example.com', setVal.toString());
await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
await new Promise((r) => setTimeout(r, 900));
const txt = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 220));
console.log('setpw screen:', txt);
await p.screenshot({ path: '/tmp/shot-setpw-ar-390.png' });
await browser.close();
