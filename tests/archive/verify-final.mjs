import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
// A) the old library file must be gone
try { const r = await fetch(`${BASE}tools.json`); out.toolsJson = { status: r.status, type: r.headers.get('content-type') }; } catch (e) { out.toolsJson = { error: String(e).slice(0, 80) }; }
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(3000);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
const toEn = async () => { if (await hasAr()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); } };
const toAr = async () => { if (!(await hasAr())) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); } };
const go = async (h) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await wait(700); };
const text = () => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const search = async (q) => {
  await go('search');
  await p.evaluate((v) => { const i = document.querySelector('input[type=search]'); if (!i) return; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, q);
  await wait(600);
  return (await text()).slice(0, 260);
};
await toEn();
out.enHome = (await text()).slice(0, 200);
out.enCount = await p.evaluate(() => { const m = document.body.innerText.match(/(\d[\d,]*)\s+tools/i); return m ? m[1] : null; });
out.enSearch1175 = await search('L1B3RT4S');
out.enSearchLiberation = await search('liberation prompts');
out.enSearchPlinius = await search('elder-plinius');
await go('explore');
out.enExploreCount = await p.evaluate(() => { const m = document.body.innerText.match(/(\d[\d,]*)\s+tools/i); return m ? m[1] : null; });
await toAr();
out.arCount = await p.evaluate(() => { const m = document.body.innerText.match(/(\d[\d,]*)\s+أداة/); return m ? m[1] : null; });
out.arSearch1175 = (await search('L1B3RT4S')).slice(0, 160);
await toEn();
// C) dark theme across pages
await go('settings');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === 'Dark'); if (x) x.click(); });
await wait(1200);
// D) undo toast: appears, then clears itself, and does not follow
out.undoAfterChange = await p.evaluate(() => Boolean(document.querySelector('.pf-undo')));
await wait(7000);
out.undoAfter7s = await p.evaluate(() => Boolean(document.querySelector('.pf-undo')));
await go('explore');
await wait(1200);
out.undoOnOtherPage = await p.evaluate(() => Boolean(document.querySelector('.pf-undo')));
const probe = () => p.evaluate(() => {
  const g = document.querySelector('.file-ground');
  const c = document.querySelector('.file-card');
  const rail = document.querySelector('.app-rail');
  const px = (el) => (el ? getComputedStyle(el).backgroundColor : 'none');
  return { theme: document.documentElement.dataset.theme, ground: px(g), card: px(c), rail: px(rail), body: getComputedStyle(document.body).backgroundColor };
});
out.darkProbe = {};
for (const r of ['', 'explore', 'companies', 't/1', 'models', 'settings', 'search', 'surfaces']) {
  await go(r);
  await wait(500);
  out.darkProbe[r || 'home'] = await probe();
  if (['', 'explore', 't/1', 'settings', 'companies', 'models'].includes(r)) await p.screenshot({ path: `/downloads/dark-en-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
}
await toAr();
out.darkProbeAr = {};
for (const r of ['', 'explore', 't/1', 'settings']) {
  await go(r);
  await wait(500);
  out.darkProbeAr[r || 'home'] = await probe();
  await p.screenshot({ path: `/downloads/dark-ar-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
}
// back to the default look for the QA account
await go('settings');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['Follow device', 'حسب الجهاز'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(800);
out.themeReset = await p.evaluate(() => document.documentElement.dataset.theme);
const light = (v) => v && /^rgb\(24[0-9], 24[0-9], 24[0-9]\)$/.test(v);
const darkOk = (o) => Object.entries(o).map(([k, v]) => `${k}:ground=${v.ground} card=${v.card} rail=${v.rail}`).join(' | ');
console.log(JSON.stringify({
  toolsJson: out.toolsJson, enCount: out.enCount, enExploreCount: out.enExploreCount, arCount: out.arCount,
  search1175en: out.enSearch1175, searchLiberation: out.enSearchLiberation, searchPlinius: out.enSearchPlinius, search1175ar: out.arSearch1175,
  undoAfterChange: out.undoAfterChange, undoAfter7s: out.undoAfter7s, undoOnOtherPage: out.undoOnOtherPage, themeReset: out.themeReset,
  darkEn: darkOk(out.darkProbe), darkAr: darkOk(out.darkProbeAr),
}, null, 1));
await b.close();
