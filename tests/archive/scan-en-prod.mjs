// Live English-only proof against production. Signs in as the throwaway QA account (code door,
// QA mailbox), sets the UI to English, then scans routes and interactive states for Arabic.
//   node tests/scan-en-prod.mjs routes|click /tmp/out.json [/downloads/shots-prefix]
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const MODE = process.argv[2] || 'routes';
const OUT = process.argv[3] || '/tmp/prod-scan.json';
const SHOTS = process.argv[4] || '';
const MAILBOX = 'eaiworldqa153816@euploading.com';
const tm = JSON.parse(readFileSync('/tmp/tm_tok.json', 'utf8')).token;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mail = async (path) => {
  const r = await fetch(`https://api.mail.tm${path}`, { headers: { authorization: `Bearer ${tm}` } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('eai.lang', 'en'); } catch (e) {} });
const body = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await wait(2500);
let signed = !(await page.$('[data-testid=login-gate]'));
if (!signed) {
  await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await wait(2500);
  await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
  await wait(500);
  await page.evaluate((m) => { const el = document.querySelector('input[type="email"]'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, m); el.dispatchEvent(new Event('input', { bubbles: true })); }, MAILBOX);
  await page.click('[data-testid="code-instead"]').catch(() => undefined);
  await wait(600);
  const since = Date.now();
  await page.click('[data-testid="email-form"] button[type="submit"]').catch(() => undefined);
  await wait(3500);
  let code = '';
  for (let i = 0; i < 16; i += 1) {
    const list = await mail('/messages');
    const msgs = (list.body?.['hydra:member'] || []).filter((m) => new Date(m.createdAt).getTime() >= since - 180000);
    if (msgs.length) {
      const one = await mail(`/messages/${msgs[0].id}`);
      const t = String(one.body?.text || (one.body?.html || []).join(' '));
      const m = t.match(/\b(\d{6})\b/);
      if (m) { code = m[1]; break; }
    }
    await wait(2500);
  }
  if (!code) { console.log('NO_CODE'); await browser.close(); process.exit(1); }
  await page.evaluate((c) => { const el = document.querySelector('input[autocomplete="one-time-code"]'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, c); el.dispatchEvent(new Event('input', { bubbles: true })); }, code);
  await page.click('[data-testid="email-form"] button[type="submit"]').catch(() => undefined);
  for (let i = 0; i < 20; i += 1) { await wait(1000); if (!(await page.$('[data-testid=login-gate]'))) break; }
  signed = !(await page.$('[data-testid=login-gate]'));
}
console.log('signed_in', signed);
// Switch the UI to English the way a visitor does: the language button in the top bar.
for (let k = 0; k < 3; k++) {
  const flipped = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => ['EN', 'Arabic', 'عربي'].includes((x.textContent || '').trim())); if (!b) return false; b.click(); return true; }).catch(() => false);
  if (!flipped) break;
  await wait(1000);
  const stillAr = await page.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || '')).catch(() => true);
  if (!stillAr) break;
}
console.log('english_ui', !(await page.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''))));
const hits = {};
const scanNow = async (label) => {
  let found = [];
  try {
    found = await page.evaluate(() => {
      const AR = /[\u0600-\u06FF]/;
      const o = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let t; while ((t = w.nextNode())) { if (AR.test(t.nodeValue)) o.push('T:' + t.nodeValue.trim().slice(0, 100)); }
      document.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (AR.test(a.value)) o.push('A:' + e.tagName + '.' + a.name + '=' + a.value.slice(0, 90)); });
      if (AR.test(document.title)) o.push('TITLE:' + document.title);
      return o;
    });
  } catch { return; }
  if (found.length) hits[label] = [...new Set(found)];
};
const go = async (h) => { try { await page.evaluate((x) => { location.hash = '#/' + x; }, h); } catch { return; } await wait(260); };
const routes = ['', 'search', 'explore', 'surfaces', 'companies', 'tree', 'compare', 'mine', 'models', 'guide', 'news', 'sources', 'about', 'settings', 'account', 'library'];
const extra = JSON.parse(readFileSync('/tmp/routes-extra.json', 'utf8'));
const cats = JSON.parse(readFileSync('/tmp/routes-cats.json', 'utf8'));
let n = 0;
if (MODE === 'routes') {
  for (const r of [...routes, ...extra, ...cats]) {
    await go(r);
    await scanNow(r || 'home');
    if (SHOTS && ['', 'explore', 't/1', 'models', 'c/assistants', 'settings', 'search', 'surfaces', 'guide', 'about', 'companies'].includes(r)) await page.screenshot({ path: `${SHOTS}-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
    n++;
  }
} else {
  for (const r of ['', 'explore', 't/35', 'models', 'surfaces', 'settings', 'guide', 'mine', 'companies']) {
    await go(r);
    const nb = await page.evaluate(() => document.querySelectorAll('button').length).catch(() => 0);
    for (let i = 0; i < Math.min(nb, 30); i++) {
      const txt = await page.evaluate((i) => { const b = document.querySelectorAll('button')[i]; return b ? (b.textContent || '') : ''; }, i).catch(() => '');
      if (/delete|remove|reset|clear|sign out|حذف|مسح|تصفير|خروج/i.test(txt) || /^(Arabic|EN|عربي)$/.test(txt.trim())) continue;
      await page.evaluate((i) => document.querySelectorAll('button')[i]?.click(), i).catch(() => undefined);
      await wait(120);
      await scanNow(`click:${r || 'home'}:b${i}:${txt.trim().slice(0, 24)}`);
      n++;
      await go(r);
    }
    for (const q of ['zzzzqq', 'code']) {
      await page.evaluate((v) => { const i = document.querySelector('input[type=search]'); if (!i) return; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, q).catch(() => undefined);
      await wait(260);
      await scanNow(`state:${r || 'home'}:q=${q}`);
      n++;
    }
  }
}
console.log('mode', MODE, 'scanned', n, 'with-arabic', Object.keys(hits).length);
const fs = await import('node:fs');
fs.writeFileSync(OUT, JSON.stringify(hits, null, 1));
await browser.close();
