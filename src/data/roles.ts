import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { firebaseReady } from '../firebase';
import { appConfig } from '../config/appConfig';
import type { Lang } from '../config/appConfig';
import type { Role } from '../roles';
import { toDoc, type SettingDef } from './settingsSchema';

export type ReqType = 'promote_self' | 'add_partial';
export type ReqStatus = 'pending' | 'approved' | 'rejected';
export type RoleRequest = { id: string; type: ReqType; requesterUid: string; requesterEmail: string; targetEmail: string; status: ReqStatus };

export type InviteRole = 'full_owner' | 'partial_owner' | 'user';
export type Invite = { email: string; role: InviteRole };
export type Member = { uid: string; email: string | null; role: Role; phone?: string | null; telegramId?: string | null };

export type Counts = { total: number; users: number; owners: number; fullOwners: number; partialOwners: number };
// Registered accounts = everybody with a members record (made on first sign-in) plus every full owner.
// A full owner counts once, as a full owner, even if they also have a members record.
export function rosterCounts(owners: string[], members: Member[]): Counts {
  const full = new Set(owners);
  const ids = new Set<string>([...owners, ...members.map((m) => m.uid)]);
  const partial = members.filter((m) => !full.has(m.uid) && m.role === 'partial_owner').length;
  return { total: ids.size, fullOwners: full.size, partialOwners: partial, owners: full.size + partial, users: ids.size - full.size - partial };
}

