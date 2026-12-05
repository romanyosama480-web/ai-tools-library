// ---------------------------------------------------------------------------
// Theme engine: eight colour families, full shade scales, semantic tokens.
//
// Every colour the interface uses is a token here, and every token is a
// family+shade pair (or a free hex the owner types). Nothing in the UI is
// allowed to hardcode a colour: components read var(--t-*), the owner rewrites
// the tokens from Admin, and the whole site follows.
//
// Families, in the owner's words: black, white, grey, brown, red, blue, green,
// and yellow as the small accent. The default theme uses all eight in
// proportion: neutrals carry the page, dark blue carries the brand, brown warms
// the quiet surfaces, yellow is the accent, red and green are status only.
// ---------------------------------------------------------------------------
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firebaseReady } from '../firebase';
import { appConfig } from '../config/appConfig';

export type Family = 'black' | 'white' | 'grey' | 'brown' | 'red' | 'blue' | 'green' | 'yellow';
export type Shade = '50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950';

// One scale per family. 50 is the lightest wash, 950 the deepest. The owner can
// pick any step for any token, so nothing is locked to a single hue.
export const SCALES: Record<Family, Partial<Record<Shade, string>>> = {
  black: { 50: '#F6F6F4', 100: '#E8E8E4', 200: '#CFCFC9', 300: '#A8A8A1', 400: '#81817B', 500: '#5A5A55', 600: '#42423E', 700: '#2A2A27', 800: '#1E1E1D', 900: '#111113', 950: '#08080A' },
  white: { 50: '#FFFFFF', 100: '#FDFDFB', 200: '#F7F7F3', 300: '#EFEFEA', 400: '#E9E9E3', 500: '#E2E2DB', 600: '#D5D5CE', 700: '#C9C9C1', 800: '#BCBCB4', 900: '#AFAFA7', 950: '#A2A29A' },
  grey: { 50: '#F7F7F5', 100: '#EFEFEC', 200: '#E2E2DD', 300: '#C9C9C2', 400: '#A9A9A1', 500: '#8A8A82', 600: '#6B6B64', 700: '#4A4A45', 800: '#33332F', 900: '#22221F', 950: '#22221F' },
  brown: { 50: '#F7F2EA', 100: '#EFE4D4', 200: '#E2D0B8', 300: '#CBB093', 400: '#AC8D6E', 500: '#8C6A48', 600: '#75583C', 700: '#5E4530', 800: '#47331F', 900: '#3A2A1C', 950: '#3A2A1C' },
  red: { 50: '#FBEDEA', 100: '#F6DAD4', 200: '#EDB9AE', 300: '#DE8C7C', 400: '#C86656', 500: '#B3402F', 600: '#962F22', 700: '#7A2418', 800: '#5C1C14', 900: '#42130E', 950: '#42130E' },
  blue: { 50: '#EDF1F8', 100: '#DCE4F2', 200: '#C0CDE6', 300: '#8FA3C8', 400: '#5C769F', 500: '#2E4A7D', 600: '#243C68', 700: '#1E3358', 800: '#162744', 900: '#12203A', 950: '#0A1526' },
  green: { 50: '#EDF4EF', 100: '#DAE8DE', 200: '#B7D2C0', 300: '#87B295', 400: '#5B8E70', 500: '#2F6B4A', 600: '#275A3E', 700: '#1F4A33', 800: '#173A28', 900: '#12301F', 950: '#12301F' },
  yellow: { 50: '#FEFAE6', 100: '#FCF2B8', 200: '#F9E674', 300: '#F5D83A', 400: '#EFC81A', 500: '#E4B400', 600: '#C09500', 700: '#997500', 800: '#705600', 900: '#4C3A00', 950: '#4C3A00' },
};

export const FAMILIES: Family[] = ['black', 'white', 'grey', 'brown', 'red', 'blue', 'green', 'yellow'];

