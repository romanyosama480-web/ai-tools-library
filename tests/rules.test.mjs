// Rules suite for the EAI World role model, run against the Firebase Emulator Suite.
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/rules.test.mjs"
//
// The case that matters most after 2026-12-04: an email/password account whose email is NOT
// verified must not be able to create the owners register, even when it is the owner address.
// Every check starts from an empty database, so a check never passes because of what an
// earlier check left behind.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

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
    await deleteDoc(doc(d, 'meta/theme')).catch(() => undefined);
    for (const mail of ['friend@outlook.com', 'other@x.com', 'x@y.com']) await deleteDoc(doc(d, 'invites', mail)).catch(() => undefined);
    for (const k of ['s1', 'schema_ready']) await deleteDoc(doc(d, 'settingsSchema', k)).catch(() => undefined);
    for (const k of ['r1', 'r2']) await deleteDoc(doc(d, 'requests', k)).catch(() => undefined);
    for (const uid of ['ownerUid', 'strangerUid', 'userUid', 'plainUid', 'partialUid', 'otherUid', 'friendUid', 'unverifiedUid', 'phone_200970000000', 'tg_4242']) {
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
// Signed in, but the address was never confirmed: exactly what a stranger typing any address at
// the sign-up form gets before they open the link.
const unconfirmed = (mail = 'anyone@gmail.com') => db('unverifiedUid', { email: mail, email_verified: false });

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
await check('tools: signed-out visitors CANNOT read the library (login wall)', () => assertFails(getDoc(doc(anon(), 'tools/1'))));

await check('tools: any signed-in user (Google, Microsoft or email) can read the library', () =>
  assertSucceeds(getDoc(doc(plainUser(), 'tools/1'))),
);

await check('tools: a signed-in Microsoft-provider user can read the library', () =>
  assertSucceeds(getDoc(doc(db('msUid', { email: 'someone@outlook.com', email_verified: true, firebase: { sign_in_provider: 'microsoft.com' } }), 'tools/1'))),
);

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

// ---------------------------------------------------------------------------
// 4. invites (add a Google / Microsoft / any email from the site itself)
// ---------------------------------------------------------------------------
const friendTok = (verified = true, mail = 'friend@outlook.com') => db('friendUid', { email: mail, email_verified: verified });
const seedOwner = (d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] });
const invite = (mail, role) => setDoc(doc(ownerVerified(), 'invites', mail), { role, invitedBy: 'ownerUid', createdAt: new Date() });

