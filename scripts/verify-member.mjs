// Verifies, against the live project, that a member is gone and that nothing is left tied to
// them. Needs an admin credential; without one it says so instead of guessing.
//   GOOGLE_APPLICATION_CREDENTIALS=<key.json> node scripts/verify-member.mjs lalalala@gmail.com
//   ... add --delete to remove orphaned member documents (never touches auth users)
import admin from 'firebase-admin';

const EMAIL = (process.argv[2] || '').trim().toLowerCase();
const DELETE = process.argv.includes('--delete');
if (!EMAIL) {
  console.error('usage: node scripts/verify-member.mjs <email> [--delete]');
  process.exit(2);
}

let app;
try {
  app = admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'eai-world-82750' });
  await admin.auth().listUsers(1);
} catch (e) {
  console.log('CREDENTIAL-FAIL ' + JSON.stringify({ code: e.code || '', message: String(e.message || e).slice(0, 160) }));
  console.log('VERIFY-BLOCKED no admin credential: an Auth lookup and a roster read both need one');
  process.exit(3);
}

const db = admin.firestore();
let user = null;
try {
  user = await admin.auth().getUserByEmail(EMAIL);
} catch (e) {
  console.log('AUTH-LOOKUP ' + JSON.stringify({ email: EMAIL, code: e.code || String(e).slice(0, 120) }));
}
if (user) console.log('AUTH-USER ' + JSON.stringify({ uid: user.uid, email: user.email, created: user.metadata.creationTime }));

// The roster is keyed by uid, so the email is the only handle when the account is gone.
const members = await db.collection('members').get();
const hits = members.docs.filter((d) => String(d.get('email') || '').toLowerCase() === EMAIL);
console.log('MEMBERS ' + JSON.stringify({ total: members.size, matching: hits.map((d) => 'members/' + d.id) }));

for (const d of hits) {
  if (!DELETE) continue;
  await d.ref.delete();
  const after = await d.ref.get();
  console.log('MEMBER-DELETED ' + JSON.stringify({ path: 'members/' + d.id, stillThere: after.exists }));
}

// users/{uid} is only readable by that uid under the shipped rules, so an admin read here is the
// only way to see whether a document is left behind.
const uids = new Set([...(user ? [user.uid] : []), ...hits.map((d) => d.id)]);
for (const uid of uids) {
  const snap = await db.doc('users/' + uid).get().catch((e) => ({ exists: 'unreadable', error: e.code }));
  console.log('USER-DOC ' + JSON.stringify({ path: 'users/' + uid, exists: snap.exists === true, note: snap.error || '' }));
  if (DELETE && snap.exists === true) {
    await db.doc('users/' + uid).delete();
    const after = await db.doc('users/' + uid).get();
    console.log('USER-DOC-DELETED ' + JSON.stringify({ path: 'users/' + uid, stillThere: after.exists }));
  }
}

const owners = await db.doc('meta/owners').get();
const list = (owners.exists && (owners.get('owners') || [])) || [];
console.log('OWNERS ' + JSON.stringify({ count: list.length, dangling: list.filter((u) => !uids.has(u)).length }));
console.log('VERIFY-DONE');
process.exit(0);
