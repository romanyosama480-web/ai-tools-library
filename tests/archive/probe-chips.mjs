import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(2500);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await hasAr()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); }
await p.evaluate(() => { location.hash = '#/settings'; }); await wait(1000);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === 'Dark'); if (x) x.click(); }); await wait(1200);
await p.evaluate(() => { location.hash = '#/'; }); await wait(900);
const res = await p.evaluate(() => {
  const parse = (c) => { const m = String(c).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
  const over = (f, b2) => ({ r: f.r * f.a + b2.r * (1 - f.a), g: f.g * f.a + b2.g * (1 - f.a), b: f.b * f.a + b2.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b2) => { const l1 = lum(a), l2 = lum(b2); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const bgOf = (el) => { let st = [], n = el; while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0.02) { st.push(c); if (c.a >= 0.99) break; } n = n.parentElement; } let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) base = over(st[i], base); return base; };
  const wanted = /^(Arabic|مدعوم|مدعوم جزئي|Android|iOS|Desktop|Web|WhatsApp|Free|Freemium|Paid|مجاني|مجاني بحدود|مدفوع)$/;
  const out = [];
  document.querySelectorAll('*').forEach((el) => {
    if (el.children.length) return;
    const t = (el.textContent || '').trim();
    if (!wanted.test(t)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 4) return;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); const bg = bgOf(el); if (!fg) return;
    const got = ratio(over(fg, bg), bg);
    out.push({ t, tag: el.tagName, cls: String(el.className).slice(0, 40), parentCls: String(el.parentElement?.className || '').slice(0, 40), color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, ratio: Math.round(got * 100) / 100, size: cs.fontSize, weight: cs.fontWeight });
  });
  const seen = new Set();
  return out.filter((o) => { const k = o.t + o.cls + o.parentCls; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 24);
});
console.log(JSON.stringify(res, null, 1));
await b.close();