await check('invites: a full owner can invite an email as full owner', async () => {
  await seed(seedOwner);
  await assertSucceeds(invite('friend@outlook.com', 'full_owner'));
});
await check('invites: an upper-case email id is refused (ids are lowercase)', async () => {
  await seed(seedOwner);
  await assertFails(invite('Friend@Outlook.com', 'full_owner'));
});
await check('invites: a normal user cannot invite anyone', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'members', 'plainUid'), { role: 'user', email: 'user@example.com' }); });
  await assertFails(setDoc(doc(plainUser(), 'invites', 'x@y.com'), { role: 'full_owner', invitedBy: 'plainUid', createdAt: new Date() }));
});
await check('invites: an unknown role is refused', async () => {
  await seed(seedOwner);
  await assertFails(invite('friend@outlook.com', 'god'));
});
await check('invites: the invited person (verified) can read only their own invite', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); await setDoc(doc(d, 'invites', 'other@x.com'), { role: 'user', invitedBy: 'ownerUid' }); });
  await assertSucceeds(getDoc(doc(friendTok(), 'invites/friend@outlook.com')));
  await assertFails(getDoc(doc(friendTok(), 'invites/other@x.com')));
});
await check('invites: an UNVERIFIED address cannot read or use the invite', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); });
  await assertFails(getDoc(doc(friendTok(false), 'invites/friend@outlook.com')));
  await assertFails(updateDoc(doc(friendTok(false), 'meta/owners'), { owners: ['ownerUid', 'friendUid'] }));
});
await check('invites: verified invitee claims full owner (adds only their own uid)', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); });
  await assertSucceeds(updateDoc(doc(friendTok(), 'meta/owners'), { owners: ['ownerUid', 'friendUid'] }));
  await assertSucceeds(deleteDoc(doc(friendTok(), 'invites/friend@outlook.com')));
});
await check('invites: the invitee cannot add somebody else or remove the owner', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); });
  await assertFails(updateDoc(doc(friendTok(), 'meta/owners'), { owners: ['ownerUid', 'otherUid'] }));
  await assertFails(updateDoc(doc(friendTok(), 'meta/owners'), { owners: ['friendUid'] }));
  await assertFails(updateDoc(doc(friendTok(), 'meta/owners'), { owners: ['ownerUid', 'friendUid', 'otherUid'] }));
});
await check('invites: a partial-owner invite does not allow claiming full owner', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'partial_owner', invitedBy: 'ownerUid' }); });
  await assertFails(updateDoc(doc(friendTok(), 'meta/owners'), { owners: ['ownerUid', 'friendUid'] }));
});
await check('invites: partial-owner invite lets the invitee take exactly that role', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'partial_owner', invitedBy: 'ownerUid' }); await setDoc(doc(d, 'members', 'friendUid'), { role: 'user', email: 'friend@outlook.com' }); });
  await assertSucceeds(updateDoc(doc(friendTok(), 'members/friendUid'), { role: 'partial_owner', email: 'friend@outlook.com' }));
});
await check('invites: with no invite a user cannot promote themselves (collision: other email)', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'partial_owner', invitedBy: 'ownerUid' }); await setDoc(doc(d, 'members', 'otherUid'), { role: 'user', email: 'other@x.com' }); });
  await assertFails(updateDoc(doc(db('otherUid', { email: 'other@x.com', email_verified: true }), 'members/otherUid'), { role: 'partial_owner', email: 'other@x.com' }));
});
await check('invites: an invite for a different uid with the same email still needs the verified email', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); });
  await assertFails(updateDoc(doc(db('otherUid', { email: 'friend@outlook.com', email_verified: false }), 'meta/owners'), { owners: ['ownerUid', 'otherUid'] }));
});
await check('invites: the owner can revoke; the last full owner still cannot be removed', async () => {
  await seed(async (d) => { await seedOwner(d); await setDoc(doc(d, 'invites', 'friend@outlook.com'), { role: 'full_owner', invitedBy: 'ownerUid' }); });
  await assertSucceeds(deleteDoc(doc(ownerVerified(), 'invites/friend@outlook.com')));
  await assertFails(updateDoc(doc(ownerVerified(), 'meta/owners'), { owners: [] }));
});

