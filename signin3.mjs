import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const PW = readFileSync('/tmp/tm_pass.txt', 'utf8').trim();
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2000));
await p.evaluate(() => { const el = [...document.querySelectorAll('button')].find((e) => (e.textContent || '').trim() === 'Sign in'); if (el) el.click(); });
await new Promise((s) => setTimeout(s, 1200));
const opt = await p.$('[data-testid=opt-google-email]');
console.log('option', !!opt);
if (opt) { await opt.click(); await new Promise((s) => setTimeout(s, 1200)); }
const em = await p.$('input[type="email"]'); const pw = await p.$('input[type="password"]');
console.log('fields', !!em, !!pw);
if (em) { await em.click({ clickCount: 3 }); await em.type('eaiworldqa153816@euploading.com'); }
if (pw) { await pw.click({ clickCount: 3 }); await pw.type(PW); await pw.press('Enter'); }
await new Promise((s) => setTimeout(s, 8000));
console.log('signed-in', await p.evaluate(() => !/An account is required|لازم حساب/.test(document.body.innerText)));
console.log("FULL", (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 700));
await b.close();
