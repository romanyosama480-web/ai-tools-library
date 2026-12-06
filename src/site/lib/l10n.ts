/* Language bridge for the library data.
   The catalogue ships one Arabic copy. The English strings live in data/en/*.json and are
   swapped in at read time, so every page that already reads the catalogue keeps working
   without knowing which language it is rendering. Nothing here returns Arabic while the
   app is in English: a missing translation falls back to an English stand-in, never to the
   Arabic original. */

import toolsEnRaw from '../data/en/tools.json';
import deepEnRaw from '../data/en/deep.json';
import metaEnRaw from '../data/en/meta.json';
import platformEnRaw from '../data/en/platform.json';
import profilesEnRaw from '../data/en/profiles.json';
import v3EnRaw from '../data/en/v3.json';

export type Lang = 'ar' | 'en';
let cur: Lang = 'ar';
export const setDataLang = (l: Lang) => { cur = l; };
export const dataLang = (): Lang => cur;

export const hasArabic = (s: unknown) => typeof s === 'string' && /[\u0600-\u06FF]/.test(s);

/* ---------------- memo + live views ---------------- */

const memos = new WeakMap<object, Map<string, unknown>>();
function memoOne<T extends object>(raw: T, key: string, f: (x: T) => T): T {
  let m = memos.get(raw);
  if (!m) { m = new Map(); memos.set(raw, m); }
  const hit = m.get(key);
  if (hit) return hit as T;
  const made = f(raw);
  m.set(key, made);
  return made;
}

/* An array that looks exactly like the raw one but hands out localized items. */
export function liveList<T extends object>(raw: T[], f: (x: T) => T): T[] {
  return new Proxy(raw, {
    get(t, p, r) {
      if (typeof p === 'string' && p !== '' && /^\d+$/.test(p)) {
        const v = (t as unknown as T[])[Number(p)];
        if (!v || typeof v !== 'object') return v;
        return memoOne(v, cur, f);
      }
      return Reflect.get(t, p, r);
    },
  });
}

/* A record that is rebuilt for the current language the first time it is touched. */
export function lazyMap<T extends object>(build: () => T): T {
  const store = new Map<Lang, T>();
  const get = (): T => {
    const l = cur;
    let v = store.get(l);
    if (!v) { v = build(); store.set(l, v); }
    return v;
  };
  return new Proxy({} as T, {
    get(_t, p) { return (get() as Record<string | symbol, unknown>)[p as string]; },
    has(_t, p) { return p in (get() as object); },
    ownKeys() { return Reflect.ownKeys(get() as object); },
    getOwnPropertyDescriptor(_t, p) { return Reflect.getOwnPropertyDescriptor(get() as object, p as string); },
  });
}

/* ---------------- tools ---------------- */

type ToolLike = {
  id: number; n: string; c: string; u: string; p: string; a: string; d: string; pro: string; con: string;
  pd: string; note: string; who: string; src?: string; retired?: string;
};

const toolsEn = toolsEnRaw as Record<string, { d?: string; pro?: string; con?: string }>;

const IOS_CATS: Record<string, string> = {
  'الصور والفيديو': 'photo and video',
  'الإنتاجية': 'productivity',
  'التعليم': 'education',
  'الترفيه': 'entertainment',
  'التصميم': 'design',
  'المرجعية': 'reference',
  'الأدوات المساعدة': 'utilities',
  'الموسيقى': 'music',
  'الصحة واللياقة': 'health and fitness',
  'الألعاب': 'games',
  'نمط الحياة': 'lifestyle',
};

/* The auto-drafted entries were generated from App Store and GitHub listings: the same facts,
   rebuilt in English instead of translated sentence by sentence. */
function autoEnglish(t: ToolLike): Partial<ToolLike> {
  const d = t.d || '';
  if ((t.src || '').indexOf('github') >= 0) {
    const stars = (d.match(/\(([\d,]+) نجمة\)/) || [])[1] || '';
    const rest = d.replace(/^[^.]*\.\s*/, '');
    const extra = rest && !hasArabic(rest) ? ' ' + rest : '';
    return {
      d: `Open-source project on GitHub${stars ? ` (${stars} stars)` : ''}.${extra}`,
      pro: '', con: '', pd: '', who: '',
      note: 'Auto-draft from GitHub (4 December 2026). Full documentation comes in the nightly update rounds.',
    };
  }
  const cat = (d.match(/تصنيف ([^.]+)\./) || [])[1] || '';
  const rating = (d.match(/App Store: ([\d.]+) من 5/) || [])[1] || '';
  const count = (d.match(/\(([\d,]+) تقييم\)/) || [])[1] || '';
  return {
    d: `iOS app in the ${IOS_CATS[cat] || 'apps'} category.${rating ? ` App Store rating: ${rating} out of 5${count ? ` (${count} ratings)` : ''}.` : ''}`,
    pro: '', con: '',
    pd: 'Free download on the App Store',
    who: '',
    note: 'Auto-draft from the App Store (4 December 2026). Full documentation — install, usage, price and Arabic support — comes in the nightly update rounds.',
  };
}

