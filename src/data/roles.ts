import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { firebaseReady } from '../firebase';
import { appConfig } from '../config/appConfig';
import type { Lang } from '../config/appConfig';
import type { Role } from '../roles';

export type Member = { uid: string; email: string | null; role: Role };

export interface RolesRepo {
  readonly name: string;
  getOwners(): Promise<string[]>;
  claimFirstFullOwner(uid: string): Promise<void>;
  getMember(uid: string): Promise<Role | null>;
  ensureMember(uid: string, email: string | null): Promise<void>;
  listMembers(): Promise<Member[]>;
  setRole(uid: string, role: Role): Promise<void>;
  removeMember(uid: string): Promise<void>;
  addFullOwner(uid: string): Promise<void>;
  removeFullOwner(uid: string): Promise<void>;
  getDefaultLang(): Promise<Lang>;
  setDefaultLang(lang: Lang): Promise<void>;
  getMyLang(uid: string): Promise<Lang | null>;
  setMyLang(uid: string, lang: Lang): Promise<void>;
}

// ---------- Firestore implementation
// Document shapes are the contract with firestore.rules:
//   meta/owners    { owners: [uid, ...] }
//   meta/settings  { defaultLang: 'ar' | 'en' }
//   members/{uid}  { role: 'partial_owner' | 'user', email }
//   users/{uid}    { lang }
function firestoreRoles(): RolesRepo {
  const { db } = firebaseReady();
  const ownersRef = doc(db, 'meta', 'owners');
  const settingsRef = doc(db, 'meta', 'settings');

  return {
    name: 'firestore',
    getOwners: async () => {
      const snap = await getDoc(ownersRef);
      return snap.exists() ? ((snap.data().owners as string[]) || []) : [];
    },
    claimFirstFullOwner: async (uid) => {
      await setDoc(ownersRef, { owners: [uid] });
    },
    getMember: async (uid) => {
      const snap = await getDoc(doc(db, 'members', uid));
      return snap.exists() ? ((snap.data().role as Role) || null) : null;
    },
    ensureMember: async (uid, email) => {
      const ref = doc(db, 'members', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) await setDoc(ref, { role: 'user', email });
      else if (email && snap.data().email !== email) await updateDoc(ref, { email });
    },
    listMembers: async () => {
      const snap = await getDocs(collection(db, 'members'));
      return snap.docs.map((d) => ({ uid: d.id, email: (d.data().email as string) || null, role: (d.data().role as Role) || 'user' }));
    },
    setRole: async (uid, role) => {
      await updateDoc(doc(db, 'members', uid), { role });
    },
    removeMember: async (uid) => {
      await deleteDoc(doc(db, 'members', uid));
    },
    addFullOwner: async (uid) => {
      await updateDoc(ownersRef, { owners: arrayUnion(uid) });
    },
    removeFullOwner: async (uid) => {
      await updateDoc(ownersRef, { owners: arrayRemove(uid) });
    },
    getDefaultLang: async () => {
      const snap = await getDoc(settingsRef);
      return snap.exists() ? ((snap.data().defaultLang as Lang) || appConfig.defaultLang) : appConfig.defaultLang;
    },
    setDefaultLang: async (lang) => {
      await setDoc(settingsRef, { defaultLang: lang }, { merge: true });
    },
    getMyLang: async (uid) => {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? ((snap.data().lang as Lang) || null) : null;
    },
    setMyLang: async (uid, lang) => {
      await setDoc(doc(db, 'users', uid), { lang }, { merge: true });
    },
  };
}

// ---------- Local implementation: keeps the UI usable with no accounts at all
function localRoles(): RolesRepo {
  const KEY = 'eai.local.roles';
  const read = (): { owners: string[]; members: Member[]; defaultLang: Lang; prefs: Record<string, Lang> } =>
    JSON.parse(localStorage.getItem(KEY) || JSON.stringify({ owners: [], members: [], defaultLang: appConfig.defaultLang, prefs: {} }));
  const write = (v: ReturnType<typeof read>) => localStorage.setItem(KEY, JSON.stringify(v));
  return {
    name: 'local',
    getOwners: async () => read().owners,
    claimFirstFullOwner: async (uid) => {
      const v = read();
      v.owners = [uid];
      write(v);
    },
    getMember: async (uid) => read().members.find((m) => m.uid === uid)?.role ?? null,
    ensureMember: async (uid, email) => {
      const v = read();
      if (!v.members.some((m) => m.uid === uid)) v.members.push({ uid, email, role: 'user' });
      write(v);
    },
    listMembers: async () => read().members,
    setRole: async (uid, role) => {
      const v = read();
      v.members = v.members.map((m) => (m.uid === uid ? { ...m, role } : m));
      write(v);
    },
    removeMember: async (uid) => {
      const v = read();
      v.members = v.members.filter((m) => m.uid !== uid);
      write(v);
    },
    addFullOwner: async (uid) => {
      const v = read();
      if (!v.owners.includes(uid)) v.owners.push(uid);
      write(v);
    },
    removeFullOwner: async (uid) => {
      const v = read();
      if (v.owners.length <= 1) throw new Error('last full owner');
      v.owners = v.owners.filter((x) => x !== uid);
      write(v);
    },
    getDefaultLang: async () => read().defaultLang,
    setDefaultLang: async (lang) => {
      const v = read();
      v.defaultLang = lang;
      write(v);
    },
    getMyLang: async (uid) => read().prefs[uid] ?? null,
    setMyLang: async (uid, lang) => {
      const v = read();
      v.prefs[uid] = lang;
      write(v);
    },
  };
}

export function createRoles(): RolesRepo {
  return appConfig.providers.data === 'local' ? localRoles() : firestoreRoles();
}

export const roles = createRoles();