export interface RolesRepo {
  readonly name: string;
  watchRoster(cb: (r: { owners: string[]; members: Member[] }) => void, onError?: (e: unknown) => void): () => void;
  getOwners(): Promise<string[]>;
  claimFirstFullOwner(uid: string): Promise<void>;
  getMember(uid: string): Promise<Role | null>;
  ensureMember(uid: string, email: string | null, ids?: { phone?: string | null; telegramId?: string | null }): Promise<void>;
  listMembers(): Promise<Member[]>;
  setRole(uid: string, role: Role): Promise<void>;
  removeMember(uid: string): Promise<void>;
  addFullOwner(uid: string): Promise<void>;
  removeFullOwner(uid: string): Promise<void>;
  listInvites(): Promise<Invite[]>;
  createInvite(email: string, role: InviteRole, byUid: string): Promise<void>;
  revokeInvite(email: string): Promise<void>;
  myInvite(email: string): Promise<InviteRole | null>;
  acceptInvite(uid: string, email: string, role: InviteRole): Promise<void>;
  listSchema(): Promise<SettingDef[]>;
  saveSetting(def: SettingDef): Promise<void>;
  deleteSetting(key: string): Promise<void>;
  getPrefs(uid: string): Promise<Record<string, unknown>>;
  setPref(uid: string, key: string, value: unknown): Promise<void>;
  listRequests(uid: string, all: boolean): Promise<RoleRequest[]>;
  createRequest(type: ReqType, uid: string, email: string, targetEmail: string): Promise<void>;
  decideRequest(id: string, status: 'approved' | 'rejected', byUid: string): Promise<void>;
  cancelRequest(id: string): Promise<void>;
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
//   invites/{lowercase email} { role, invitedBy, createdAt }
//   users/{uid}    { lang }
function firestoreRoles(): RolesRepo {
  const { db } = firebaseReady();
  const ownersRef = doc(db, 'meta', 'owners');
  const settingsRef = doc(db, 'meta', 'settings');

  return {
    name: 'firestore',
    watchRoster: (cb, onError) => {
      let owners: string[] | null = null;
      let members: Member[] | null = null;
      const emit = () => { if (owners && members) cb({ owners, members }); };
      const u1 = onSnapshot(ownersRef, (snap) => { owners = snap.exists() ? ((snap.data().owners as string[]) || []) : []; emit(); }, (e) => onError?.(e));
      const u2 = onSnapshot(collection(db, 'members'), (snap) => {
        members = snap.docs.map((d) => ({ uid: d.id, email: (d.data().email as string) || null, role: (d.data().role as Role) || 'user' }));
        emit();
      }, (e) => onError?.(e));
      return () => { u1(); u2(); };
    },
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
    ensureMember: async (uid, email, ids) => {
      const ref = doc(db, 'members', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        // The rules let a Telegram-confirmed account create its own record only when the identity
        // in the document is the one the server put in the token, so write exactly that and never
        // an email the account does not have.
        const data: Record<string, unknown> = { role: 'user' };
        if (email) data.email = email;
        if (ids?.phone) data.phone = ids.phone;
        if (ids?.telegramId) data.telegram_id = ids.telegramId;
        await setDoc(ref, data);
      } else if (email && snap.data().email !== email) await updateDoc(ref, { email });
    },
    listMembers: async () => {
      const snap = await getDocs(collection(db, 'members'));
      return snap.docs.map((d) => ({
        uid: d.id,
        email: (d.data().email as string) || null,
        role: (d.data().role as Role) || 'user',
        phone: (d.data().phone as string) || null,
        telegramId: d.data().telegram_id != null ? String(d.data().telegram_id) : null,
      }));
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
    listInvites: async () => {
      const snap = await getDocs(collection(db, 'invites'));
      return snap.docs.map((d) => ({ email: d.id, role: d.data().role as InviteRole }));
    },
    createInvite: async (email, role, byUid) => {
      await setDoc(doc(db, 'invites', email.trim().toLowerCase()), { role, invitedBy: byUid, createdAt: serverTimestamp() });
    },
    revokeInvite: async (email) => {
      await deleteDoc(doc(db, 'invites', email.trim().toLowerCase()));
    },
    myInvite: async (email) => {
      const snap = await getDoc(doc(db, 'invites', email.trim().toLowerCase()));
      return snap.exists() ? (snap.data().role as InviteRole) : null;
    },
    acceptInvite: async (uid, email, role) => {
      if (role === 'full_owner') await updateDoc(ownersRef, { owners: arrayUnion(uid) });
      else await updateDoc(doc(db, 'members', uid), { role, email });
      await deleteDoc(doc(db, 'invites', email.trim().toLowerCase()));
    },
    listSchema: async () => {
      const snap = await getDocs(collection(db, 'settingsSchema'));
      return snap.docs.map((d) => ({ key: d.id, ...(d.data() as Omit<SettingDef, 'key'>) }));
    },
    saveSetting: async (def) => {
      await setDoc(doc(db, 'settingsSchema', def.key), toDoc(def));
    },
    deleteSetting: async (key) => {
      await deleteDoc(doc(db, 'settingsSchema', key));
    },
    getPrefs: async (uid) => {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? ((snap.data().prefs as Record<string, unknown>) || {}) : {};
    },
    setPref: async (uid, key, value) => {
      await setDoc(doc(db, 'users', uid), { prefs: { [key]: value } }, { merge: true });
    },
    listRequests: async (uid, all) => {
      const q = all ? collection(db, 'requests') : query(collection(db, 'requests'), where('requesterUid', '==', uid));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleRequest, 'id'>) }));
    },
    createRequest: async (type, uid, email, targetEmail) => {
      await addDoc(collection(db, 'requests'), { type, requesterUid: uid, requesterEmail: email.trim().toLowerCase(), targetEmail: targetEmail.trim().toLowerCase(), status: 'pending', createdAt: serverTimestamp() });
    },
    decideRequest: async (id, status, byUid) => {
      await updateDoc(doc(db, 'requests', id), { status, decidedBy: byUid });
    },
    cancelRequest: async (id) => {
      await deleteDoc(doc(db, 'requests', id));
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
    watchRoster: (cb) => { cb({ owners: read().owners, members: read().members }); return () => undefined; },
    getOwners: async () => read().owners,
    claimFirstFullOwner: async (uid) => {
      const v = read();
      v.owners = [uid];
      write(v);
    },
    getMember: async (uid) => read().members.find((m) => m.uid === uid)?.role ?? null,
    ensureMember: async (uid, email, ids) => {
      const v = read();
      if (!v.members.some((m) => m.uid === uid))
        v.members.push({ uid, email, role: 'user', phone: ids?.phone ?? null, telegramId: ids?.telegramId ?? null });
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
    listInvites: async () => [],
    createInvite: async () => undefined,
    revokeInvite: async () => undefined,
    myInvite: async () => null,
    acceptInvite: async () => undefined,
    listSchema: async () => JSON.parse(localStorage.getItem('eai.local.schema') || '[]'),
    saveSetting: async (def) => {
      const a: SettingDef[] = JSON.parse(localStorage.getItem('eai.local.schema') || '[]');
      localStorage.setItem('eai.local.schema', JSON.stringify([...a.filter((x) => x.key !== def.key), def]));
    },
    deleteSetting: async (key) => {
      const a: SettingDef[] = JSON.parse(localStorage.getItem('eai.local.schema') || '[]');
      localStorage.setItem('eai.local.schema', JSON.stringify(a.filter((x) => x.key !== key)));
    },
    getPrefs: async (uid) => JSON.parse(localStorage.getItem('eai.local.prefs.' + uid) || '{}'),
    setPref: async (uid, key, value) => {
      const p = JSON.parse(localStorage.getItem('eai.local.prefs.' + uid) || '{}');
      p[key] = value;
      localStorage.setItem('eai.local.prefs.' + uid, JSON.stringify(p));
    },
    listRequests: async () => [],
    createRequest: async () => undefined,
    decideRequest: async () => undefined,
    cancelRequest: async () => undefined,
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
