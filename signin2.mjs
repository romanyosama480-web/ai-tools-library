import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const PW = readFileSync('/tmp/tm_pass.txt', 'utf8').trim();
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2500));
await p.evaluate(() => { const el = [...document.querySelectorAll('button')].find((e) => /eaiworldqa/i.test(e.textContent || '')); if (el) el.click(); });
await new Promise((s) => setTimeout(s, 2000));
let pw = await p.$('input[type="password"]');
if (pw) { await pw.type(PW); await p.evaluate(() => { const s = [...document.querySelectorAll('button')].find((e) => /^(Sign in|دخول|تسجيل الدخول)$/.test((e.textContent || '').trim())); if (s) s.click(); }); }
await new Promise((s) => setTimeout(s, 7000));
console.log('signed-in', await p.evaluate(() => !/An account is required|لازم حساب/.test(document.body.innerText)));
console.log('head', (await p.evaluate(() => document.body.innerText)).slice(0, 120).replace(/\n+/g, ' | '));
await b.close();