// ---------------------------------------------------------------------------
// 4. permission matrix, settings schema, partial-owner requests
// ---------------------------------------------------------------------------
const setupRoles = (d) => seed(async (x) => {
  await setDoc(doc(x, 'meta/owners'), { owners: ['ownerUid'] });
  await setDoc(doc(x, 'members/partialUid'), { role: 'partial_owner', email: 'partial@example.com' });
  await setDoc(doc(x, 'members/plainUid'), { role: 'user', email: 'user@example.com' });
});
const def = { type: 'toggle', ar: 'اختبار', en: 'Test', group: 'other', order: 1, def: false, enabled: true };
const setting = (c) => doc(c, 'settingsSchema/s1');
await check('members: a normal user cannot read other people\'s records (no email leak) but can read their own', async () => { await setupRoles(); await assertFails(getDoc(doc(plainUser(), 'members/partialUid'))); await assertFails(getDocs(collection(plainUser(), 'members'))); await assertSucceeds(getDoc(doc(plainUser(), 'members/plainUid'))); });
await check('members: full and partial owners can list the roster (live counts)', async () => { await setupRoles(); await assertSucceeds(getDocs(collection(ownerVerified(), 'members'))); await assertSucceeds(getDocs(collection(partialUser(), 'members'))); });
await check('members: signed-out cannot read the roster', async () => { await setupRoles(); await assertFails(getDocs(collection(anon(), 'members'))); });
await check('members: a normal user cannot tamper with the roster (delete or edit others, forge a count)', async () => { await setupRoles(); await assertFails(deleteDoc(doc(plainUser(), 'members/partialUid'))); await assertFails(updateDoc(doc(plainUser(), 'members/partialUid'), { role: 'user' })); await assertFails(setDoc(doc(plainUser(), 'meta/counts'), { total: 999 })); });
await check('schema: signed-out cannot read the schema', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'settingsSchema/s1'), def)); await assertFails(getDoc(setting(anon()))); });
await check('schema: every signed-in role can read it', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'settingsSchema/s1'), def)); await assertSucceeds(getDoc(setting(plainUser()))); await assertSucceeds(getDoc(setting(partialUser()))); });
await check('schema: a normal user cannot create, edit or delete settings', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'settingsSchema/s1'), def)); await assertFails(setDoc(setting(plainUser()), def)); await assertFails(updateDoc(setting(plainUser()), { enabled: false })); await assertFails(deleteDoc(setting(plainUser()))); });
await check('schema: a partial owner can create, edit and delete settings', async () => { await setupRoles(); await assertSucceeds(setDoc(setting(partialUser()), def)); await assertSucceeds(setDoc(setting(partialUser()), { ...def, enabled: false })); await assertSucceeds(deleteDoc(setting(partialUser()))); });
await check('schema: a full owner can create settings', async () => { await setupRoles(); await assertSucceeds(setDoc(setting(ownerVerified()), def)); });
await check('schema: invalid type or unknown field is refused', async () => { await setupRoles(); await assertFails(setDoc(setting(ownerVerified()), { ...def, type: 'script' })); await assertFails(setDoc(setting(ownerVerified()), { ...def, evil: 1 })); await assertFails(setDoc(doc(ownerVerified(), 'settingsSchema/Bad Key'), def)); });
await check('prefs: a person writes only their own values', async () => { await setupRoles(); await assertSucceeds(setDoc(doc(plainUser(), 'users/plainUid'), { prefs: { theme: 'dark' } }, { merge: true })); await assertFails(setDoc(doc(plainUser(), 'users/partialUid'), { prefs: { theme: 'dark' } })); await assertFails(getDoc(doc(plainUser(), 'users/partialUid'))); });

