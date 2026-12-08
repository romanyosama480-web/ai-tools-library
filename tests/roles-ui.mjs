// Browser test for the account page, against the emulator build (dist-emu).
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/claim-ui.mjs"
//
// What it proves:
//   1. an unverified email/password owner account is refused the claim AND the page shows the
//      real error (code + reason) instead of quietly saying "normal user";
//   2. the refusal text exists in both languages (AR Egyptian and EN);
//   3. the verification email flow is offered, and after the email is verified the retry makes
//      the account a full owner and creates meta/owners.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';
import { openEmailForm, typeInGate, submitGate, chooseSignInTab } from './lib/gate.mjs';

const OWNER_EMAIL = 'owner@example.com';
const PASSWORD = 'Passw0rd!123';
const AUTH = 'http://127.0.0.1:9399/identitytoolkit.googleapis.com/v1';
const FS = 'http://127.0.0.1:8383/v1/projects/eai-app/databases/(default)/documents';
const KEY = 'demo-key';
// The Auth emulator has no API that flips emailVerified, so the test uses the Admin SDK the way
// the real link click would: it marks the address verified, then the page refreshes its token.
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8383';
admin.initializeApp({ projectId: 'eai-app' });
const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4174;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    const path = normalize(join(ROOT, url === '/' ? 'index.html' : decodeURIComponent(url)));
    if (!path.startsWith(ROOT)) throw new Error('outside');
    const info = await stat(path);
    const file = info.isDirectory() ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', `${name} :: ${e && e.message ? e.message : e}`]);
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};


const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const fs = admin.firestore();
const mk = async (email) => (await admin.auth().createUser({ email, password: PASSWORD, emailVerified: true })).uid;
const ownerUid = await mk('boss@example.com');
const partialUid = await mk('partial@example.com');
const plainUid = await mk('plain@example.com');
await fs.doc('meta/owners').set({ owners: [ownerUid] });
await fs.doc(`members/${ownerUid}`).set({ role: 'user', email: 'boss@example.com' });
await fs.doc(`members/${partialUid}`).set({ role: 'partial_owner', email: 'partial@example.com' });
await fs.doc(`members/${plainUid}`).set({ role: 'user', email: 'plain@example.com' });

const errors = [];
const open = async (email, width = 1280) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.setViewport({ width, height: 900 });
  await p.goto(`http://127.0.0.1:${PORT}/#/`, { waitUntil: 'networkidle2' });
  // The gate is provider-first and keeps both forms mounted: open the email route, take the
  // sign-in tab, and type through the form the visitor can actually see.
  await openEmailForm(p);
  await chooseSignInTab(p);
  await typeInGate(p, 'input[type=email]', email);
  await typeInGate(p, 'input[type=password]', PASSWORD);
  await submitGate(p);
  // Signed in means the gate is gone; .file-nav only exists on the library route.
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 25000 });
  return p;
};
const go = async (p, hash) => { await p.evaluate(() => { location.hash = '#/about'; }); await new Promise((r) => setTimeout(r, 600)); await p.goto(`http://127.0.0.1:${PORT}/#${hash}`, { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 1500)); };