export type TokenKey =
  | 'bg' | 'surface' | 'surface2' | 'text' | 'text2' | 'line'
  | 'brand' | 'brand2' | 'brandInk' | 'accent' | 'accentInk'
  | 'warm' | 'warmLine' | 'ok' | 'warn' | 'danger'
  | 'logoInk' | 'logoMark'
  // Control-level tokens: every picker, dropdown, menu and dialog reads these, so the owner can
  // style the things people actually click with the same depth as the page itself.
  | 'ctlSurface' | 'ctlLine' | 'ctlText' | 'ctlHover' | 'ctlSelected' | 'ctlMark' | 'ctlBackdrop';

export type TokenSpec = { labelAr: string; labelEn: string; family: Family; shade: Shade };

// The default theme. Proportions: neutrals (white, grey, black) carry the page;
// dark blue carries the brand; brown warms the quiet surfaces; yellow is the
// small accent; red and green are status only.
export const DEFAULT_TOKENS: Record<TokenKey, TokenSpec> = {
  bg: { family: 'grey', shade: '50', labelAr: 'خلفية الصفحة', labelEn: 'Page background' },
  surface: { family: 'white', shade: '50', labelAr: 'خلفية الكروت', labelEn: 'Card surface' },
  surface2: { family: 'grey', shade: '100', labelAr: 'خلفية هادية', labelEn: 'Quiet surface' },
  text: { family: 'black', shade: '900', labelAr: 'لون النص', labelEn: 'Text' },
  text2: { family: 'grey', shade: '600', labelAr: 'نص ثانوي', labelEn: 'Muted text' },
  line: { family: 'grey', shade: '200', labelAr: 'الحدود والخطوط', labelEn: 'Borders' },
  brand: { family: 'green', shade: '800', labelAr: 'اللون الأساسي', labelEn: 'Brand' },
  brand2: { family: 'black', shade: '900', labelAr: 'الأساسي الغامق', labelEn: 'Brand deep' },
  brandInk: { family: 'white', shade: '50', labelAr: 'نص على الأساسي', labelEn: 'Text on brand' },
  accent: { family: 'yellow', shade: '400', labelAr: 'لون التمييز', labelEn: 'Accent' },
  accentInk: { family: 'black', shade: '900', labelAr: 'نص على التمييز', labelEn: 'Text on accent' },
  warm: { family: 'grey', shade: '100', labelAr: 'دفء الخلفية', labelEn: 'Warm wash' },
  warmLine: { family: 'grey', shade: '200', labelAr: 'خط دافئ', labelEn: 'Warm line' },
  ok: { family: 'green', shade: '700', labelAr: 'نجاح', labelEn: 'Success' },
  warn: { family: 'yellow', shade: '700', labelAr: 'تحذير', labelEn: 'Warning' },
  danger: { family: 'red', shade: '800', labelAr: 'خطأ', labelEn: 'Danger' },
  logoInk: { family: 'black', shade: '900', labelAr: 'لون الشعار', labelEn: 'Logo ink' },
  logoMark: { family: 'red', shade: '800', labelAr: 'علامة الشعار', labelEn: 'Logo mark' },
  ctlSurface: { family: 'white', shade: '50', labelAr: 'خلفية القوايم', labelEn: 'Menu surface' },
  ctlLine: { family: 'grey', shade: '300', labelAr: 'حدود القوايم', labelEn: 'Menu border' },
  ctlText: { family: 'black', shade: '900', labelAr: 'نص القوايم', labelEn: 'Menu text' },
  ctlHover: { family: 'grey', shade: '100', labelAr: 'خلفية الاختيار', labelEn: 'Item hover' },
  ctlSelected: { family: 'yellow', shade: '100', labelAr: 'العنصر المختار', labelEn: 'Selected item' },
  ctlMark: { family: 'green', shade: '800', labelAr: 'السهم والعلامة', labelEn: 'Arrow and check' },
  ctlBackdrop: { family: 'black', shade: '900', labelAr: 'خلفية المودال', labelEn: 'Dialog backdrop' },
};

export type Shape = { radius: number; scale: number; density: number; controlRadius: number };
export type Theme = { tokens: Record<TokenKey, TokenSpec>; shape: Shape };

export const DEFAULT_SHAPE: Shape = { radius: 14, scale: 97, density: 90, controlRadius: 10 };
export const DEFAULT_THEME: Theme = { tokens: DEFAULT_TOKENS, shape: DEFAULT_SHAPE };

