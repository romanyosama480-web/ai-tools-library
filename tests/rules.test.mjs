// Rules suite for the EAI World role model, run against the Firebase Emulator Suite.
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/rules.test.mjs"
//
// The case that matters most after 2026-12-04: an email/password account whose email is NOT
// verified must not be able to create the owners register, even when it is the owner address.
// Every check starts from an empty database, so a check never passes because of what an
// earlier check left behind.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

const OWNER_EMAIL = 'owner@example.com';
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const env = await initializeTestEnvironment({
  projectId: 'eai-app',
  firestore: { rules, host: '127.0.0.1', port: 8383 },
});

const results = [];
const check = async (name, fn) => {
  try {
    await reset();
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', `${name} :: ${e && e.message ? e.message : e}`]);
  }
};

const reset = () =>
  env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await deleteDoc(doc(d, 'meta/owners')).catch(() => undefined);
    await deleteDoc(doc(d, 'meta/settings')).catch(() => undefined);
    for (const uid of ['ownerUid', 'strangerUid', 'userUid', 'plainUid', 'partialUid', 'otherUid', 'friendUid']) {
      await deleteDoc(doc(d, 'members', uid)).catch(() => undefined);
    }
  });

const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));

const db = (uid, token) => env.authenticatedContext(uid, token).firestore();
const ownerUnverified = () => db('ownerUid', { email: OWNER_EMAIL, email_verified: false });
const ownerVerified = () => db('ownerUid', { email: OWNER_EMAIL, email_verified: true });
const stranger = () => db('strangerUid', { email: 'someone@example.com', email_verified: true });
const plainUser = () => db('plainUid', { email: 'user@example.com', email_verified: true });
const partialUser = () => db('partialUid', { email: 'partial@example.com', email_verified: true });
const anon = () => env.unauthenticatedContext().firestore();

// ---------------------------------------------------------------------------
// 1. the owner claim (meta/owners)
// ---------------------------------------------------------------------------
await check("claim: an unverified owner email is REFUSED (today's bug, must stay refused)", () =>
  assertFails(setDoc(doc(ownerUnverified(), 'meta/owners'), { owners: ['ownerUid'] })),
);

await check('claim: a verified owner email can create the register with its own uid', () =>
  assertSucceeds(setDoc(doc(ownerVerified(), 'meta/owners'), { owners: ['ownerUid'] })),
);

await check("claim: a verified owner email cannot register somebody else's uid", () =>
  assertFails(setDoc(doc(ownerVerified(), 'meta/owners'), { owners: ['otherUid'] })),
);

await check('claim: a verified but different address is refused', () =>
  assertFails(setDoc(doc(stranger(), 'meta/owners'), { owners: ['strangerUid'] })),
);

await check('claim: the register must hold exactly one uid when it is created', () =>
  assertFails(setDoc(doc(ownerVerified(), 'meta/owners'), { owners: ['ownerUid', 'otherUid'] })),
);

await check('claim: signed-out cannot read the register', () => assertFails(getDoc(doc(anon(), 'meta/owners'))));

await check('claim: the register can never be emptied (last full owner is protected)', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertFails(updateDoc(doc(ownerVerified(), 'meta/owners'), { owners: [] }));
});

await check('claim: the register document cannot be deleted', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertFails(deleteDoc(doc(ownerVerified(), 'meta/owners')));
});

await check('claim: a full owner can add another full owner', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertSucceeds(updateDoc(doc(ownerVerified(), 'meta/owners'), { owners: ['ownerUid', 'friendUid'] }));
});

await check('claim: a normal user cannot touch the register', async () => {
  await seed(async (d) => {
    await setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] });
    await setDoc(doc(d, 'members', 'plainUid'), { role: 'user', email: 'user@example.com' });
  });
  await assertFails(updateDoc(doc(plainUser(), 'meta/owners'), { owners: ['plainUid'] }));
});

// ---------------------------------------------------------------------------
// 2. member roles
// ---------------------------------------------------------------------------
await check('members: a person creates their own record as a normal user', () =>
  assertSucceeds(setDoc(doc(plainUser(), 'members/plainUid'), { role: 'user', email: 'user@example.com' })),
);

await check('members: a person cannot create their record as a partial owner', () =>
  assertFails(setDoc(doc(stranger(), 'members/strangerUid'), { role: 'partial_owner', email: 'someone@example.com' })),
);

await check('members: a person cannot create a record for another uid', () =>
  assertFails(setDoc(doc(stranger(), 'members/otherUid'), { role: 'user', email: 'someone@example.com' })),
);

await check('members: a full owner can promote somebody to partial owner', async () => {
  await seed(async (d) => {
    await setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] });
    await setDoc(doc(d, 'members', 'plainUid'), { role: 'user', email: 'user@example.com' });
  });
  await assertSucceeds(updateDoc(doc(ownerVerified(), 'members/plainUid'), { role: 'partial_owner' }));
});

await check('members: a normal user cannot promote themselves', async () => {
  await seed(async (d) => {
    await setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] });
    await setDoc(doc(d, 'members', 'plainUid'), { role: 'user', email: 'user@example.com' });
  });
  await assertFails(updateDoc(doc(plainUser(), 'members/plainUid'), { role: 'partial_owner' }));
});

// ---------------------------------------------------------------------------
// 3. library data and settings
// ---------------------------------------------------------------------------
await check('tools: anyone can read the library', () => assertSucceeds(getDoc(doc(anon(), 'tools/1'))));

await check('tools: a normal user cannot write the library', () =>
  assertFails(setDoc(doc(plainUser(), 'tools/1'), { n: 'x' })),
);

await check('tools: a partial owner can write the library', async () => {
  await seed((d) => setDoc(doc(d, 'members', 'partialUid'), { role: 'partial_owner', email: 'partial@example.com' }));
  await assertSucceeds(setDoc(doc(partialUser(), 'tools/1'), { n: 'x' }));
});

await check('tools: a full owner can write the library', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertSucceeds(setDoc(doc(ownerVerified(), 'tools/2'), { n: 'y' }));
});

await check('settings: the visitor default language is public', () =>
  assertSucceeds(getDoc(doc(anon(), 'meta/settings'))),
);

await check('settings: a normal user cannot change the default language', () =>
  assertFails(setDoc(doc(plainUser(), 'meta/settings'), { defaultLang: 'en' })),
);

await check('settings: a full owner can change the default language', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertSucceeds(setDoc(doc(ownerVerified(), 'meta/settings'), { defaultLang: 'en' }));
});

await check('prefs: a person reads and writes their own preferences', async () => {
  await assertSucceeds(setDoc(doc(plainUser(), 'users/plainUid'), { lang: 'en' }));
  await assertSucceeds(getDoc(doc(plainUser(), 'users/plainUid')));
});

await check("prefs: a person cannot read somebody else's preferences", () =>
  assertFails(getDoc(doc(plainUser(), 'users/otherUid'))),
);

await env.cleanup();

const failed = results.filter(([s]) => s === 'FAIL');
for (const [state, name] of results) console.log(`${state}  ${name}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
