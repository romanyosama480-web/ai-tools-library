import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
const PORT = 4178;
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('nf'); }
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,200)));
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 4000));
console.log(JSON.stringify(await p.evaluate(() => ({
  text: document.body.innerText.slice(0, 400),
  inputs: [...document.querySelectorAll('input')].map(i => i.type + ':' + (i.name || i.placeholder || '')),
  buttons: [...document.querySelectorAll('button')].map(x => (x.textContent||'').trim()).filter(Boolean).slice(0, 20),
}))));
console.log('ERRORS ' + JSON.stringify(errs.slice(0,3)));
await b.close(); server.close();