const preq = (over = {}) => ({ type: 'promote_self', requesterUid: 'partialUid', requesterEmail: 'partial@example.com', targetEmail: 'partial@example.com', status: 'pending', ...over });
await check('owners: a partial owner cannot add a full owner directly', async () => { await setupRoles(); await assertFails(updateDoc(doc(partialUser(), 'meta/owners'), { owners: ['ownerUid', 'partialUid'] })); });
await check('owners: a partial owner cannot create an invite or change roles', async () => { await setupRoles(); await assertFails(setDoc(doc(partialUser(), 'invites/x@y.com'), { role: 'partial_owner', invitedBy: 'partialUid' })); await assertFails(updateDoc(doc(partialUser(), 'members/plainUid'), { role: 'partial_owner' })); });
await check('owners: a normal user cannot add owners', async () => { await setupRoles(); await assertFails(updateDoc(doc(plainUser(), 'meta/owners'), { owners: ['ownerUid', 'plainUid'] })); });
await check('requests: a partial owner can ask to become full owner (for themselves)', async () => { await setupRoles(); await assertSucceeds(setDoc(doc(partialUser(), 'requests/r1'), preq())); });
await check('requests: promote_self for somebody else is refused', async () => { await setupRoles(); await assertFails(setDoc(doc(partialUser(), 'requests/r1'), preq({ targetEmail: 'plainother@example.com' }))); });
await check('requests: a partial owner can ask to add another partial owner (any email)', async () => { await setupRoles(); await assertSucceeds(setDoc(doc(partialUser(), 'requests/r1'), preq({ type: 'add_partial', targetEmail: 'new@outlook.com' }))); });
await check('requests: a request cannot be pre-approved or carry extra fields', async () => { await setupRoles(); await assertFails(setDoc(doc(partialUser(), 'requests/r1'), preq({ status: 'approved' }))); await assertFails(setDoc(doc(partialUser(), 'requests/r1'), preq({ extra: 1 }))); });
await check('requests: a partial owner cannot file as someone else', async () => { await setupRoles(); await assertFails(setDoc(doc(partialUser(), 'requests/r1'), preq({ requesterUid: 'otherUid' }))); await assertFails(setDoc(doc(partialUser(), 'requests/r1'), preq({ requesterEmail: 'owner@example.com', targetEmail: 'owner@example.com' }))); });
await check('requests: a normal user and a signed-out visitor cannot file', async () => { await setupRoles(); await assertFails(setDoc(doc(plainUser(), 'requests/r1'), preq({ requesterUid: 'plainUid', requesterEmail: 'user@example.com', targetEmail: 'user@example.com' }))); await assertFails(setDoc(doc(anon(), 'requests/r1'), preq())); });
await check('requests: a partial owner cannot approve their own request', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'requests/r1'), preq())); await assertFails(updateDoc(doc(partialUser(), 'requests/r1'), { status: 'approved', decidedBy: 'partialUid' })); });
await check('requests: a full owner approves, then adds the requester (promote_self flow)', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'requests/r1'), preq())); const o = ownerVerified(); await assertSucceeds(updateDoc(doc(o, 'meta/owners'), { owners: ['ownerUid', 'partialUid'] })); await assertSucceeds(updateDoc(doc(o, 'requests/r1'), { status: 'approved', decidedBy: 'ownerUid' })); });
await check('requests: approving an add_partial request is an invite by a full owner', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'requests/r1'), preq({ type: 'add_partial', targetEmail: 'new@outlook.com' }))); const o = ownerVerified(); await assertSucceeds(setDoc(doc(o, 'invites/new@outlook.com'), { role: 'partial_owner', invitedBy: 'ownerUid' })); await assertSucceeds(updateDoc(doc(o, 'requests/r1'), { status: 'approved', decidedBy: 'ownerUid' })); });
await check('requests: a full owner can reject; only status/decidedBy can change', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'requests/r1'), preq())); await assertFails(updateDoc(doc(ownerVerified(), 'requests/r1'), { status: 'approved', targetEmail: 'x@y.com' })); await assertSucceeds(updateDoc(doc(ownerVerified(), 'requests/r1'), { status: 'rejected', decidedBy: 'ownerUid' })); });
await check('requests: visibility is full owners plus the requester only', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'requests/r1'), preq())); await assertSucceeds(getDoc(doc(partialUser(), 'requests/r1'))); await assertSucceeds(getDoc(doc(ownerVerified(), 'requests/r1'))); await assertFails(getDoc(doc(plainUser(), 'requests/r1'))); await assertFails(getDoc(doc(anon(), 'requests/r1'))); });
await check('requests: the requester can cancel a pending one, not a decided one', async () => { await setupRoles(); await seed(async (x) => { await setDoc(doc(x, 'requests/r1'), preq()); await setDoc(doc(x, 'requests/r2'), preq({ status: 'approved' })); }); await assertSucceeds(deleteDoc(doc(partialUser(), 'requests/r1'))); await assertFails(deleteDoc(doc(partialUser(), 'requests/r2'))); });
await check('last owner: still cannot be emptied even by approving requests', async () => { await setupRoles(); await assertFails(updateDoc(doc(ownerVerified(), 'meta/owners'), { owners: [] })); await assertFails(deleteDoc(doc(ownerVerified(), 'meta/owners'))); });
await check('admin data: invites are invisible to partial owners and users', async () => { await setupRoles(); await seed((x) => setDoc(doc(x, 'invites/x@y.com'), { role: 'user', invitedBy: 'ownerUid' })); await assertFails(getDoc(doc(partialUser(), 'invites/x@y.com'))); await assertFails(getDoc(doc(plainUser(), 'invites/x@y.com'))); await assertSucceeds(getDoc(doc(ownerVerified(), 'invites/x@y.com'))); });

