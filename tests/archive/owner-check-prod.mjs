// Independent owner-role check against production with the throwaway QA account.
// Read-only: reads the owners register (allowed for any confirmed account) and the member
// roster (must be refused for a normal user). Writes nothing.
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const PROJECT = 'eai-world-82750';
const MAILBOX = 'eaiworldqa153816@euploading.com';
const OWNER_UID = 'MrNb4451kqgK92RVoMDXhlSHFou2';
const tm = JSON.parse(readFileSync('/tmp/tm_tok.json', 'utf8')).token;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mail = async (p) => { const r = await fetch(`https://api.mail.tm${p}`, { headers: { authorization: `Bearer ${tm}` } }); return { status: r.status, body: await r.json().catch(() => null) }; };
const out = {};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await b.newPage();
await page.setViewport({ width: 1280, height: 1000 });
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
    if (msgs.length) { const one = await mail(`/messages/${msgs[0].id}`); const t = String(one.body?.text || (one.body?.html || []).join(' ')); const m = t.match(/\b(\d{6})\b/); if (m) { code = m[1]; break; } }
    await wait(2500);
  }
  if (!code) { console.log('NO_CODE'); await b.close(); process.exit(1); }
  await page.evaluate((c) => { const el = document.querySelector('input[autocomplete="one-time-code"]'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, c); el.dispatchEvent(new Event('input', { bubbles: true })); }, code);
  await page.click('[data-testid="email-form"] button[type="submit"]').catch(() => undefined);
  for (let i = 0; i < 20; i += 1) { await wait(1000); if (!(await page.$('[data-testid=login-gate]'))) break; }
  signed = !(await page.$('[data-testid=login-gate]'));
}
out.signedIn = signed;
for (let k = 0; k < 3; k++) {
  const flipped = await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (!x) return false; x.click(); return true; }).catch(() => false);
  if (!flipped) break;
  await wait(900);
  if (!(await page.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || '')))) break;
}
out.englishUi = !(await page.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || '')));
out.navText = await page.evaluate(() => (document.querySelector('nav')?.innerText || '').replace(/\s+/g, ' ').trim()).catch(() => '');
// ID token from Firebase's IndexedDB record
let idToken = '';
try {
  idToken = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = db.transaction('firebaseLocalStorage', 'readonly');
    const all = await new Promise((res, rej) => { const q = tx.objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const v = all.map((a) => a && a.value).find((v) => v && v.stsTokenManager && v.stsTokenManager.accessToken);
    return v ? v.stsTokenManager.accessToken : '';
  });
} catch (e) { out.tokenError = String(e).slice(0, 90); }
out.token = Boolean(idToken);
const H = { authorization: `Bearer ${idToken}` };
const F = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
if (idToken) {
  const own = await fetch(`${F}/meta/owners`, { headers: H });
  const ownBody = await own.json().catch(() => null);
  out.ownersRead = { status: own.status, owners: ownBody?.fields?.owners?.arrayValue?.values?.map((v) => v.stringValue) || null };
  out.ownerUidMatches = (out.ownersRead.owners || []).includes(OWNER_UID);
  out.qaInOwners = (out.ownersRead.owners || []).some((u) => u !== OWNER_UID);
  const roster = await fetch(`${F}/members?pageSize=5`, { headers: H });
  out.rosterRead = { status: roster.status };
  const ownMember = await fetch(`${F}/members/${OWNER_UID}`, { headers: H });
  out.ownerMemberRead = { status: ownMember.status };
  const myUid = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('eai.session.v1') || '{}')?.uid || ''; } catch { return ''; } });
  out.qaUid = myUid;
  if (myUid) { const mine = await fetch(`${F}/members/${myUid}`, { headers: H }); const mb = await mine.json().catch(() => null); out.qaMember = { status: mine.status, role: mb?.fields?.role?.stringValue || null, email: mb?.fields?.email?.stringValue || null }; }
}
// UI checks: account page and admin page for a normal user
await page.evaluate(() => { location.hash = '#/account'; });
await wait(1400);
out.accountText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 900));
await page.screenshot({ path: '/downloads/owner-check-account.png' }).catch(() => undefined);
await page.evaluate(() => { location.hash = '#/admin'; });
await wait(1400);
out.adminText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700));
await page.screenshot({ path: '/downloads/owner-check-admin.png' }).catch(() => undefined);
console.log(JSON.stringify(out, null, 1));
await b.close();
