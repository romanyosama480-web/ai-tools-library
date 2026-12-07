// Design previews for the undo toast: three treatments, in place over the real library page,
// in Arabic and English. Nothing here changes the site; each option is a style injected into the
// live page for the shot only.
//   node tests/toast-previews.mjs [origin]
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'http://localhost:4410';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A rounded rectangle with soft corners, never a pill: 14px radius on a 44px-tall control.
const OPTIONS = {
  // 1. Light surface, the site's navy text, a soft shadow.
  opt1: `
    .pf-undo { inset-inline: 0; bottom: 14px; width: fit-content; max-width: calc(100% - 28px);
      margin-inline: auto; padding: 0 6px; background: #FBF9F4; border: 1px solid #E4DED2;
      border-radius: 14px; box-shadow: 0 6px 20px rgba(8, 21, 46, .14), 0 1px 2px rgba(8, 21, 46, .08);
      backdrop-filter: none; }
    .pf-undo button { background: transparent; color: #08152E; font-weight: 600; border-radius: 12px;
      min-height: 44px; padding: 0 14px; }
    .pf-undo button:hover { background: #F1ECE1; }
    .pf-undo button:focus-visible { outline: 2px solid #08152E; outline-offset: 2px; }
    .pf-wrap.has-undo { padding-bottom: 78px; }
  `,
  // 2. Navy surface, light text, a soft shadow.
  opt2: `
    .pf-undo { inset-inline: 0; bottom: 14px; width: fit-content; max-width: calc(100% - 28px);
      margin-inline: auto; padding: 0 6px; background: #08152E; border: 1px solid #16233B;
      border-radius: 14px; box-shadow: 0 8px 24px rgba(8, 21, 46, .28);
      backdrop-filter: none; }
    .pf-undo button { background: transparent; color: #F7F4EC; font-weight: 600; border-radius: 12px;
      min-height: 44px; padding: 0 14px; }
    .pf-undo button:hover { background: rgba(247, 244, 236, .10); }
    .pf-undo button:focus-visible { outline: 2px solid #C9A45B; outline-offset: 2px; }
    .pf-wrap.has-undo { padding-bottom: 78px; }
  `,
  // 3. Accent-tinted surface: the gold of the palette, dark ink, a warm shadow.
  opt3: `
    .pf-undo { inset-inline: 0; bottom: 14px; width: fit-content; max-width: calc(100% - 28px);
      margin-inline: auto; padding: 0 6px; background: #F6ECD3; border: 1px solid #E2CE9C;
      border-radius: 14px; box-shadow: 0 6px 20px rgba(122, 90, 6, .16);
      backdrop-filter: none; }
    .pf-undo button { background: transparent; color: #3B2A1F; font-weight: 600; border-radius: 12px;
      min-height: 44px; padding: 0 14px; }
    .pf-undo button:hover { background: #EFE1BF; }
    .pf-undo button:focus-visible { outline: 2px solid #8C6A52; outline-offset: 2px; }
    .pf-wrap.has-undo { padding-bottom: 78px; }
  `,
};

const setLang = async (want) => {
  const dir = await page.evaluate(() => document.documentElement.dir);
  if ((want === 'en' && dir === 'ltr') || (want === 'ar' && dir === 'rtl')) return true;
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => ['EN', 'Arabic', 'عربي', 'English'].includes((x.textContent || '').trim()) && x.getBoundingClientRect().width > 0);
    if (b) b.click();
  });
  await wait(1200);
  return (await page.evaluate(() => document.documentElement.dir)) === (want === 'en' ? 'ltr' : 'rtl');
};

// One real change, so the toast is the real thing and not a mock-up.
const raiseToast = async () => {
  for (let i = 0; i < 12; i += 1) {
    if (await page.evaluate(() => !!document.querySelector('.pf-undo'))) return true;
    const found = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /Compact view|عرض مضغوط|Detailed view|عرض مفصل/.test(x.textContent || ''));
      if (!b) return false;
      b.click();
      return true;
    });
    if (!found) { await wait(500); continue; }
    await wait(700);
    if (await page.evaluate(() => !!document.querySelector('.pf-undo'))) return true;
    await wait(400);
  }
  return page.evaluate(() => !!document.querySelector('.pf-undo'));
};

const measure = () => page.evaluate(() => {
  const t = document.querySelector('.pf-undo');
  const b = t && t.querySelector('button');
  if (!t || !b) return null;
  const r = t.getBoundingClientRect();
  const cs = getComputedStyle(t);
  // What the toast sits over, if anything: real content whose box crosses the toast's own box.
  const hits = [];
  document.querySelectorAll('main *').forEach((e) => {
    if (e.closest('.pf-undo')) return;
    const q = e.getBoundingClientRect();
    if (q.height < 18 || q.width < 18) return;
    const overlap = Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)) * Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top));
    if (overlap > 40) hits.push((e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24) + '@' + Math.round(q.top));
  });
  return {
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    radius: cs.borderRadius,
    bg: cs.backgroundColor,
    text: (b.textContent || '').trim(),
    color: getComputedStyle(b).color,
    buttonH: Math.round(b.getBoundingClientRect().height),
    over: hits.slice(0, 3),
    overCount: hits.length,
    inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
  };
});

await page.goto(ORIGIN + '/#/explore', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(1500);

for (const lang of ['ar', 'en']) {
  await setLang(lang);
  await page.evaluate(() => { location.hash = '#/explore'; });
  await wait(900);
  for (const [name, css] of Object.entries(OPTIONS)) {
    // A fresh page per option, so every preview shows the same first change: "(1)".
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
    await wait(2000);
    await page.evaluate(() => { location.hash = '#/explore'; });
    await wait(1200);
    await page.evaluate((c) => {
      document.getElementById('preview-css')?.remove();
      const s = document.createElement('style');
      s.id = 'preview-css';
      s.textContent = c;
      document.head.appendChild(s);
    }, css);
    const up = await raiseToast();
    // Judged at the end of the list, where the page reserves the toast's height: nothing under it.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await wait(600);
    const m = await measure();
    console.log(`${name.toUpperCase()}-${lang.toUpperCase()} ` + JSON.stringify({ up, ...m }));
    await page.screenshot({ path: `/downloads/toast-${name}-${lang}.png` });
  }
}

await browser.close();