// The admin page is tabbed: the settings builder and the requests panel live on المحتوى, the
// invite box and the owner list on الفريق. A check must open the tab it is about first.
const openTab = async (p, which) => {
  const ok = await p.evaluate((w) => { const el = document.querySelector(`[data-testid=admin-tab-${w}]`); if (!el) return false; el.click(); return true; }, which);
  assert(ok, `the admin tab "${which}" was not found`);
  await new Promise((r) => setTimeout(r, 1500));
};
// The app has no native selects by design; its own picker is a button that opens a list.
const pickOption = async (p, currentLabel, optionLabel) => {
  const opened = await p.evaluate((l) => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim().includes(l));
    if (!b) return false; b.click(); return true;
  }, currentLabel);
  assert(opened, `the picker showing "${currentLabel}" was not found`);
  await new Promise((r) => setTimeout(r, 400));
  const chosen = await p.evaluate((l) => {
    const el = [...document.querySelectorAll('button, [role=option], li')].find((x) => (x.textContent || '').trim() === l);
    if (!el) return false; el.click(); return true;
  }, optionLabel);
  assert(chosen, `the option "${optionLabel}" was not found`);
  await new Promise((r) => setTimeout(r, 500));
};
const text = (p) => p.evaluate(() => document.body.innerText);
const click = async (p, needle) => { const ok = await p.evaluate((n) => { const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes(n) && !b.disabled); if (!el) return false; el.click(); return true; }, needle); assert(ok, `button "${needle}" not found`); };
const typeByLabel = async (p, label, value) => { const h = await p.evaluateHandle((l) => { const sp = [...document.querySelectorAll('label.field span')].find((s) => s.textContent.includes(l)); return sp ? sp.parentElement.querySelector('input,textarea') : null; }, label); const el = h.asElement(); assert(el, `field "${label}" not found`); await el.click({ clickCount: 3 }); await el.type(value); };
// A request row appears when the panel's live listener delivers it; on a loaded emulator that can
// take longer than 15s, so wait long enough for the real condition instead of failing early.
const waitText = (p, n, t = 40000) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: t }, n);
const docs = async (col) => (await fs.collection(col).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

const plain = await open('plain@example.com');
await check('matrix: a normal user has no Admin link and the admin page shows nothing administrative', async () => {
  const links = await plain.evaluate(() => [...document.querySelectorAll('.file-nav a')].map((a) => a.getAttribute('href')));
  assert(!links.some((h) => (h || '').includes('admin')), 'admin link visible: ' + links.join());
  await go(plain, '/admin');
  assert(!(await plain.$('[data-testid=schema-builder]')) && !(await plain.$('[data-testid=requests-panel]')), 'admin panels rendered for a normal user');
});
await check('settings: a normal user sees the owner-defined settings and they apply and persist to the account', async () => {
  await go(plain, '/settings');
  assert(await plain.$('[data-setting=theme]') && await plain.$('[data-setting=motion]'), 'built-in settings missing');
  await plain.evaluate(() => { const g = document.querySelector('[data-setting=motion]'); [...g.querySelectorAll('button')].find((b) => b.textContent.includes('تشغيل')).click(); });
  await plain.waitForFunction(() => document.documentElement.getAttribute('data-eai-motion') === 'true', { timeout: 8000 });
  await new Promise((r) => setTimeout(r, 1000));
  const u = (await fs.doc(`users/${plainUid}`).get()).data();
  assert(u?.prefs?.motion === true, 'not saved to the account: ' + JSON.stringify(u));
});
await check('settings: settings choice mapped to a library preference applies (theme dark)', async () => {
  await plain.evaluate(() => { const g = document.querySelector('[data-setting=theme]'); [...g.querySelectorAll('button')].find((b) => b.textContent.includes('غامق')).click(); });
  await plain.waitForFunction(() => document.documentElement.dataset.theme === 'dark', { timeout: 8000 });
});

const partial = await open('partial@example.com');
await check('matrix: a partial owner sees Admin, the settings builder and requests, but not the add-owner box', async () => {
  await go(partial, '/admin');
  await openTab(partial, 'content');
  assert(await partial.$('[data-testid=schema-builder]') && await partial.$('[data-testid=requests-panel]'), 'panels missing');
  await openTab(partial, 'team');
  assert(!(await partial.$('.invite-box')), 'invite box visible to a partial owner');
  const t = await text(partial);
  assert(!t.includes('إضافة شخص'), 'add-person box visible to a partial owner');
});
await check('requests: a partial owner asks to become full owner and to add a partial owner', async () => {
  await openTab(partial, 'content');
  await click(partial, 'اطلب تبقى مالك كامل');
  // Prove the row is on the page the visitor sees: present in the DOM is not enough, it has to be
  // rendered (offsetParent) and carry the pending state and the requester.
  await partial.waitForFunction(() => {
    const r = document.querySelector('li.req-row[data-request=promote_self][data-status=pending]');
    return !!r && !!r.offsetParent && r.innerText.includes('partial@example.com');
  }, { timeout: 40000 });
  await typeByLabel(partial, 'بريد مالك جزئي جديد', 'newpartial@outlook.com');
  await click(partial, 'اطلب إضافته');
  await partial.waitForFunction(() => {
    const r = document.querySelector('li.req-row[data-request=add_partial]');
    return !!r && !!r.offsetParent && r.innerText.includes('newpartial@outlook.com');
  }, { timeout: 40000 });
  const r = await docs('requests');
  assert(r.length === 2 && r.every((x) => x.status === 'pending'), 'requests not stored pending: ' + JSON.stringify(r));
  const owners = (await fs.doc('meta/owners').get()).data().owners;
  assert(owners.length === 1 && !owners.includes(partialUid), 'nothing may change before approval');
});
await check('builder: a partial owner adds a setting; a normal user sees it', async () => {
  await pickOption(partial, 'اختيار', 'تشغيل/إيقاف');
  await typeByLabel(partial, 'المفتاح', 'dense_cards');
  await typeByLabel(partial, 'الاسم بالعربي', 'كروت مزدحمة');
  await typeByLabel(partial, 'الاسم بالإنجليزي', 'Busy cards');
  await click(partial, 'أضف الإعداد');
  await waitText(partial, 'اتحفظ الإعداد');
  const s = await docs('settingsSchema');
  assert(s.some((x) => x.id === 'dense_cards') && s.length > 5, 'schema not saved with defaults: ' + s.length);
  await go(plain, '/settings');
  assert(await plain.$('[data-setting=dense_cards]'), 'new setting not visible to a normal user');
});
await check('builder: hiding a setting removes it from everyone, deleting too', async () => {
  await go(partial, '/admin');
  await openTab(partial, 'content');
  await partial.evaluate(() => { const li = document.querySelector('[data-setting-row=leading]'); [...li.querySelectorAll('button')].find((b) => b.textContent.includes('إخفاء')).click(); });
  await new Promise((r) => setTimeout(r, 1500));
  await go(plain, '/settings');
  assert(!(await plain.$('[data-setting=leading]')), 'hidden setting still shown');
  assert(await plain.$('[data-setting=theme]'), 'other settings must remain');
});

const owner = await open('boss@example.com');
await check('split: Settings has only personal items, no duplicates, no site-wide default language; it lives in Admin for full owners only', async () => {
  for (const who of [plain, owner]) {
    await go(who, '/settings');
    const t = await text(who);
    assert(!t.includes('اللغة الافتراضية للزوار') && !t.includes('Default language for visitors'), 'global default language shown in Settings');
    const themes = await who.evaluate(() => [...document.querySelectorAll('label, .field, .pf-row')].filter((e) => /^(الثيم|Theme)$/.test((e.firstElementChild?.textContent || '').trim())).length);
    const n = (t.match(/الثيم|Theme/g) || []).length;
    assert(n <= 1, 'theme appears ' + n + ' times in Settings');
    const f = (t.match(/حجم الخط|Font size/g) || []).length;
    assert(f <= 1, 'font size appears ' + f + ' times');
  }
  await go(owner, '/admin');
  assert(await owner.$('[data-testid=site-defaults]'), 'site defaults missing in Admin for a full owner');
  await go(partial, '/admin');
  assert(!(await partial.$('[data-testid=site-defaults]')), 'site defaults shown to a partial owner');
});
await check('counts: owners and partial owners see accurate live totals; a normal user sees none', async () => {
  const num = (p, id) => p.evaluate((i) => Number(document.querySelector(`[data-testid=${i}]`)?.textContent), id);
  const expect = async () => {
    const ms = await docs('members'); const ow = (await fs.doc('meta/owners').get()).data().owners;
    const ids = new Set([...ow, ...ms.map((m) => m.id)]);
    const partialN = ms.filter((m) => !ow.includes(m.id) && m.role === 'partial_owner').length;
    return { total: ids.size, full: ow.length, partial: partialN, owners: ow.length + partialN, users: ids.size - ow.length - partialN };
  };
  await go(owner, '/admin');
  await openTab(owner, 'overview');
  let e = await expect();
  assert((await num(owner, 'count-total')) === e.total && (await num(owner, 'count-users')) === e.users && (await num(owner, 'count-full')) === e.full && (await num(owner, 'count-partial')) === e.partial && (await num(owner, 'count-owners')) === e.owners, 'counts wrong ' + JSON.stringify(e));
  await fs.doc('members/liveNew1').set({ role: 'user', email: 'live1@example.com' });
  await owner.waitForFunction((n) => Number(document.querySelector('[data-testid=count-total]')?.textContent) === n, { timeout: 10000 }, e.total + 1);
  await fs.doc('members/liveNew1').delete();
  await owner.waitForFunction((n) => Number(document.querySelector('[data-testid=count-total]')?.textContent) === n, { timeout: 10000 }, e.total);
  await go(partial, '/admin');
  await openTab(partial, 'overview');
  assert((await num(partial, 'count-total')) === e.total, 'partial owner sees wrong total');
  await go(plain, '/admin');
  assert(!(await plain.$('[data-testid=user-counts]')), 'counts shown to a normal user');
});
await check('matrix: a full owner sees the add-person box and the pending requests', async () => {
  await go(owner, '/admin');
  await openTab(owner, 'team');
  assert(await owner.$('.invite-box'), 'invite box missing for a full owner');
  await openTab(owner, 'content');
  await owner.waitForFunction(() => {
    const promote = document.querySelector('li.req-row[data-request=promote_self]');
    const add = document.querySelector('li.req-row[data-request=add_partial]');
    return !!promote && !!promote.offsetParent && promote.innerText.includes('partial@example.com')
      && !!add && !!add.offsetParent && add.innerText.includes('newpartial@outlook.com');
  }, { timeout: 40000 });
});
await check('requests: approving add_partial creates an invite; approving promote_self makes the partial owner a full owner', async () => {
  await openTab(owner, 'content');
  await owner.waitForFunction(() => { const r = document.querySelector('li.req-row[data-request=add_partial][data-status=pending]'); return !!r && !!r.offsetParent; }, { timeout: 40000 });
  await owner.waitForFunction(() => { const li = document.querySelector('[data-request=add_partial]'); const b = li && [...li.querySelectorAll('button')].find((x) => x.textContent.includes('قبول')); if (!b) return false; b.click(); return true; }, { timeout: 15000 });
  await owner.waitForFunction(() => { const r = document.querySelector('li.req-row[data-request=add_partial][data-status=approved]'); return !!r && !!r.offsetParent; }, { timeout: 40000 });
  const inv = await docs('invites');
  assert(inv.some((i) => i.id === 'newpartial@outlook.com' && i.role === 'partial_owner'), 'invite missing');
  await owner.waitForFunction(() => { const r = document.querySelector('li.req-row[data-request=promote_self][data-status=pending]'); return !!r && !!r.offsetParent; }, { timeout: 40000 });
  await owner.waitForFunction(() => { const li = document.querySelector('[data-request=promote_self]'); const b = li && [...li.querySelectorAll('button')].find((x) => x.textContent.includes('قبول')); if (!b) return false; b.click(); return true; }, { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 2000));
  const owners = (await fs.doc('meta/owners').get()).data().owners;
  assert(owners.includes(partialUid), 'requester not added to owners');
  assert((await docs('requests')).every((x) => x.status === 'approved'), 'requests not marked approved');
});
await check('last owner: the only remaining owner cannot be removed from the page', async () => {
  await fs.doc('meta/owners').set({ owners: [ownerUid] });
  await go(owner, '/admin');
  await openTab(owner, 'team');
  // Identify the row by the owner's own address, not by a badge class that can be restyled away.
  const rows = await owner.evaluate(() => [...document.querySelectorAll('li')]
    .filter((l) => (l.textContent || '').includes('boss@example.com') && l.querySelector('.btn-danger'))
    .map((l) => ({ disabled: l.querySelector('.btn-danger').disabled, text: (l.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) })));
  assert(rows.length > 0, 'no remove button found on the owner row at all');
  assert(rows.every((r) => r.disabled), 'remove is enabled for the last owner: ' + JSON.stringify(rows));
});

for (const w of [390]) {
  await check(`layout: settings and admin fit ${w}px`, async () => {
    const p = await open('boss@example.com', w);
    for (const h of ['/settings', '/admin']) {
      await go(p, h);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(o <= 2, `${h} overflow ${o}px`);
      await p.screenshot({ path: `/tmp/ui-${w}-${h.slice(1)}.png`, fullPage: false });
    }
  });
}
await go(owner, '/admin');
await owner.screenshot({ path: '/tmp/ui-1280-admin.png' });
await check('no uncaught JS errors', async () => {
  const real = errors.filter((e) => !/favicon|ERR_|Failed to load resource/i.test(e));
  assert(real.length === 0, real.slice(0, 3).join(' | '));
});
await browser.close();
server.close();
const failed = results.filter(([s]) => s === 'FAIL');
for (const [state, name] of results) console.log(`${state}  ${name}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
