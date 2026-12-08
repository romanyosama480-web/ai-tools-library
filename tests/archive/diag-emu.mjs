import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4176;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    if (!path.startsWith(ROOT)) throw new Error('outside');
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('nf'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
p.on('console', (m) => log.push(m.type() + ': ' + m.text().slice(0, 200)));
p.on('pageerror', (e) => log.push('PAGEERROR: ' + String(e).slice(0, 200)));
p.on('requestfailed', (r) => log.push('REQFAIL: ' + r.url().slice(0, 120) + ' ' + (r.failure() || {}).errorText));
await p.goto(`http://127.0.0.1:${PORT}/#/signin`, { waitUntil: 'networkidle2', timeout: 40000 }).catch((e) => log.push('GOTO ' + e.message.slice(0, 80)));
await new Promise((r) => setTimeout(r, 12000));
const dump = await p.evaluate(() => ({
  inputs: [...document.querySelectorAll('input')].map((i) => i.type + ':' + (i.placeholder || '')),
  buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 30)),
  tabs: [...document.querySelectorAll('[role=tab]')].map((b) => (b.textContent || '').trim().slice(0, 30)),
  html: (document.querySelector('.gate') ? document.querySelector('.gate').innerHTML : '').replace(/\s+/g, ' ').slice(0, 700),
}));
console.log('DUMP', JSON.stringify(dump, null, 1));
const state = await p.evaluate(() => ({
  body: (document.body.innerText || '').slice(0, 200),
  hasEmail: Boolean(document.querySelector('input[type=email]')),
  gate: Boolean(document.querySelector('[data-testid=login-gate]')),
  boot: Boolean(document.querySelector('[data-testid=boot-screen]')),
  phase: (document.querySelector('[data-testid=boot-screen]') || {}).dataset?.phase || '',
}));
console.log('STATE', JSON.stringify(state));
console.log('LOG', JSON.stringify(log.slice(0, 14), null, 1));
await b.close(); server.close();
