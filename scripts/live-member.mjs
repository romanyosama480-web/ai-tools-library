// Live project member cleanup: look first, delete only on the second pass.
//   GOOGLE_APPLICATION_CREDENTIALS=/tmp/sa-test.json node /tmp/live-member.mjs lalalala@gmail.com check
//   ... delete
import admin from 'firebase-admin';

const EMAIL = process.argv[2];
const MODE = process.argv[3] || 'check';
const PROJECT = 'eai-world-82750';

admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: PROJECT });
const db = admin.firestore();

let user = null;
try {
  user = await admin.auth().getUserByEmail(EMAIL);
} catch (e) {
  console.log('AUTH-LOOKUP ' + JSON.stringify({ email: EMAIL, code: e.code || String(e).slice(0, 120) }));
}
if (user) {
  console.log('AUTH-USER ' + JSON.stringify({
    uid: user.uid, email: user.email, disabled: user.disabled, verified: user.emailVerified,
    created: user.metadata.creationTime, lastSignIn: user.metadata.lastSignInTime,
    providers: user.providerData.map((p) => p.providerId),
  }));
}

const paths = user ? [`members/${user.uid}`, `users/${user.uid}`, `profiles/${user.uid}`, `prefs/${user.uid}`, `accounts/${user.uid}`] : [];
const found = [];
for (const p of paths) {
  const s = await db.doc(p).get().catch(() => null);
  if (s && s.exists) found.push(p);
  console.log('DOC ' + JSON.stringify({ path: p, exists: !!(s && s.exists) }));
}
for (const c of ['members', 'users', 'profiles', 'accounts']) {
  try {
    const q = await db.collection(c).where('email', '==', EMAIL).get();
    console.log('QUERY ' + JSON.stringify({ collection: c, docs: q.size }));
    q.docs.forEach((d) => { if (!found.includes(`${c}/${d.id}`)) found.push(`${c}/${d.id}`); });
  } catch (e) {
    console.log('QUERY ' + JSON.stringify({ collection: c, error: String(e.code || e).slice(0, 80) }));
  }
}

if (MODE === 'delete') {
  if (user) {
    await admin.auth().deleteUser(user.uid);
    console.log('AUTH-DELETED ' + user.uid);
  }
  for (const p of found) {
    const [c, id] = p.split('/');
    await db.doc(p).delete();
    const after = await db.doc(p).get();
    console.log('DOC-DELETED ' + JSON.stringify({ path: p, stillThere: after.exists }));
  }
  let gone = false;
  try { await admin.auth().getUserByEmail(EMAIL); } catch (e) { gone = (e.code || '').includes('user-not-found'); }
  console.log('AUTH-AFTER ' + JSON.stringify({ lookupFails: gone }));
}
process.exit(0);
