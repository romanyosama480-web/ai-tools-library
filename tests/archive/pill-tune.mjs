// Tuning pass: apply candidate CSS to the live gate and measure how far each pill's text ink
// sits from the pill's centre. Nothing is deployed from here; this picks the rule that lands.
//   node tests/pill-tune.mjs
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'https://eai-world.pages.dev';
const CANDIDATES = {
  current: '',
  flexOne: `
    .gate-soon, .auth-tabs button, .gate-list .oauth-btn > span, .gate-wait button {
      display: inline-flex; align-items: center; justify-content: center; line-height: 1;
    }
  `,
  flexOnePad: `
    .gate-soon, .auth-tabs button, .gate-list .oauth-btn > span, .gate-wait button {
      display: inline-flex; align-items: center; justify-content: center; line-height: 1;
    }
    .gate-soon { padding: 4px 9px; }
  `,
  flexNudge: `
    .gate-soon, .auth-tabs button, .gate-list .oauth-btn > span, .gate-wait button {
      display: inline-flex; align-items: center; justify-content: center; line-height: 1;
      padding-block-end: 2px;
    }
  `,
};

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = () => {
  const ink = (el) => {
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && (n.nodeValue || '').trim());
    if (!node) return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lb = range.getClientRects()[0];
    if (!lb) return null;
    const cs = getComputedStyle(el);
    const c = document.createElement('canvas').getContext('2d');
    c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = c.measureText((node.nodeValue || '').trim());
    const asc = m.actualBoundingBoxAscent;
    const desc = m.actualBoundingBoxDescent;
    const emAsc = typeof m.fontBoundingBoxAscent === 'number' ? m.fontBoundingBoxAscent : asc;
    const emDesc = typeof m.fontBoundingBoxDescent === 'number' ? m.fontBoundingBoxDescent : desc;
    const half = (lb.height - (emAsc + emDesc)) / 2;
    const baseline = lb.top + half + emAsc;
    return { top: baseline - asc, bottom: baseline + desc, left: lb.left, right: lb.right };
  };
  const one = (el, name, centred) => {
    if (!el) return { name, missing: true };
    const b = el.getBoundingClientRect();
    const k = ink(el);
    if (!k) return { name, missing: 'text' };
    return {
      name,
      v: Math.round(((k.top - b.top) - (b.bottom - k.bottom)) * 10) / 10,
      h: centred ? Math.round(((k.left - b.left) - (b.right - k.right)) * 10) / 10 : null,
    };
  };
  const out = [];
  out.push(one(document.querySelector('[data-testid=ms-link-soon]'), 'ms-soon', true));
  [...document.querySelectorAll('.auth-tabs button')].forEach((t, i) => out.push(one(t, `tab-${i + 1}`, true)));
  out.push(one(document.querySelector('.gate-wait button, .gate-wait .btn'), 'telegram-open', true));
  const cancel = [...document.querySelectorAll('button, a')].find((x) => /^إلغاء$|^Cancel$/.test((x.textContent || '').trim()));
  out.push(one(cancel, 'cancel', true));
  [...document.querySelectorAll('.gate-list .oauth-btn')].slice(0, 6).forEach((l, i) => {
    const span = l.querySelector('span');
    out.push(one(span || l, `row-${i + 1}`, false));
  });
  return out;
};

for (const lang of ['ar', 'en']) {
  for (const [name, css] of Object.entries(CANDIDATES)) {
    const page = await browser.newPage();
    await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((l) => {
      try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
    }, lang);
    await page.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.gate-list .oauth-btn')].find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
      if (t) t.click();
    });
    if (css) await page.addStyleTag({ content: css });
    await wait(900);
    const rows = await page.evaluate(probe);
    const worst = rows.filter((r) => !r.missing).reduce((a, r) => Math.max(a, Math.abs(r.v), Math.abs(r.h || 0)), 0);
    console.log(`${lang}/${name} worst=${worst} ` + JSON.stringify(rows.filter((r) => !r.missing).map((r) => `${r.name}:${r.v}${r.h === null ? '' : '/' + r.h}`)));
    await page.close();
  }
}
await browser.close();