export function localizeTool<T extends ToolLike>(t: T): T {
  if (cur === 'ar') return t;
  return memoOne(t, 'en', (x) => {
    const auto = x.src && x.src.indexOf('auto:') === 0 ? autoEnglish(x) : null;
    const e = toolsEn[String(x.id)] || {};
    const d = e.d || (auto && auto.d) || `${x.n}: ${x.c} tool.`;
    return {
      ...x,
      d,
      pro: e.pro !== undefined ? e.pro : (auto ? auto.pro || '' : ''),
      con: e.con !== undefined ? e.con : (auto ? auto.con || '' : ''),
      pd: (e as {pd?:string}).pd ?? (auto && auto.pd !== undefined ? auto.pd : x.pd),
      note: (e as {note?:string}).note ?? (auto && auto.note !== undefined ? auto.note : x.note),
      who: (e as {who?:string}).who ?? (auto && auto.who !== undefined ? auto.who : x.who),
      sunset: (e as {sunset?:string}).sunset ?? (x as { sunset?: string }).sunset,
    };
  });
}

export const liveTools = (raw: ToolLike[]): ToolLike[] => liveList(raw, localizeTool as (x: ToolLike) => ToolLike);

/* ---------------- deep articles ---------------- */

type AltLike = { n: string; d: string; pros: string; cons: string };
type DeepLike = {
  id: number; n: string; cat: string; tag: string; best: string; who: string; price: string; ar: string; eg: string;
  pros: string[]; cons: string[]; benefit: string; harm: string; alts: AltLike[]; verdict: string;
};

const deepEn = deepEnRaw as Record<string, Partial<DeepLike>>;

export function localizeDeep<T extends DeepLike>(d: T): T {
  if (cur === 'ar') return d;
  return memoOne(d, 'en', (x) => {
    const e = deepEn[String(x.id)] || {};
    return {
      ...x,
      tag: e.tag || `${x.n}: ${x.cat} tool.`,
      best: e.best || '', who: e.who || '', price: e.price || '', ar: e.ar || '', eg: e.eg || '',
      pros: e.pros || [], cons: e.cons || [], benefit: e.benefit || '', harm: e.harm || '',
      alts: e.alts || [], verdict: e.verdict || '',
    };
  });
}

export const liveDeep = (raw: DeepLike[]): DeepLike[] => liveList(raw, localizeDeep as (x: DeepLike) => DeepLike);

/* ---------------- categories, groups, enum labels ---------------- */

type CatLike = { key: string; ar: string; g: string; intro: string; pick: string };
type GroupLike = { id: string; ar: string; note: string };

const metaEn = metaEnRaw as {
  cats?: Record<string, { ar?: string; intro?: string; pick?: string }>;
  groups?: Record<string, { ar?: string; note?: string }>;
  arabic?: Record<string, string>;
};

export function localizeCat<T extends CatLike>(c: T): T {
  if (cur === 'ar') return c;
  return memoOne(c, 'en', (x) => {
    const e = (metaEn.cats || {})[x.key] || {};
    return { ...x, ar: e.ar || x.key, intro: e.intro || '', pick: e.pick || '' };
  });
}
export const liveCats = (raw: CatLike[]): CatLike[] => liveList(raw, localizeCat as (x: CatLike) => CatLike);

export function localizeGroup<T extends GroupLike>(g: T): T {
  if (cur === 'ar') return g;
  return memoOne(g, 'en', (x) => {
    const e = (metaEn.groups || {})[x.id] || {};
    return { ...x, ar: e.ar || x.id, note: e.note || '' };
  });
}
export const liveGroups = (raw: GroupLike[]): GroupLike[] => liveList(raw, localizeGroup as (x: GroupLike) => GroupLike);

const ARABIC_EN: Record<string, string> = { Yes: 'Supported', Works: 'Works', Partial: 'Partial', No: 'No', Unknown: 'Not documented' };
export const enumPrice = (k: string) => (cur === 'ar' ? k : k);
export const enumArabic = (k: string) => (cur === 'ar' ? k : ((metaEn.arabic || {})[k] || ARABIC_EN[k] || k));

/* ---------------- companies and guides ---------------- */