// ---------------------------------------------------------------------------
// 6. the confirmation wall (2026-12-05): an unconfirmed address is a stranger
//    Firebase creates the account before anyone proves they own the address, so the UI hides the
//    site and these rules refuse the same token's reads. Both halves are tested.
// ---------------------------------------------------------------------------
// Verification is no longer a wall: an email/password account that has not confirmed its
// address is a signed-in person for reading, so the site works the moment they sign in. What it
// still cannot do is claim an identity it has not proved.
await check('verify: an unconfirmed account reads the library', () => assertSucceeds(getDoc(doc(unconfirmed(), 'tools/1'))));

await check('verify: an unconfirmed Microsoft-provider token reads the library too', () =>
  assertSucceeds(getDoc(doc(db('unverifiedUid', { email: 'anyone@outlook.com', email_verified: false, firebase: { sign_in_provider: 'microsoft.com' } }), 'tools/1'))),
);

await check('verify: an unconfirmed account reads the owners register', () => assertSucceeds(getDoc(doc(unconfirmed(), 'meta/owners'))));

await check('verify: an unconfirmed account creates its own member record', () =>
  assertSucceeds(setDoc(doc(unconfirmed(), 'members/unverifiedUid'), { role: 'user', email: 'anyone@gmail.com' })),
);

await check('verify: an unconfirmed account reads and writes its own preferences', async () => {
  await assertSucceeds(setDoc(doc(unconfirmed(), 'users/unverifiedUid'), { lang: 'en' }));
  await assertSucceeds(getDoc(doc(unconfirmed(), 'users/unverifiedUid')));
});

await check('verify: an unconfirmed account cannot write a member record that is not its own', () =>
  assertFails(setDoc(doc(unconfirmed(), 'members/otherUid'), { role: 'user', email: 'anyone@gmail.com' })),
);

await check('verify: an unconfirmed account cannot make itself a full owner', () =>
  assertFails(setDoc(doc(unconfirmed(), 'meta/owners'), { owners: ['unverifiedUid'] })),
);

await check('verify: a signed-out caller still cannot read the library', () => assertFails(getDoc(doc(anon(), 'tools/1'))));

await check('verify: an unconfirmed account reads the settings schema', async () => {
  await seed((x) => setDoc(doc(x, 'settingsSchema/s1'), def));
  await assertSucceeds(getDoc(doc(unconfirmed(), 'settingsSchema/s1')));
});

await check('wall: an unconfirmed account cannot read another person\'s member record or list the roster', async () => {
  await seed(async (x) => {
    await setDoc(doc(x, 'meta/owners'), { owners: ['ownerUid'] });
    await setDoc(doc(x, 'members', 'plainUid'), { role: 'user', email: 'user@example.com' });
  });
  await assertFails(getDoc(doc(unconfirmed(), 'members/plainUid')));
  await assertFails(getDocs(collection(unconfirmed(), 'members')));
});

await check('wall: the confirmed address keeps full access (control)', async () => {
  await assertSucceeds(getDoc(doc(plainUser(), 'tools/1')));
  await assertSucceeds(setDoc(doc(plainUser(), 'members/plainUid'), { role: 'user', email: 'user@example.com' }));
});

