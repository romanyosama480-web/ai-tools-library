// Scans every English route of a build for Arabic characters in rendered text, attributes, title, meta.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE = process.argv[2] || 'http://localhost:4173/';
const OUT = process.argv[3] || '/tmp/scan-en.json';
const AR = /[\u0600-\u06FF]/;
const routes = ['', 'search', 'explore', 'surfaces', 'companies', 'tree', 'compare', 'mine', 'models', 'guide', 'news', 'sources', 'about', 'settings', 'account', 'signin', 'library'];
const extra = JSON.parse(fs.readFileSync('/tmp/routes-extra.json', 'utf8'));
const all = [...routes.map((r) => '#/' + r), ...extra.map((r) => '#/' + r)];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('eai.lang', 'en'); } catch (e) {} });
const hits = {};
let n = 0;
for (const r of all) {
  const url = BASE + (r.startsWith('#') ? r : '');
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => undefined);
  await new Promise((x) => setTimeout(x, 350));
  const found = await page.evaluate(() => {
    const AR = /[\u0600-\u06FF]/;
    const o = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let t; while ((t = w.nextNode())) { if (AR.test(t.nodeValue)) o.push('T:' + t.nodeValue.trim().slice(0, 90)); }
    document.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (AR.test(a.value)) o.push('A:' + a.name + '=' + a.value.slice(0, 80)); });
    if (AR.test(document.title)) o.push('TITLE:' + document.title);
    return o;
  });
  n++;
  if (found.length) hits[r] = [...new Set(found)];
}
fs.writeFileSync(OUT, JSON.stringify(hits, null, 1));
console.log('routes', n, 'with-arabic', Object.keys(hits).length);
await browser.close();
