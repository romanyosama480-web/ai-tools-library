// What the six type roles measure today, so a new control can default to exactly this.
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4181;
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
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
const B = `http://127.0.0.1:${PORT}/`;

const probe = async (where, sels) => {
  await page.goto(B + where, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2500));
  const out = await page.evaluate((list) => list.map((s) => {
    const el = document.querySelector(s);
    if (!el) return [s, 'absent'];
    const cs = getComputedStyle(el);
    return [s, cs.fontSize, cs.fontWeight, cs.letterSpacing];
  }), sels);
  console.log(where + ' ' + JSON.stringify(out));
};

await probe('#/', ['body', 'main h1', 'main p', '.lib-meta', '.pf-tag', '.badge']);
await probe('#/explore', ['body', 'main h1', 'main p', '.lib-meta', '.pf-tag', '.pf-bb', '.badge', '.hint']);
await probe('#/signin', ['body', 'main h1', '.field > span', '.af > span', '.btn', '.badge']);
await browser.close();
server.close();
