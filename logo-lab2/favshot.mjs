import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const svg = fs.readFileSync('/downloads/p-favicon.svg', 'utf8');
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff;font:13px -apple-system,Segoe UI,sans-serif;color:#6b6b64;padding:18px;display:flex;gap:26px;align-items:flex-end}
.w{display:flex;flex-direction:column;align-items:center;gap:6px}</style>
${[64,32,16].map(s=>`<div class="w">${svg.replace('<svg', `<svg width="${s}" height="${s}"`)}<span>${s} px</span></div>`).join('')}`;
fs.writeFileSync('/tmp/favshot.html', html);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 260, height: 130, deviceScaleFactor: 3 });
await p.goto('file:///tmp/favshot.html', { waitUntil: 'networkidle0' });
await p.screenshot({ path: '/downloads/p-favicon-sizes.png' });
console.log('ok');
await b.close();