export const colorOf = (spec: TokenSpec): string =>
  SCALES[spec.family]?.[spec.shade] || SCALES.grey[500] || '#8A8A82';

const VAR: Record<TokenKey, string> = {
  bg: '--t-bg', surface: '--t-surface', surface2: '--t-surface2', text: '--t-text', text2: '--t-text2',
  line: '--t-line', brand: '--t-brand', brand2: '--t-brand2', brandInk: '--t-brand-ink',
  accent: '--t-accent', accentInk: '--t-accent-ink', warm: '--t-warm', warmLine: '--t-warm-line',
  ok: '--t-ok', warn: '--t-warn', danger: '--t-danger',
  logoInk: '--t-logo-ink', logoMark: '--t-logo-mark',
  ctlSurface: '--t-ctl-surface', ctlLine: '--t-ctl-line', ctlText: '--t-ctl-text',
  ctlHover: '--t-ctl-hover', ctlSelected: '--t-ctl-selected', ctlMark: '--t-ctl-mark',
  ctlBackdrop: '--t-ctl-backdrop',
};

// Paint the document. Called on load, and again the moment the owner changes a
// token, so the preview is instant and needs no reload.
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  (Object.keys(VAR) as TokenKey[]).forEach((key) => {
    root.style.setProperty(VAR[key], colorOf(theme.tokens[key]));
  });
  const { radius, scale, density } = theme.shape;
  const controlRadius = typeof theme.shape.controlRadius === 'number' ? theme.shape.controlRadius : DEFAULT_SHAPE.controlRadius;
  root.style.setProperty('--t-ctl-radius', `${controlRadius}px`);
  root.style.setProperty('--t-radius', `${radius}px`);
  root.style.setProperty('--t-radius-lg', `${Math.round(radius * 1.35)}px`);
  root.style.setProperty('--t-radius-xl', `${Math.round(radius * 1.7)}px`);
  root.style.setProperty('--t-radius-pill', '999px');
  root.style.setProperty('--t-font', `${(15 * scale) / 100}px`);
  root.style.setProperty('--t-space', `${density / 100}`);
}

// Keeps the old --eai-* names working while pages migrate to the --t-* names.
export function bridgeLegacy(): void {
  const root = document.documentElement;
  root.style.setProperty('--eai-navy', 'var(--t-brand)');
}

const isTheme = (v: unknown): v is Theme => {
  const t = v as Theme | null;
  return !!t && typeof t === 'object' && !!t.tokens && !!t.shape && typeof t.shape.radius === 'number';
};

const LOCAL_KEY = 'eai.theme.v1';

export function readLocalTheme(): Theme {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isTheme(parsed)) return mergeWithDefault(parsed);
    }
  } catch { /* ignore */ }
  return DEFAULT_THEME;
}

export function mergeWithDefault(theme: Theme): Theme {
  return {
    tokens: { ...DEFAULT_TOKENS, ...theme.tokens },
    shape: { ...DEFAULT_SHAPE, ...theme.shape },
  };
}

// Public read (meta/theme), so every visitor gets the owner's theme with no
// account and no extra cost beyond one document read.
export async function loadTheme(): Promise<Theme> {
  if (!appConfig.features.accountsConfigured) return readLocalTheme();
  try {
    const { db } = firebaseReady();
    const snap = await getDoc(doc(db, 'meta', 'theme'));
    if (!snap.exists()) return readLocalTheme();
    const data = snap.data();
    const theme = mergeWithDefault({ tokens: (data.tokens || {}) as Theme['tokens'], shape: (data.shape || {}) as Shape });
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(theme)); } catch { /* ignore */ }
    return theme;
  } catch {
    return readLocalTheme();
  }
}

export async function saveTheme(theme: Theme): Promise<void> {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(theme)); } catch { /* ignore */ }
  if (!appConfig.features.accountsConfigured) return;
  const { db } = firebaseReady();
  await setDoc(doc(db, 'meta', 'theme'), { tokens: theme.tokens, shape: theme.shape });
}