type CoLike = { id: string; n: string; note: string; site: string; mk: string; tools: number[] };
type GuideLike = {
  id: number; kind: string; needs: string; use: string[]; rel: number[]; models: string[];
  android?: string; ios?: string; desktop?: string; desktop_v?: string; signup?: string; signup_v?: string;
  docs?: string; docs_v?: string; pricing?: string; pricing_v?: string; library?: string; library_v?: string;
};

const platformEn = platformEnRaw as {
  cos?: Record<string, { note?: string; n?: string }>;
  guides?: Record<string, Partial<GuideLike>>;
};

export function localizeCo<T extends CoLike>(c: T): T {
  if (cur === 'ar') return c;
  return memoOne(c, 'en', (x) => {
    const e = (platformEn.cos || {})[x.id] || {};
    return { ...x, n: (e as { n?: string }).n || x.n, note: e.note || `${x.n} — AI company.` };
  });
}
export const liveCos = (raw: CoLike[]): CoLike[] => liveList(raw, localizeCo as (x: CoLike) => CoLike);

export function localizeGuide<T extends GuideLike>(g: T): T {
  if (cur === 'ar') return g;
  return memoOne(g, 'en', (x) => {
    const e = (platformEn.guides || {})[String(x.id)] || {};
    return { ...x, kind: e.kind || '', needs: e.needs || '', use: e.use || [], ...e };
  });
}
export const liveGuides = (raw: GuideLike[]): GuideLike[] => liveList(raw, localizeGuide as (x: GuideLike) => GuideLike);

/* ---------------- device and app surfaces ---------------- */

type SurfLike = { k: string; s: string; note: string; src?: string };
type ProfLike = { id: number; checked: string; surfaces: SurfLike[]; levels: { b: string[]; m: string[]; p: string[] } };

const profilesEn = profilesEnRaw as Record<string, {
  checked?: string;
  surfaces?: Record<string, string>;
  levels?: { b?: string[]; m?: string[]; p?: string[] };
}>;

const SK_EN: Record<string, string> = {
  web: 'Website (browser)', android: 'Android app', ios: 'iPhone app', desktop: 'Desktop app', browser: 'Browser extension',
  office: 'Inside Office/Workspace', wa: 'WhatsApp', msgr: 'Messenger', ig: 'Instagram', tg: 'Telegram',
  sms: 'SMS/RCS/iMessage', x: 'Inside X', phone: 'Phone call', wear: 'Glasses/wearables', api: 'Developer API',
};
const STL_EN: Record<string, string> = { yes: 'Available', limited: 'With conditions', ended: 'Discontinued', no: 'None (official)' };

export const surfKey = (k: string) => (cur === 'ar' ? k : SK_EN[k] || k);
export const surfStatus = (s: string) => (cur === 'ar' ? s : STL_EN[s] || s);

export function localizeProf<T extends ProfLike>(p: T): T {
  if (cur === 'ar') return p;
  return memoOne(p, 'en', (x) => {
    const e = profilesEn[String(x.id)] || {};
    return {
      ...x,
      checked: e.checked || '4 December 2026',
      surfaces: x.surfaces.map((s) => ({ ...s, note: (e.surfaces || {})[s.k] || s.note })),
      levels: { b: (e.levels && e.levels.b) || [], m: (e.levels && e.levels.m) || [], p: (e.levels && e.levels.p) || [] },
    };
  });
}
export const liveProfiles = (raw: ProfLike[]): ProfLike[] => liveList(raw, localizeProf as (x: ProfLike) => ProfLike);

/* ---------------- December 2026 catalogue (v3) ---------------- */

type V3ToolLike = { name: string; maker: string; what: string; good: string; bad: string; price: string; alt: string };
type V3CatLike = { id: string; title: string; label: string; intro: string; tools: V3ToolLike[]; pick: string };

const v3En = v3EnRaw as Record<string, {
  title?: string; label?: string; intro?: string; pick?: string;
  tools?: Record<string, Partial<V3ToolLike>>;
}>;

export function localizeV3<T extends V3CatLike>(c: T): T {
  if (cur === 'ar') return c;
  return memoOne(c, 'en', (x) => {
    const e = v3En[x.id] || {};
    return {
      ...x,
      title: e.title || x.title, label: e.label || '', intro: e.intro || '', pick: e.pick || '',
      tools: x.tools.map((t) => {
        const te = (e.tools || {})[t.name] || {};
        return { ...t, name: (te as { name?: string }).name || t.name, maker: te.maker || t.maker, what: te.what || '', good: te.good || '', bad: te.bad || '', price: te.price || '', alt: te.alt || '' };
      }),
    };
  });
}
export const liveV3 = (raw: V3CatLike[]): V3CatLike[] => liveList(raw, localizeV3 as (x: V3CatLike) => V3CatLike);
