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
import { doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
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
  | 'logoInk' | 'logo1' | 'logo2' | 'logo3' | 'logo4'
  // Control-level tokens: every picker, dropdown, menu and dialog reads these, so the owner can
  // style the things people actually click with the same depth as the page itself.
  | 'ctlSurface' | 'ctlLine' | 'ctlText' | 'ctlHover' | 'ctlSelected' | 'ctlMark' | 'ctlBackdrop'
  // Area tokens: one surface at a time, so the header can differ from the cards without
  // repainting the whole site to get there.
  | 'headerBg' | 'railBg' | 'cardBg' | 'fieldBg'
  // The undo toast: its own surface, ink and edge, so the owner can colour it without
  // repainting anything else. The shipped values are the gold the owner picked.
  | 'undoBg' | 'undoFg' | 'undoEdge'
  // The card's own buttons wear the toast's two colours and invert on press, so the three
  // actions on every card read as one family with the toast the owner already approved.
  | 'tactBg' | 'tactFg' | 'tactEdge';

// A token is a family+shade pair, or a free hex the owner types, or (for the logo
// tiles) a promise to follow the logo ink so it flips with the theme.
export type TokenSpec = { labelAr: string; labelEn: string; family: Family; shade: Shade; hex?: string; followInk?: boolean };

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
  logoInk: { family: 'black', shade: '900', labelAr: 'لون كلمة الشعار', labelEn: 'Wordmark ink' },
  // The mark is four tiles and every one of them is the owner's colour. The three ink
  // tiles follow the logo ink until he picks a colour for one of them, so the mark keeps
  // flipping with the light and dark themes until he takes over.
  logo1: { family: 'black', shade: '900', followInk: true, labelAr: 'المربع الأول', labelEn: 'Tile one' },
  logo2: { family: 'black', shade: '900', followInk: true, labelAr: 'المربع الثاني', labelEn: 'Tile two' },
  logo3: { family: 'black', shade: '900', followInk: true, labelAr: 'المربع الثالث', labelEn: 'Tile three' },
  // The fourth tile is the site's own green, not a red of its own: the mark carries the same
  // brand colour as everything else (owner's call, Dec 2026).
  logo4: { family: 'green', shade: '800', labelAr: 'المربع الرابع', labelEn: 'Tile four' },
  headerBg: { family: 'white', shade: '50', labelAr: 'خلفية الهيدر', labelEn: 'Header surface' },
  railBg: { family: 'white', shade: '50', labelAr: 'خلفية القايمة الجانبية', labelEn: 'Sidebar surface' },
  cardBg: { family: 'white', shade: '50', labelAr: 'خلفية البطاقات واللوحات', labelEn: 'Card surface' },
  fieldBg: { family: 'white', shade: '50', labelAr: 'خلفية حقول الكتابة', labelEn: 'Field surface' },
  ctlSurface: { family: 'white', shade: '50', labelAr: 'خلفية القوايم', labelEn: 'Menu surface' },
  ctlLine: { family: 'grey', shade: '300', labelAr: 'حدود القوايم', labelEn: 'Menu border' },
  ctlText: { family: 'black', shade: '900', labelAr: 'نص القوايم', labelEn: 'Menu text' },
  ctlHover: { family: 'grey', shade: '100', labelAr: 'خلفية الاختيار', labelEn: 'Item hover' },
  ctlSelected: { family: 'yellow', shade: '100', labelAr: 'العنصر المختار', labelEn: 'Selected item' },
  ctlMark: { family: 'green', shade: '800', labelAr: 'السهم والعلامة', labelEn: 'Arrow and check' },
  ctlBackdrop: { family: 'black', shade: '900', labelAr: 'خلفية المودال', labelEn: 'Dialog backdrop' },
  // The toast's shipped gold, exactly as the owner approved it. Kept as free hex values so the
  // site's own default is the colour he chose and not the nearest shade in a scale.
  undoBg: { family: 'brown', shade: '100', hex: '#F6ECD3', labelAr: 'خلفية شريط التراجع', labelEn: 'Undo toast surface' },
  undoFg: { family: 'brown', shade: '900', hex: '#3B2A1F', labelAr: 'نص شريط التراجع', labelEn: 'Undo toast text' },
  undoEdge: { family: 'brown', shade: '200', hex: '#E2CE9C', labelAr: 'حدود شريط التراجع', labelEn: 'Undo toast edge' },
  // The card buttons start as the toast's dark brown surface with its beige as the label, and
  // swap the two when pressed.
  tactBg: { family: 'brown', shade: '100', hex: '#F6ECD3', labelAr: 'خلفية أزرار البطاقة', labelEn: 'Card button surface' },
  tactFg: { family: 'brown', shade: '900', hex: '#3B2A1F', labelAr: 'نص أزرار البطاقة', labelEn: 'Card button label' },
  tactEdge: { family: 'brown', shade: '200', hex: '#E2CE9C', labelAr: 'حدود أزرار البطاقة', labelEn: 'Card button edge' },
};

