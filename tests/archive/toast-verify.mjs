// Clean-session check of the Undo toast: load, do nothing, wait, then move between pages.
import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
const toast = () => p.evaluate(() => { const e = document.querySelector('.pf-undo'); return e ? (e.textContent || '').trim().slice(0, 30) : null; });
const log = [];
const stamp = async (label) => log.push({ at: label, toast: await toast() });

await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2000);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
// fresh load, then hands off the keyboard and mouse
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(600);
await stamp('fresh load +0.6s');
await wait(2400); await stamp('fresh load +3s');
await wait(4000); await stamp('fresh load +7s');
await wait(3000); await stamp('fresh load +10s');
// move to two other pages, still without touching anything that changes state
await p.evaluate(() => { location.hash = '#/explore'; }); await wait(1200); await stamp('after moving to explore');
await p.evaluate(() => { location.hash = '#/t/1'; }); await wait(1200); await stamp('after moving to a tool page');
await p.evaluate(() => { location.hash = '#/mine'; }); await wait(1200); await stamp('after moving to my list');
await p.evaluate(() => { location.hash = '#/'; }); await wait(1200); await stamp('back home');
// screenshots: no toast, English
const shot = async (n) => p.screenshot({ path: `/downloads/toast-clean-${n}.png` }).catch(() => undefined);
await shot('en-home');
await p.evaluate(() => { location.hash = '#/t/1'; }); await wait(1100); await stamp('tool page for shot'); await shot('en-tool');
// a language switch is not a change any more: it must not show the toast (see tests/undo-lang.mjs)
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي', 'English'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(400); await stamp('after a language switch, which is not a change +0.4s');
await wait(2600); await stamp('+3s after change');
await wait(4000); await stamp('+7s after change');
await p.evaluate(() => { location.hash = '#/'; }); await wait(1200); await stamp('arabic home after change cleared');
await shot('ar-home');
// back to English, wait for the toast to clear, then my list
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي', 'English'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(7200);
await p.evaluate(() => { location.hash = '#/mine'; }); await wait(1200); await stamp('my list for shot'); await shot('en-mine');
console.log(JSON.stringify(log, null, 1));
await b.close();