await check('wall: a full owner with an unconfirmed address is never locked out of his own site', async () => {
  await seed((x) => setDoc(doc(x, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertSucceeds(getDoc(doc(ownerUnverified(), 'tools/1')));
  await assertSucceeds(getDocs(collection(ownerUnverified(), 'members')));
});

// ---------------------------------------------------------------------------
// 8. the saved theme (meta/theme): everyone reads, only a full owner writes
// ---------------------------------------------------------------------------
await check('theme: a signed-out visitor reads the theme', async () => {
  await seed((d) => setDoc(doc(d, 'meta/theme'), { tokens: { brand: { family: 'green', shade: '800' } }, shape: { radius: 14, scale: 97, density: 90 } }));
  await assertSucceeds(getDoc(doc(anon(), 'meta/theme')));
});

await check('theme: a normal user cannot change the theme', () =>
  assertFails(setDoc(doc(plainUser(), 'meta/theme'), { tokens: {}, shape: { radius: 2, scale: 100, density: 100 } })),
);

await check('theme: a partial owner cannot change the theme', () =>
  assertFails(setDoc(doc(partialUser(), 'meta/theme'), { tokens: {}, shape: { radius: 2, scale: 100, density: 100 } })),
);

await check('theme: a full owner saves the theme', async () => {
  await seed((d) => setDoc(doc(d, 'meta/owners'), { owners: ['ownerUid'] }));
  await assertSucceeds(setDoc(doc(ownerVerified(), 'meta/theme'), { tokens: { brand: { family: 'red', shade: '800' } }, shape: { radius: 6, scale: 105, density: 80 } }));
});



// ---------------------------------------------------------------------------
// 9. the two Telegram doors: a number, or an account, the bot itself confirmed
// ---------------------------------------------------------------------------
const phoneUser = () => db('phone_200970000000', { phone_verified: true, phone: '+200970000000', firebase: { sign_in_provider: 'custom' } });
const tgUser = () => db('tg_4242', { telegram_verified: true, telegram_id: '4242', firebase: { sign_in_provider: 'custom' } });

await check('telegram: a Telegram-verified account reads the library', () => assertSucceeds(getDoc(doc(tgUser(), 'tools/1'))));

await check('telegram: it creates its own record with its own Telegram id', () =>
  assertSucceeds(setDoc(doc(tgUser(), 'members/tg_4242'), { role: 'user', telegram_id: '4242' })));

await check("telegram: it cannot create a record carrying someone else's Telegram id", () =>
  assertFails(setDoc(doc(tgUser(), 'members/tg_4242'), { role: 'user', telegram_id: '9999' })));

await check('telegram: it cannot make itself a full owner', () =>
  assertFails(setDoc(doc(tgUser(), 'members/tg_4242'), { role: 'full_owner', telegram_id: '4242' })));

await check('telegram: a phone-verified account creates its record with its own number', () =>
  assertSucceeds(setDoc(doc(phoneUser(), 'members/phone_200970000000'), { role: 'user', phone: '+200970000000' })));

await check('telegram: a phone-verified account cannot write a different number', () =>
  assertFails(setDoc(doc(phoneUser(), 'members/phone_200970000000'), { role: 'user', phone: '+200999999999' })));

await check('telegram: neither can claim the owners register', () =>
  assertFails(setDoc(doc(tgUser(), 'meta/owners'), { owners: ['tg_4242'] })));

await check('telegram: an unverified custom token reads the library but cannot claim the owners register', async () => {
  const tok = db('phone_200970000001', { firebase: { sign_in_provider: 'custom' } });
  await assertSucceeds(getDoc(doc(tok, 'tools/1')));
  await assertFails(setDoc(doc(tok, 'meta/owners'), { owners: ['phone_200970000001'] }));
});

await env.cleanup();

const failed = results.filter(([s]) => s === 'FAIL');
for (const [state, name] of results) console.log(`${state}  ${name}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
