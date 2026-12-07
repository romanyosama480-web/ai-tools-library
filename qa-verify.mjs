import puppeteer from 'puppeteer-core';
const log = (...a) => console.log(...a);
const address = 'eaiqa1234@euploading.com';
const tok = await (await fetch('https://api.mail.tm/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, password: 'Abcdefgh12345' }) })).json();
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa3', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 2500));
let link = '';
for (let i = 0; i < 6 && !link; i++) {
  const list = await (await fetch('https://api.mail.tm/messages', { headers: { authorization: 'Bearer ' + tok.token } })).json();
  for (const m of list['hydra:member'] || []) {
    const full = await (await fetch('https://api.mail.tm/messages/' + m.id, { headers: { authorization: 'Bearer ' + tok.token } })).json();
    const body = (full.text || '') + ' ' + (full.html || []).join(' ');
    const l = (body.match(/https?:\/\/[^\s"'<>)]+/g) || []).find((u) => /firebaseapp|verify|confirm/i.test(u));
    if (l) { link = l.replace(/&amp;/g, '&'); log('mail', full.subject); break; }
  }
  if (!link) await new Promise((s) => setTimeout(s, 4000));
}
log('link', link ? 'found' : 'missing');
if (link) {
  const v = await b.newPage();
  await v.goto(link, { waitUntil: 'networkidle2', timeout: 40000 });
  await new Promise((s) => setTimeout(s, 3000));
  log('verify-page', (await v.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 140));
  await v.close();
}
await p.bringToFront();
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 2500));
await p.evaluate(() => { const el = [...document.querySelectorAll('button,a')].find((e) => /أكدت البريد|حدّث الحالة|refresh/i.test((e.textContent || ''))); if (el) el.click(); });
await new Promise((s) => setTimeout(s, 7000));
log('body', (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 260));
await b.close();