// Type faces and motion, named in the owner's terms. Every choice resolves to a
// real stack or curve, so the page never falls back to something he did not pick.
export const FONT_STACKS = [
  { labelAr: 'الافتراضي', labelEn: 'Default', text: "'IBM Plex Sans Arabic', 'Segoe UI', system-ui, -apple-system, sans-serif", head: "'Noto Kufi Arabic', 'IBM Plex Sans Arabic', 'Segoe UI', system-ui, sans-serif" },
  { labelAr: 'خط النظام', labelEn: 'System', text: "system-ui, -apple-system, 'Segoe UI', sans-serif", head: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { labelAr: 'نسخ (أهدى)', labelEn: 'Naskh (quieter)', text: "'Noto Naskh Arabic', 'Times New Roman', serif", head: "'Noto Naskh Arabic', 'Times New Roman', serif" },
  { labelAr: 'عريض وواضح', labelEn: 'Bold and clear', text: "'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', sans-serif", head: "'Cairo', 'Noto Kufi Arabic', 'Segoe UI', sans-serif" },
];
export const EASES = [
  { labelAr: 'هادية', labelEn: 'Calm', v: 'cubic-bezier(.2,.7,.3,1)' },
  { labelAr: 'طبيعية', labelEn: 'Natural', v: 'cubic-bezier(.4,0,.2,1)' },
  { labelAr: 'سريعة الأول', labelEn: 'Quick start', v: 'cubic-bezier(.1,.9,.2,1)' },
];
export const LEVELS = [
  { labelAr: 'خفيفة', labelEn: 'Subtle', m: 0.6 },
  { labelAr: 'عادية', labelEn: 'Normal', m: 1 },
  { labelAr: 'حيوية', labelEn: 'Lively', m: 1.45 },
];

// What one page may change about the site's own shape. Everything else is shared.
export type PageKnob = 'container' | 'density' | 'radius' | 'shadow' | 'headScale' | 'fontText' | 'fontHead';
export const PAGE_KNOBS: PageKnob[] = ['container', 'density', 'radius', 'shadow', 'headScale', 'fontText', 'fontHead'];
// The pages the owner can style on their own. One list, used by the panel and by the
// engine's route mapping, so the two cannot drift apart.
export const PAGE_IDS = ['home', 'search', 'explore', 'surfaces', 'companies', 'tree', 'compare', 'mine', 'models', 'guide', 'news', 'sources', 'about', 'settings', 'account'] as const;
export type PageId = (typeof PAGE_IDS)[number];
export type PageOverrides = Record<string, Partial<Record<PageKnob, number>>>;
// A page may also carry its own colours: the same tokens, set for that page only.
export type PageTokens = Record<string, Partial<Record<TokenKey, TokenSpec>>>;
// Per-role type. Sizes are percentages of the shipped value (100 is the site as it is);
// weights and tracking are 0 until the owner sets them, which is why the stylesheet can
// stay completely inert at rest.
export type Shape = { undoRadius: number; undoSize: number; undoShadow: number; undoOpacity: number; undoFont: number; pages: PageOverrides; ctlLine: number; fieldLine: number; fieldRadius: number; btnH: number; fieldH: number; cardShadow: number; ctlShadow: number; cardRadius: number; cardLine: number; typeBody: number; typeSmall: number; typeLabel: number; typeButton: number; typeBadge: number; wBody: number; wSmall: number; wLabel: number; wHead: number; wButton: number; wBadge: number; trackHead: number; trackLabel: number; trackBadge: number; spacePage: number; spaceCard: number; spaceRow: number; spaceSection: number; spaceInner: number; pageTokens: PageTokens; radius: number; scale: number; density: number; controlRadius: number; container: number; shadow: number; lineW: number; lineHeight: number; rail: number; mark: number; header: number; favicon: boolean; motion: number; ease: number; level: number; surfaces: boolean; fontText: number; fontHead: number; headScale: number; order: string; hidden: string };
export type Theme = { tokens: Record<TokenKey, TokenSpec>; shape: Shape };

export const DEFAULT_SHAPE: Shape = { undoRadius: 14, undoSize: 13, undoShadow: 1, undoOpacity: 100, undoFont: 0, ctlLine: 0, fieldLine: 0, fieldRadius: 0, btnH: 0, fieldH: 0, cardShadow: 0, ctlShadow: 0, cardRadius: 0, cardLine: 0, typeBody: 100, typeSmall: 100, typeLabel: 100, typeButton: 100, typeBadge: 100, wBody: 0, wSmall: 0, wLabel: 0, wHead: 0, wButton: 0, wBadge: 0, trackHead: 0, trackLabel: 0, trackBadge: 0, spacePage: 100, spaceCard: 100, spaceRow: 100, spaceSection: 100, spaceInner: 100, radius: 14, scale: 97, density: 90, controlRadius: 10, container: 1200, shadow: 1, lineW: 1, lineHeight: 1.7, rail: 220, mark: 38, header: 56, favicon: true, motion: 160, ease: 0, level: 1, surfaces: true, fontText: 0, fontHead: 0, headScale: 100, order: 'counts,doors,defaults', hidden: '', pages: {}, pageTokens: {} };
export const DEFAULT_THEME: Theme = { tokens: DEFAULT_TOKENS, shape: DEFAULT_SHAPE };

// The tiles follow the logo ink when they are flagged for it and still sit on the plain
// ink shade. Any explicit colour, typed or picked, takes over from that moment on.
export const followsInk = (spec?: TokenSpec): boolean =>
  !!spec && !!spec.followInk && !spec.hex && spec.family === 'black' && spec.shade === '900';

export const colorOf = (spec: TokenSpec): string =>
  (typeof spec.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(spec.hex)
    ? spec.hex
    : SCALES[spec.family]?.[spec.shade] || SCALES.grey[500] || '#8A8A82');

const VAR: Record<TokenKey, string> = {
  bg: '--t-bg', surface: '--t-surface', surface2: '--t-surface2', text: '--t-text', text2: '--t-text2',
  line: '--t-line', brand: '--t-brand', brand2: '--t-brand2', brandInk: '--t-brand-ink',
  accent: '--t-accent', accentInk: '--t-accent-ink', warm: '--t-warm', warmLine: '--t-warm-line',
  ok: '--t-ok', warn: '--t-warn', danger: '--t-danger',
  logoInk: '--t-logo-ink', logo1: '--t-logo-1', logo2: '--t-logo-2', logo3: '--t-logo-3', logo4: '--t-logo-4',
  ctlSurface: '--t-ctl-surface', ctlLine: '--t-ctl-line', ctlText: '--t-ctl-text',
  ctlHover: '--t-ctl-hover', ctlSelected: '--t-ctl-selected', ctlMark: '--t-ctl-mark',
  ctlBackdrop: '--t-ctl-backdrop',
  headerBg: '--t-header-bg', railBg: '--t-rail-bg', cardBg: '--t-card-bg', fieldBg: '--t-field-bg',
  undoBg: '--pf-undo-bg', undoFg: '--pf-undo-fg', undoEdge: '--pf-undo-edge',
  tactBg: '--pf-tact-bg', tactFg: '--pf-tact-fg', tactEdge: '--pf-tact-edge',
};

// Paint the document. Called on load, and again the moment the owner changes a
// token, so the preview is instant and needs no reload.
let lastTheme: Theme | null = null;
let lastPage = '';

// The page the visitor is on is part of the theme: a page may widen, tighten or
// restyle itself without touching the rest of the site.
export function pageOf(hash: string): string {
  const path = String(hash || '').replace(/^#\/?/, '').split('?')[0].split('/')[0].trim();
  return path || 'home';
}

export function setPage(pageId: string): void {
  lastPage = pageId || 'home';
  if (lastTheme) applyTheme(lastTheme, lastPage);
}

export function applyTheme(theme: Theme, pageId?: string): void {
  const pages = theme.shape.pages || {};
  const page = pageId ?? lastPage ?? '';
  const override = (page && pages[page]) || {};
  const shape: Shape = { ...theme.shape, ...override };
  const pageTokens = (page && (theme.shape.pageTokens || {})[page]) || {};
  const t: Theme = { tokens: { ...theme.tokens, ...pageTokens }, shape };
  lastTheme = theme;
  lastPage = page;
  const root = document.documentElement;
  root.dataset.page = page;
  (Object.keys(VAR) as TokenKey[]).forEach((key) => {
    const spec = t.tokens[key];
    // A tile follows the theme's own ink only while it is still the plain ink colour, so it
    // flips with light and dark until the owner gives it a colour of its own.
    root.style.setProperty(VAR[key], followsInk(spec) ? 'var(--t-logo-ink)' : colorOf(spec));
  });
  syncFavicon(t);
  const { radius, scale, density } = t.shape;
  const controlRadius = typeof t.shape.controlRadius === 'number' ? t.shape.controlRadius : DEFAULT_SHAPE.controlRadius;
  root.style.setProperty('--t-ctl-radius', `${controlRadius}px`);
  root.style.setProperty('--t-radius', `${radius}px`);
  root.style.setProperty('--t-radius-lg', `${Math.round(radius * 1.35)}px`);
  root.style.setProperty('--t-radius-xl', `${Math.round(radius * 1.7)}px`);
  root.style.setProperty('--t-radius-pill', '999px');
  root.style.setProperty('--t-font', `${(15 * scale) / 100}px`);
  root.style.setProperty('--t-space', `${density / 100}`);
  // Spacing, one surface at a time. Each is a multiplier over the shipped value, so 100% is
  // exactly what the site looks like today and nothing has to be re-measured to stay put.
  // Type, role by role. A size is a percentage of what the role already is; a weight or a
  // tracking is an absolute the owner chose. Each one also raises a data flag, and the
  // stylesheet only speaks for a role that has been touched, so the site at rest is untouched.
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const ROLE_VARS: [string, string][] = [
    ['body', 'typeBody'], ['small', 'typeSmall'], ['label', 'typeLabel'], ['button', 'typeButton'], ['badge', 'typeBadge'],
  ];
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  for (const [role, key] of ROLE_VARS) {
    const pct = num((t.shape as any)[key], 100);
    root.style.setProperty(`--t-type-${role}`, String(pct / 100));
    if (pct !== 100) root.dataset[`type${cap(role)}`] = '1';
    else delete root.dataset[`type${cap(role)}`];
  }
  for (const role of ['body', 'small', 'label', 'head', 'button', 'badge']) {
    const w = num((t.shape as any)[`w${cap(role)}`], 0);
    if (w > 0) { root.style.setProperty(`--t-w-${role}`, String(w)); root.dataset[`w${cap(role)}`] = '1'; }
    else { root.style.removeProperty(`--t-w-${role}`); delete root.dataset[`w${cap(role)}`]; }
    const tr = num((t.shape as any)[`track${cap(role)}`], 0);
    if (tr !== 0) { root.style.setProperty(`--t-track-${role}`, `${tr / 100}em`); root.dataset[`track${cap(role)}`] = '1'; }
    else { root.style.removeProperty(`--t-track-${role}`); delete root.dataset[`track${cap(role)}`]; }
  }
  // How tall the two things people press and type into are. 0 means the stylesheet decides,
  // and the floor is 44px because that is the site's own tap-target rule.
  const btnH = num((t.shape as any).btnH, 0);
  if (btnH > 0) { root.style.setProperty('--t-btn-h', `${btnH}px`); root.dataset.btnH = '1'; }
  else { root.style.removeProperty('--t-btn-h'); delete root.dataset.btnH; }
  const fieldH = num((t.shape as any).fieldH, 0);
  if (fieldH > 0) { root.style.setProperty('--t-field-h', `${fieldH}px`); root.dataset.fieldH = '1'; }
  else { root.style.removeProperty('--t-field-h'); delete root.dataset.fieldH; }
  // Borders and corners of the controls and the fields. Each is absolute, each leaves the
  // stylesheet alone at 0, and each only paints while its flag is up.
  const abs = (key: string, cssVar: string, unit: string, flag: string) => {
    const v = num((t.shape as any)[key], 0);
    if (v > 0) { root.style.setProperty(cssVar, `${v}${unit}`); root.dataset[flag] = '1'; }
    else { root.style.removeProperty(cssVar); delete root.dataset[flag]; }
  };
  abs('ctlLine', '--t-ctl-line-w', 'px', 'ctlLine');
  abs('fieldLine', '--t-field-line-w', 'px', 'fieldLine');
  abs('fieldRadius', '--t-field-radius', 'px', 'fieldRadius');
  // Elevation, one surface at a time: the cards and the controls can sit at different depths.
  // 0 leaves the stylesheet's own shadow alone.
  const depth = (n: number) => (n <= 0 ? 'none' : `0 ${Math.round(4 * n)}px ${Math.round(14 * n)}px rgba(8,21,46,${0.06 + 0.05 * n})`);
  const cardShadow = num((t.shape as any).cardShadow, 0);
  if (cardShadow > 0) { root.style.setProperty('--t-card-shadow', depth(cardShadow)); root.dataset.cardShadow = '1'; }
  else { root.style.removeProperty('--t-card-shadow'); delete root.dataset.cardShadow; }
  const ctlShadow = num((t.shape as any).ctlShadow, 0);
  if (ctlShadow > 0) { root.style.setProperty('--t-ctl-shadow', depth(ctlShadow)); root.dataset.ctlShadow = '1'; }
  else { root.style.removeProperty('--t-ctl-shadow'); delete root.dataset.ctlShadow; }
  // Borders and corners of the surfaces themselves. Both are absolute and both mean "leave it
  // as the stylesheet has it" at 0, so a theme nobody touched paints nothing new.
  const cardRadius = num((t.shape as any).cardRadius, 0);
  if (cardRadius > 0) { root.style.setProperty('--t-card-radius', `${cardRadius}px`); root.dataset.cardRadius = '1'; }
  else { root.style.removeProperty('--t-card-radius'); delete root.dataset.cardRadius; }
  const cardLine = num((t.shape as any).cardLine, 0);
  if (cardLine > 0) { root.style.setProperty('--t-card-line', `${cardLine}px`); root.dataset.cardLine = '1'; }
  else { root.style.removeProperty('--t-card-line'); delete root.dataset.cardLine; }
  root.style.setProperty('--t-space-page', String((t.shape.spacePage ?? 100) / 100));
  root.style.setProperty('--t-space-card', String((t.shape.spaceCard ?? 100) / 100));
  root.style.setProperty('--t-space-row', String((t.shape.spaceRow ?? 100) / 100));
  root.style.setProperty('--t-space-section', String((t.shape.spaceSection ?? 100) / 100));
  root.style.setProperty('--t-space-inner', String((t.shape.spaceInner ?? 100) / 100));
  // The undo toast. These are absolute values whose defaults are exactly what the site ships,
  // so a theme nobody touched paints the same gold it always did, and each control below moves
  // only the toast.
  const undoRadius = num((t.shape as any).undoRadius, DEFAULT_SHAPE.undoRadius);
  const undoSize = num((t.shape as any).undoSize, DEFAULT_SHAPE.undoSize);
  const undoShadow = num((t.shape as any).undoShadow, DEFAULT_SHAPE.undoShadow);
  const undoOpacity = num((t.shape as any).undoOpacity, DEFAULT_SHAPE.undoOpacity);
  const undoFont = FONT_STACKS[num((t.shape as any).undoFont, DEFAULT_SHAPE.undoFont)] || FONT_STACKS[0];
  root.style.setProperty('--pf-undo-radius', `${undoRadius}px`);
  root.style.setProperty('--pf-undo-size', `${undoSize}px`);
  root.style.setProperty('--pf-undo-alpha', String(Math.max(0, Math.min(1, undoOpacity / 100))));
  root.style.setProperty('--pf-undo-font', undoFont.text);
  root.style.setProperty(
    '--pf-undo-shadow',
    undoShadow <= 0 ? 'none' : `0 ${Math.round(6 * undoShadow)}px ${Math.round(20 * undoShadow)}px rgba(122, 90, 6, ${Math.min(0.5, 0.16 * undoShadow).toFixed(3)})`,
  );
  // Page width and shadow depth: two more things the owner decides, not the stylesheet.
  const container = typeof t.shape.container === 'number' ? t.shape.container : DEFAULT_SHAPE.container;
  const shadow = typeof t.shape.shadow === 'number' ? t.shape.shadow : DEFAULT_SHAPE.shadow;
  root.style.setProperty('--t-container', `${container}px`);
  const lineW = typeof t.shape.lineW === 'number' ? t.shape.lineW : DEFAULT_SHAPE.lineW;
  const lineHeight = typeof t.shape.lineHeight === 'number' ? t.shape.lineHeight : DEFAULT_SHAPE.lineHeight;
  const rail = typeof t.shape.rail === 'number' ? t.shape.rail : DEFAULT_SHAPE.rail;
  root.style.setProperty('--t-rail', `${rail}px`);
  const mark = typeof t.shape.mark === 'number' ? t.shape.mark : DEFAULT_SHAPE.mark;
  const header = typeof t.shape.header === 'number' ? t.shape.header : DEFAULT_SHAPE.header;
  root.style.setProperty('--t-mark', `${mark}px`);
  root.style.setProperty('--t-header', `${header}px`);
  root.style.setProperty('--t-line-w', `${lineW}px`);
  root.style.setProperty('--t-lh', String(lineHeight));
  root.style.setProperty('--t-shadow', shadow <= 0 ? 'none' : `0 ${Math.round(4 * shadow)}px ${Math.round(14 * shadow)}px rgba(0,0,0,${0.06 + 0.05 * shadow})`);
  // Type faces, heading size and motion: the owner's choices, painted on the root so
  // every existing rule picks them up without being rewritten.
  const pick = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const fontText = FONT_STACKS[pick(t.shape.fontText, DEFAULT_SHAPE.fontText)] || FONT_STACKS[0];
  const fontHead = FONT_STACKS[pick(t.shape.fontHead, DEFAULT_SHAPE.fontHead)] || FONT_STACKS[0];
  const headScale = pick(t.shape.headScale, DEFAULT_SHAPE.headScale);
  const motion = pick(t.shape.motion, DEFAULT_SHAPE.motion);
  const easeIdx = pick(t.shape.ease, DEFAULT_SHAPE.ease);
  const levelIdx = pick(t.shape.level, DEFAULT_SHAPE.level);
  const mult = (LEVELS[levelIdx] || LEVELS[1]).m;
  root.style.setProperty('--eai-font-text', fontText.text);
  root.style.setProperty('--t-font-head', fontHead.head);
  root.style.setProperty('--eai-font-display', fontHead.head);
  root.style.setProperty('--t-h-scale', String(headScale / 100));
  root.style.setProperty('--t-motion-ms', `${Math.max(0, Math.round(motion * mult))}ms`);
  root.style.setProperty('--t-ease', (EASES[easeIdx] || EASES[0]).v);
  root.style.setProperty('--t-move', `${Math.round(8 * mult)}px`);
  root.dataset.motion = t.shape.surfaces === false ? 'quiet' : 'full';
  root.dataset.motionLevel = String(levelIdx);
  const orderIds = String(t.shape.order ?? DEFAULT_SHAPE.order).split(',').map((x) => x.trim()).filter(Boolean);
  orderIds.forEach((id, i) => root.style.setProperty(`--t-ord-${id}`, String(i)));
  const hiddenIds = String(t.shape.hidden ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  if (hiddenIds.length) root.setAttribute('data-hide', hiddenIds.join(' '));
  else root.removeAttribute('data-hide');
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

// The mark, as a standalone SVG string. Shared by the tab icon and the static file in
// public/, so the icon in the browser tab is the same mark, in the same colours, as the
// header. A data URL is used so a colour change repaints the tab icon with no reload.
export const markSvg = (cols: string[], box = 100, inkTiles: boolean[] = [false, false, false, false]): string => {
  const t = 24, r = 7, g = 6, a = (box - (t * 2 + g)) / 2;
  const b = a + t + g;
  const rect = (x: number, y: number, c: string, follows: boolean) =>
    `<rect x="${x}" y="${y}" width="${t}" height="${t}" rx="${r}" fill="${c}"${follows ? ' class="i"' : ''}/>`;
  // The tab icon sits in the browser's own chrome, which may be dark. Tiles that follow the
  // ink flip with the system setting exactly like they do on the page; the owner's own
  // colours never flip.
  const flip = inkTiles.some(Boolean)
    ? '<style>@media (prefers-color-scheme: dark){.i{fill:#ECE5DE}}</style>'
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">` + flip +
    `<g transform="rotate(45 ${box / 2} ${box / 2})">` +
    rect(a, a, cols[0], inkTiles[0]) + rect(b, a, cols[1], inkTiles[1]) +
    rect(a, b, cols[2], inkTiles[2]) + rect(b, b, cols[3], inkTiles[3]) +
    '</g></svg>';
};

const ICON_BOX = 78; // tight box for the tab, so the mark fills the small square

export function themeMarkColors(theme: Theme): string[] {
  const ink = colorOf(theme.tokens.logoInk);
  return ([theme.tokens.logo1, theme.tokens.logo2, theme.tokens.logo3, theme.tokens.logo4] as TokenSpec[])
    .map((spec) => (followsInk(spec) ? ink : colorOf(spec)));
}

// Keep the browser tab in step with the mark. Cheap, idempotent, and silent on any failure:
// an icon is never worth breaking a page for.
function syncFavicon(theme: Theme): void {
  try {
    if (typeof document === 'undefined') return;
    // The owner can keep the tab icon out of the theme entirely and use the plain one.
    if (theme.shape.favicon === false) {
      const plain = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (plain && plain.href.startsWith('data:')) { plain.type = 'image/svg+xml'; plain.href = '/favicon.svg'; }
      return;
    }
    const tiles = [theme.tokens.logo1, theme.tokens.logo2, theme.tokens.logo3, theme.tokens.logo4];
    const svg = markSvg(themeMarkColors(theme), ICON_BOX, tiles.map(followsInk));
    const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    let link = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.href = href;
  } catch { /* ignore */ }
}

// One-click palettes. Each is a full token map built from the same eight families, so a
// preset can never introduce a colour the site does not already own.
export type Preset = { id: string; labelAr: string; labelEn: string; tokens: Record<TokenKey, TokenSpec> };

const mk = (labelAr: string, labelEn: string, family: Family, shade: Shade): TokenSpec => ({ labelAr, labelEn, family, shade });

const preset = (over: Partial<Record<TokenKey, [Family, Shade]>>): Record<TokenKey, TokenSpec> =>
  Object.keys(DEFAULT_TOKENS).reduce((acc, k) => {
    const key = k as TokenKey;
    const base = { ...DEFAULT_TOKENS[key] };
    const o = over[key];
    // A token the preset does not touch keeps its shipped colour, including the exact hex a
    // few of them ship with. Only an overridden token drops the hex, so the chosen shade wins.
    if (!o) { acc[key] = base; return acc; }
    delete base.hex;
    acc[key] = { ...base, family: o[0], shade: o[1], followInk: base.followInk && o[0] === 'black' && o[1] === '900' };
    return acc;
  }, {} as Record<TokenKey, TokenSpec>);

export const PRESETS: Preset[] = [
  { id: 'default', labelAr: 'الافتراضي', labelEn: 'Default', tokens: preset({}) },
  { id: 'navy', labelAr: 'نيلي', labelEn: 'Navy', tokens: preset({ brand: ['blue', '700'], brand2: ['blue', '900'], warm: ['blue', '50'], warmLine: ['blue', '100'], accent: ['yellow', '400'], logo4: ['blue', '700'] }) },
  { id: 'warm', labelAr: 'دافئ', labelEn: 'Warm', tokens: preset({ brand: ['brown', '700'], brand2: ['brown', '900'], bg: ['brown', '50'], surface: ['white', '100'], warm: ['brown', '100'], warmLine: ['brown', '200'], logo4: ['brown', '800'] }) },
  { id: 'ink', labelAr: 'حبر', labelEn: 'Ink', tokens: preset({ brand: ['black', '900'], brand2: ['black', '950'], brandInk: ['white', '50'], accent: ['grey', '300'], logo4: ['black', '900'] }) },
];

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

// What is on screen right now. The editor starts from this, not from storage: per-page
// colours are applied the moment they are picked, so an editor that reloaded from storage
// would show an empty page while the live page still carried its colour.
export function currentTheme(): Theme {
  return lastTheme ? mergeWithDefault(lastTheme) : readLocalTheme();
}

export function mergeWithDefault(theme: Theme): Theme {
  return {
    // Per token, not per map: a theme saved before a token existed, or before it grew a
    // flag such as followInk, keeps the default for anything it does not carry.
    tokens: Object.keys(DEFAULT_TOKENS).reduce((acc, k) => {
      const key = k as TokenKey;
      const saved = (theme.tokens || {})[key];
      acc[key] = saved ? { ...DEFAULT_TOKENS[key], ...saved } : { ...DEFAULT_TOKENS[key] };
      return acc;
    }, {} as Record<TokenKey, TokenSpec>),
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
  // Firestore rejects undefined field values, and a token carries whichever of
  // family/shade/hex applies. Round-tripping through JSON drops the empty ones so a
  // save never fails on a token that simply has no hex (or no family).
  const payload = JSON.parse(JSON.stringify({ tokens: theme.tokens, shape: theme.shape }));
  // A write that only reached the device's cache can sit unresolved while the device is
  // offline, and resolves like a real one when the cache accepts it. So the save is only
  // called done when the server itself answers, within a few seconds. Otherwise the owner
  // is told the truth: it is on this device, not on the site yet.
  const notLive = () => Object.assign(new Error('not on the server yet'), { code: 'theme-not-on-server' });
  const live = (async () => {
    await setDoc(doc(db, 'meta', 'theme'), payload);
    await getDocFromServer(doc(db, 'meta', 'theme'));
    return 'live';
  })();
  const timeout = new Promise((_, reject) => setTimeout(() => reject(notLive()), 6000));
  try {
    await Promise.race([live, timeout]);
  } catch (e) {
    live.catch(() => undefined);
    // A refusal is not a missing connection. Rules, a quota or a bad payload come back with
    // their own code, and telling the owner "no connection" would be a wrong sentence, so the
    // code is kept and the editor picks the message that matches it.
    const code = String((e as { code?: string } | null)?.code || '');
    if (/permission-denied|unauthenticated|invalid-argument|failed-precondition|resource-exhausted/.test(code)) {
      throw Object.assign(new Error('the server refused the write'), { code });
    }
    throw notLive();
  }
}
