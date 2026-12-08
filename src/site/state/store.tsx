import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalState } from '../../ui/instinct';
import type { Tool } from '../data/tools';

import { useAppLang } from './lang';
import { setDataLang } from '../lib/l10n';
import { useGateUp } from './gate';

// ---------- shared device-local state
export type Lang = 'ar' | 'en';
export type Prefs = { lang?: Lang; view: 'cards' | 'compact'; big: boolean; theme?: 'auto' | 'light' | 'dark'; font?: 'n' | 'b' | 'xl'; sort?: 'id' | 'name' | 'guide'; cats?: 'grid' | 'list'; tone?: 'umber' | 'coffee' | 'sand' | 'slate' };
export type CCat = { key: string; ar: string };
export type SavedView = { name: string; q: string; cat: string; price: string; arabic: string; plat: string; only: string; sort: string };
export type Inst = 'yes' | 'wip' | 'no' | 'un';
export type Store = { ord: Record<string, number[]>; moveTo: (cat: string, list: number[], id: number, pos: number) => void; resetOrd: (cat?: string) => void; sel: number[]; setSel: (a: number[]) => void; toggleSel: (id: number) => void; bulk: (act: string, ids: number[]) => void; inst: Record<string, Inst>; setInst: (id: number, v: Inst) => void; favs: number[]; toggleFav: (id: number) => void; cmp: number[]; toggleCmp: (id: number) => void; clearCmp: () => void; prefs: Prefs; setPrefs: (p: Prefs) => void; msg: string; ready: boolean; catalogPending: boolean; custom: Tool[]; hidden: number[]; ccats: CCat[]; hcats: string[]; merged: Tool[]; byId: (id: number) => Tool | undefined; addCustom: (t: Omit<Tool, 'id'>) => void; updateCustom: (id: number, patch: Partial<Tool>) => void; delCustom: (id: number) => void; hideTool: (id: number) => void; restoreTool: (id: number) => void; addCat: (ar: string) => void; delCat: (key: string) => void; hideCat: (key: string) => void; restoreCat: (key: string) => void; setCustomAll: (a: Tool[]) => void; setHiddenAll: (a: number[]) => void; setCcatsAll: (a: CCat[]) => void; setHcatsAll: (a: string[]) => void; tags: Record<number, string[]>; notes: Record<number, string>; addTag: (id: number, tag: string) => void; removeTag: (id: number, tag: string) => void; setNote: (id: number, note: string) => void; setTagsAll: (t: Record<number, string[]>) => void; setNotesAll: (n: Record<number, string>) => void; views: SavedView[]; addView: (v: SavedView) => void; delView: (name: string) => void; setViewsAll: (v: SavedView[]) => void; undoCount: number; undo: () => void };
export const Ctx = createContext<Store | null>(null);
export function Provider({ children }: { children: React.ReactNode }) {
  const [favs, setFavs, s1] = useLocalState<number[]>('ailib.favs.v1', []);
  const [inst, setInstR, s4] = useLocalState<Record<string, Inst>>('ailib.inst.v1', {});
  const [cmp, setCmp, s2] = useLocalState<number[]>('ailib.cmp.v1', []);
  const [prefs, setPrefs, s3] = useLocalState<Prefs>('ailib.prefs.v1', { view: 'cards', big: false });
  const [ord, setOrd, s5] = useLocalState<Record<string, number[]>>('ailib.ord.v1', {});
  const [custom, setCustom, s6] = useLocalState<Tool[]>('ailib.custom.v1', []);
  const [hidden, setHidden, s7] = useLocalState<number[]>('ailib.hide.v1', []);
  const [ccats, setCcats, s8] = useLocalState<CCat[]>('ailib.ccats.v1', []);
  const [hcats, setHcats, s9] = useLocalState<string[]>('ailib.hcats.v1', []);
  const [tags, setTags, s10] = useLocalState<Record<number, string[]>>('ailib.tags.v1', {});
  const [notes, setNotes, s11] = useLocalState<Record<number, string>>('ailib.notes.v1', {});
  const [views, setViews, s12] = useLocalState<SavedView[]>('ailib.views.v1', []);
  const [sel, setSelR] = useState<number[]>([]);
  // The catalog is data, not code the gate needs. A visitor at the sign-in form has no use for 1181
  // tools, so nothing is requested for it while the gate is up: that download used to race the gate's
  // own chunk and slow the form down. It is fetched the moment the gate comes down, and the library
  // says it is coming instead of showing an empty shelf.
  const [tools, setTools] = useState<Tool[]>([]);
  const [catalogPending, setCatalogPending] = useState(true);
  const gateUp = useGateUp();
  const asked = useRef(false);
  useEffect(() => {
    if (gateUp || asked.current) return;
    asked.current = true;
    let live = true;
    void import('../data/tools')
      .then((m) => { if (live) { setTools(m.tools); setCatalogPending(false); } })
      .catch(() => { if (live) setCatalogPending(false); });
    return () => { live = false; };
  }, [gateUp]);
  const catalogById = useMemo(() => Object.fromEntries(tools.map((t) => [t.id, t])) as Record<number, Tool>, [tools]);
  const ready = s1.ready && s2.ready && s3.ready && s4.ready && s5.ready && s6.ready && s7.ready && s8.ready && s9.ready && s10.ready && s11.ready && s12.ready;
  // The visitor's own choice wins; until they make one, the account layer's language decides,
  // so an English visitor never gets an Arabic shell around an English page.
  const appLang = useAppLang();
  const lang = prefs.lang || appLang || 'ar';
  setDataLang(lang);
  // The undo toast is the library's own; the sign-in gate keeps it away.
  const merged = useMemo(() => [...tools, ...custom], [custom, lang]);
  const customById = useMemo(() => Object.fromEntries(custom.map((t) => [t.id, t])) as Record<number, Tool>, [custom]);
  const [undoCount, setUndoCount] = useState(0);
  // The undo bar is a toast: it shows up when a change lands and clears itself after a few
  // seconds, instead of sitting at the bottom of every page until the stack empties.
  const [undoShown, setUndoShown] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashUndo = () => {
    setUndoShown(true);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndoShown(false), 6000);
  };
  const hist = useRef<string[]>([]);
  const hyd = useRef(false);
  // The language is the visitor reading the page, not an edit to their copy: switching it must
  // never count as a change, so it stays out of the snapshot and out of the comparison. Undo
  // then restores everything except the language you are reading in.
  const stateStr = JSON.stringify({ favs, inst, cmp, prefs: { ...prefs, lang: undefined }, ord, custom, hidden, ccats, hcats, tags, notes, views });
  const prevRef = useRef(stateStr);
  useEffect(() => {
    if (!ready) return;
    if (!hyd.current) { hyd.current = true; prevRef.current = stateStr; return; }
    if (stateStr !== prevRef.current) {
      hist.current.push(prevRef.current);
      if (hist.current.length > 30) hist.current.shift();
      prevRef.current = stateStr;
      setUndoCount(hist.current.length);
      flashUndo();
    }
  }, [stateStr, ready]);
  const undo = () => {
    const snap = hist.current.pop();
    if (!snap || !ready) return;
    try {
      const d = JSON.parse(snap);
      setFavs(d.favs); setInstR(d.inst); setCmp(d.cmp); setPrefs({ ...d.prefs, lang: prefs.lang }); setOrd(d.ord); setCustom(d.custom); setHidden(d.hidden); setCcats(d.ccats); setHcats(d.hcats); setTags(d.tags); setNotes(d.notes); setViews(d.views);
      prevRef.current = snap;
      setUndoCount(hist.current.length);
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndoShown(false);
    } catch { /* ignore corrupt snapshot */ }
  };
  const store: Store = {
    ord,
    moveTo: (cat, list, id, pos) => {
      if (!ready) return;
      const rest = list.filter((x) => x !== id);
      const p = Math.max(0, Math.min(rest.length, pos));
      rest.splice(p, 0, id);
      setOrd({ ...ord, [cat]: rest });
    },
    resetOrd: (cat) => { if (!ready) return; if (!cat) setOrd({}); else { const n = { ...ord }; delete n[cat]; setOrd(n); } },
    sel, setSel: setSelR, toggleSel: (id) => setSelR(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]),
    bulk: (act, ids) => {
      if (!ready || ids.length === 0) return;
      if (act === 'add') setFavs([...favs, ...ids.filter((i) => !favs.includes(i))]);
      else if (act === 'remove') { setFavs(favs.filter((i) => !ids.includes(i))); const n = { ...inst }; ids.forEach((i) => delete n[i]); setInstR(n); }
      else { setFavs([...favs, ...ids.filter((i) => !favs.includes(i))]); const n = { ...inst }; ids.forEach((i) => (n[i] = act as Inst)); setInstR(n); }
      setSelR(sel.filter((i) => !ids.includes(i)));
    },
    inst, setInst: (id, v) => { if (ready) setInstR({ ...inst, [id]: v }); },
    favs, cmp, prefs, ready, catalogPending, msg: [s1.message, s2.message, s3.message, s4.message].filter(Boolean)[0] || '',
    toggleFav: (id) => { if (ready) setFavs(favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]); },
    toggleCmp: (id) => { if (ready) setCmp(cmp.includes(id) ? cmp.filter((x) => x !== id) : cmp.length >= 4 ? cmp : [...cmp, id]); },
    clearCmp: () => { if (ready) setCmp([]); },
    setPrefs: (p) => { if (ready) setPrefs(p); },
    custom, hidden, ccats, hcats, merged,
    byId: (id) => catalogById[id] || customById[id],
    addCustom: (t) => { if (!ready) return; const id = custom.length ? Math.max(...custom.map((x) => x.id)) + 1 : 900001; setCustom([...custom, { ...t, id: Math.max(id, 900001) } as Tool]); },
    updateCustom: (id, patch) => { if (!ready) return; setCustom(custom.map((t) => (t.id === id ? { ...t, ...patch, id } : t))); },
    delCustom: (id) => { if (!ready) return; setCustom(custom.filter((t) => t.id !== id)); setFavs(favs.filter((x) => x !== id)); setCmp(cmp.filter((x) => x !== id)); const ni = { ...inst }; delete ni[id]; setInstR(ni); const no2 = { ...ord }; Object.keys(no2).forEach((k) => { no2[k] = no2[k].filter((x) => x !== id); }); setOrd(no2); },
    hideTool: (id) => { if (ready && !hidden.includes(id)) setHidden([...hidden, id]); },
    restoreTool: (id) => { if (ready) setHidden(hidden.filter((x) => x !== id)); },
    addCat: (ar) => { if (!ready) return; setCcats([...ccats, { key: 'u' + Date.now().toString(36), ar }]); },
    delCat: (key) => { if (!ready) return; setCcats(ccats.filter((c) => c.key !== key)); setCustom(custom.map((t) => (t.c === key ? { ...t, c: '' } : t))); const no2 = { ...ord }; delete no2[key]; setOrd(no2); setHcats(hcats.filter((k) => k !== key)); },
    hideCat: (key) => { if (ready && !hcats.includes(key)) setHcats([...hcats, key]); },
    restoreCat: (key) => { if (ready) setHcats(hcats.filter((k) => k !== key)); },
    setCustomAll: (a) => { if (ready) setCustom(a); },
    setHiddenAll: (a) => { if (ready) setHidden(a); },
    setCcatsAll: (a) => { if (ready) setCcats(a); },
    setHcatsAll: (a) => { if (ready) setHcats(a) },
    tags, notes,
    addTag: (id, tag) => { const v = tag.trim().slice(0, 30); if (!ready || !v) return; const cur = tags[id] || []; if (cur.includes(v) || cur.length >= 10) return; setTags({ ...tags, [id]: [...cur, v] }); },
    removeTag: (id, tag) => { if (!ready) return; const cur = (tags[id] || []).filter((x) => x !== tag); const n = { ...tags }; if (cur.length) n[id] = cur; else delete n[id]; setTags(n); },
    setNote: (id, note) => { if (!ready) return; const v = note.slice(0, 500); const n = { ...notes }; if (v.trim()) n[id] = v; else delete n[id]; setNotes(n); },
    setTagsAll: (t) => { if (ready) setTags(t); },
    setNotesAll: (n) => { if (ready) setNotes(n) },
    views,
    addView: (v) => { if (ready && views.length < 10 && !views.some((x) => x.name === v.name)) setViews([...views, v]); },
    delView: (name) => { if (ready) setViews(views.filter((x) => x.name !== name)); },
    setViewsAll: (v) => { if (ready) setViews(v) },
    undoCount, undo,
  };
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme || 'auto'; }, [prefs.theme]);
  const fontCls = prefs.font === 'xl' ? ' pf-xl' : (prefs.font === 'b' || (!prefs.font && prefs.big)) ? ' pf-big' : '';
  const toneCls = prefs.tone && prefs.tone !== 'umber' ? ' pf-tone-' + prefs.tone : '';
  const undoUp = undoShown && undoCount > 0 && !gateUp;
  return <Ctx.Provider value={store}><div className={'pf-wrap' + fontCls + toneCls + (undoUp ? ' has-undo' : '')} data-lang={lang}>{children}{undoUp && <div className="pf-undo" data-testid="undo-pill"><button type="button" onClick={undo}>{lang === 'en' ? `Undo last change (${undoCount})` : `تراجع عن آخر تغيير (${undoCount})`}</button></div>}</div></Ctx.Provider>;
}
export const useStore = () => useContext(Ctx)!;
// Bilingual helper: tx('العربية', 'English'). Falls back to Arabic when no English text is given yet.
export const useTx = () => {
  const s = useStore();
  const appLang = useAppLang();
  const lang = s.prefs.lang || appLang || 'ar';
  return (ar: string, en?: string): string => (lang === 'en' && en !== undefined ? en : ar);
};
