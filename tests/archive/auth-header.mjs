// Sign-in / create-account header check: no search, logo + language toggle centred, both languages.
import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-anon', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(3500);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test(document.body.innerText || ''));
const toEn = async () => { if (await hasAr()) { await p.evaluate(() => { const x = [...document.querySelectorAll('.appbar button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); } };
const toAr = async () => { if (!(await hasAr())) { await p.evaluate(() => { const x = [...document.querySelectorAll('.appbar button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); } };
const state = () => p.evaluate(() => {
  const bar = document.querySelector('.appbar');
  const inner = document.querySelector('.appbar-inner');
  const brand = document.querySelector('.appbar-brand');
  const lang = document.querySelector('.appbar-actions .lang');
  const search = document.querySelector('.appbar-search');
  const searchInput = document.querySelector('input[type=search]');
  const searchBtn = [...document.querySelectorAll('.appbar button')].find((x) => /^(Search|بحث)$/.test((x.textContent || '').trim()));
  const vw = window.innerWidth;
  const bb = brand ? brand.getBoundingClientRect() : null;
  const lb = lang ? lang.getBoundingClientRect() : null;
  return {
    signedOut: Boolean(document.querySelector('.gate')),
    cls: bar ? bar.className : 'none',
    searchForm: Boolean(search), searchInput: Boolean(searchInput), searchButton: Boolean(searchBtn),
    brandCenter: bb ? Math.round(bb.left + bb.width / 2) : null,
    langCenter: lb ? Math.round(lb.left + lb.width / 2) : null,
    groupCenter: bb && lb ? Math.round((bb.left + lb.right) / 2) : null,
    viewportCenter: Math.round(vw / 2),
    gap: bb && lb ? Math.round(lb.left - bb.right) : null,
  };
});
const out = {};
await toEn();
out.enSignIn = await state();
await p.screenshot({ path: '/downloads/auth-en-signin.png' }).catch(() => undefined);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /Create account/i.test(y.textContent || '')); if (x) x.click(); });
await wait(1000);
out.enCreate = await state();
await p.screenshot({ path: '/downloads/auth-en-create.png' }).catch(() => undefined);
await toAr();
out.arCreate = await state();
await p.screenshot({ path: '/downloads/auth-ar-create.png' }).catch(() => undefined);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => /تسجيل الدخول|Sign in/i.test(y.textContent || '')); if (x) x.click(); });
await wait(900);
out.arSignIn = await state();
await p.screenshot({ path: '/downloads/auth-ar-signin.png' }).catch(() => undefined);
console.log(JSON.stringify(out, null, 1));
await b.close();
