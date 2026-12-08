// Dark-mode contrast audit over every element that carries its own text.
import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const LANG = process.argv[2] || 'en';
const OUT = process.argv[3] || '/tmp/contrast.json';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(2500);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (LANG === 'en' && (await hasAr())) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); }
if (LANG === 'ar' && !(await hasAr())) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); }
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(1200);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['Dark', 'غامق'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1200);

const audit = () => p.evaluate(() => {
  const parse = (c) => { const m = String(c).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
  const over = (f, b2) => ({ r: f.r * f.a + b2.r * (1 - f.a), g: f.g * f.a + b2.g * (1 - f.a), b: f.b * f.a + b2.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b2) => { const l1 = lum(a), l2 = lum(b2); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const bgOf = (el) => { let st = [], n = el; while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0.02) { st.push(c); if (c.a >= 0.99) break; } n = n.parentElement; } let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) base = over(st[i], base); return base; };
  const out = [];
  const seen = new Set();
  document.querySelectorAll('body *').forEach((el) => {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim().replace(/\s+/g, ' ');
    if (!own) return;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    if (r.bottom < -200 || r.top > 4000) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
    const fg = parse(cs.color);
    if (!fg || fg.a < 0.1) return;
    const bg = bgOf(el);
    const size = parseFloat(cs.fontSize);
    const weight = +cs.fontWeight || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const got = ratio(over(fg, bg), bg);
    const key = String(el.className) + '|' + own.slice(0, 18);
    if (seen.has(key)) return;
    seen.add(key);
    if (got < need) out.push({ cls: (String(el.className || el.tagName) || el.tagName).slice(0, 46), tag: el.tagName, txt: own.slice(0, 30), got: Math.round(got * 100) / 100, need, color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, size });
  });
  return out;
});

const pages = ['', 'explore', 't/1', 'models', 'companies', 'search', 'settings', 'mine', 'compare', 'surfaces', 'guide', 'about', 'sources', 'news', 'tree'];
const all = {};
for (const r of pages) {
  await p.evaluate((x) => { location.hash = '#/' + x; }, r);
  await wait(650);
  const res = await audit();
  if (res.length) all[r || 'home'] = res;
}
const fs = await import('node:fs');
fs.writeFileSync(OUT, JSON.stringify(all, null, 1));
const count = Object.values(all).reduce((a, b2) => a + b2.length, 0);
console.log('lang', LANG, 'pages-with-failures', Object.keys(all).length, 'failures', count);
await b.close();
