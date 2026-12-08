import React, { useEffect, useState } from 'react';
import { Btn, Notice, Pick, Slider, Switch } from '../ui/kit';
import { useStore } from '../app/store';
import { LogoMark } from '../site/assets/LogoB';
import { applyTheme, colorOf, DEFAULT_TOKENS, PAGE_KNOBS, type PageKnob, DEFAULT_SHAPE, DEFAULT_THEME, FAMILIES, followsInk, mergeWithDefault, PRESETS, saveTheme, SCALES, type Family, type Shade, type Shape, type Theme, type TokenKey, FONT_STACKS, EASES, LEVELS, PAGE_IDS, type TokenSpec, currentTheme } from '../theme/engine';

const SHADES: Shade[] = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];

const FAMILY_AR: Record<Family, string> = {
  black: 'أسود', white: 'أبيض', grey: 'رمادي', brown: 'بني',
  red: 'أحمر', blue: 'أزرق', green: 'أخضر', yellow: 'أصفر',
};
const FAMILY_EN: Record<Family, string> = {
  black: 'Black', white: 'White', grey: 'Grey', brown: 'Brown',
  red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow',
};

const GROUPS: { ar: string; en: string; keys: TokenKey[] }[] = [
  { ar: 'الأسطح والخلفيات', en: 'Surfaces', keys: ['bg', 'surface', 'surface2', 'warm', 'warmLine'] },
  { ar: 'النص والخطوط', en: 'Text and lines', keys: ['text', 'text2', 'line'] },
  {
    ar: 'الهوية والشعار',
    en: 'Brand and logo',
    keys: ['brand', 'brand2', 'brandInk', 'logoInk', 'logo1', 'logo2', 'logo3', 'logo4'],
  },
  { ar: 'التمييز', en: 'Accent', keys: ['accent', 'accentInk'] },
  { ar: 'الحالة', en: 'Status', keys: ['ok', 'warn', 'danger'] },
  {
    ar: 'المناطق',
    en: 'Areas',
    keys: ['headerBg', 'railBg', 'cardBg', 'fieldBg'],
  },
  {
    ar: 'عناصر التحكم',
    en: 'Controls',
    keys: ['ctlSurface', 'ctlLine', 'ctlText', 'ctlHover', 'ctlSelected', 'ctlMark', 'ctlBackdrop'],
  },
  {
    ar: 'شريط التراجع وأزرار البطاقة',
    en: 'Undo toast and card buttons',
    keys: ['undoBg', 'undoFg', 'undoEdge', 'tactBg', 'tactFg', 'tactEdge'],
  },
];

// The first layer: ready-made groups. One press changes a whole area at once, for the owner
// who wants a good result without walking every token. They write the same token values the
// fine controls write, so the two layers can never disagree: a group is visible in the
// sliders and swatches the moment it is applied.
type GroupSet = { id: string; ar: string; en: string; pick: [TokenKey, Family, Shade][] };
const AREA_GROUPS: { id: string; ar: string; en: string; sets: GroupSet[] }[] = [
  {
    id: 'site', ar: 'الموقع كله', en: 'Whole site',
    sets: PRESETS.map((p) => ({ id: p.id, ar: p.labelAr, en: p.labelEn, pick: Object.entries(p.tokens).map(([k, v]) => [k as TokenKey, v.family, v.shade] as [TokenKey, Family, Shade]) })),
  },
  {
    id: 'brand', ar: 'الهوية', en: 'Brand',
    sets: [
      { id: 'forest', ar: 'أخضر غامق', en: 'Deep green', pick: [['brand', 'green', '800'], ['brand2', 'green', '900'], ['brandInk', 'white', '50'], ['accent', 'yellow', '500'], ['accentInk', 'black', '900']] },
      { id: 'navy', ar: 'كحلي', en: 'Navy', pick: [['brand', 'blue', '900'], ['brand2', 'blue', '950'], ['brandInk', 'white', '50'], ['accent', 'yellow', '400'], ['accentInk', 'black', '900']] },
      { id: 'oxblood', ar: 'نبيتي', en: 'Oxblood', pick: [['brand', 'red', '800'], ['brand2', 'red', '900'], ['brandInk', 'white', '50'], ['accent', 'yellow', '500'], ['accentInk', 'black', '900']] },
      { id: 'ink', ar: 'أسود', en: 'Ink', pick: [['brand', 'black', '900'], ['brand2', 'black', '950'], ['brandInk', 'white', '50'], ['accent', 'yellow', '500'], ['accentInk', 'black', '900']] },
    ],
  },
  {
    id: 'surfaces', ar: 'الأسطح', en: 'Surfaces',
    sets: [
      { id: 'ivory', ar: 'عاجي', en: 'Ivory', pick: [['bg', 'white', '50'], ['surface', 'white', '50'], ['surface2', 'grey', '50'], ['warm', 'brown', '50'], ['warmLine', 'brown', '100']] },
      { id: 'sand', ar: 'رملي', en: 'Sand', pick: [['bg', 'brown', '50'], ['surface', 'white', '50'], ['surface2', 'brown', '100'], ['warm', 'brown', '100'], ['warmLine', 'brown', '200']] },
      { id: 'slate', ar: 'رمادي هادي', en: 'Quiet grey', pick: [['bg', 'grey', '50'], ['surface', 'white', '50'], ['surface2', 'grey', '100'], ['warm', 'grey', '100'], ['warmLine', 'grey', '200']] },
      { id: 'warm', ar: 'دافي', en: 'Warm', pick: [['bg', 'brown', '100'], ['surface', 'brown', '50'], ['surface2', 'brown', '100'], ['warm', 'brown', '200'], ['warmLine', 'brown', '300']] },
    ],
  },
  {
    id: 'status', ar: 'الحالة', en: 'Status',
    sets: [
      { id: 'standard', ar: 'قياسي', en: 'Standard', pick: [['ok', 'green', '600'], ['warn', 'yellow', '600'], ['danger', 'red', '700']] },
      { id: 'soft', ar: 'هادي', en: 'Soft', pick: [['ok', 'green', '500'], ['warn', 'yellow', '500'], ['danger', 'red', '600']] },
      { id: 'deep', ar: 'غامق', en: 'Deep', pick: [['ok', 'green', '800'], ['warn', 'yellow', '800'], ['danger', 'red', '900']] },
    ],
  },
];

// Admin → theme. The owner picks, for any single thing on the site, any shade of
// any of the eight families, or any colour at all with the free picker. The whole
// app repaints live, and one save makes it the theme every visitor gets.
const LAYOUT_BLOCKS = [
  { id: 'counts', ar: 'ملخص الحسابات', en: 'Accounts summary' },
  { id: 'doors', ar: 'كروت الأقسام', en: 'Section cards' },
  { id: 'defaults', ar: 'إعدادات الموقع', en: 'Site settings' },
];

// Labels only; the list of pages itself comes from the engine, which is also what maps a
// route to a page, so a page can never be styled under a name the site does not have.
const PAGE_LABELS: Record<string, { ar: string; en: string }> = {
  home: { ar: 'الرئيسية', en: 'Home' },
  search: { ar: 'البحث', en: 'Search' },
  explore: { ar: 'استكشاف', en: 'Explore' },
  surfaces: { ar: 'بيشتغل فين', en: 'Where it works' },
  companies: { ar: 'الشركات', en: 'Companies' },
  tree: { ar: 'الهيكل', en: 'Tree' },
  compare: { ar: 'مقارنة', en: 'Compare' },
  mine: { ar: 'قائمتي', en: 'My list' },
  models: { ar: 'الموديلات', en: 'Models' },
  guide: { ar: 'الدليل', en: 'Guide' },
  news: { ar: 'جديد', en: 'News' },
  sources: { ar: 'المصادر', en: 'Sources' },
  about: { ar: 'عن EAI World', en: 'About' },
  settings: { ar: 'الإعدادات', en: 'Settings' },
  account: { ar: 'الحساب', en: 'Account' },
};
const PAGE_LIST = PAGE_IDS.map((id) => ({ id, ...(PAGE_LABELS[id] || { ar: id, en: id }) }));

const PAGE_KNOB_UI: { key: PageKnob; ar: string; en: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'container', ar: 'عرض الصفحة', en: 'Page width', min: 1100, max: 1720, step: 20, unit: 'px' },
  { key: 'density', ar: 'الكثافة', en: 'Density', min: 80, max: 130, step: 1, unit: '%' },
  { key: 'radius', ar: 'استدارة الحواف', en: 'Corner radius', min: 0, max: 32, step: 1, unit: 'px' },
  { key: 'shadow', ar: 'عمق الظل', en: 'Shadow depth', min: 0, max: 3, step: 1, unit: '' },
  { key: 'headScale', ar: 'حجم العناوين', en: 'Heading size', min: 85, max: 125, step: 5, unit: '%' },
  { key: 'fontText', ar: 'خط النصوص', en: 'Text face', min: 0, max: 0, step: 1, unit: '' },
  { key: 'fontHead', ar: 'خط العناوين', en: 'Heading face', min: 0, max: 0, step: 1, unit: '' },
];

export function ThemeEditor() {
  const { lang } = useStore();
  const ar = lang === 'ar';
  const [theme, setTheme] = React.useState<Theme>(() => currentTheme());
  const [active, setActive] = React.useState<TokenKey>('brand');
  const [msg, setMsg] = React.useState('');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [errDetail, setErrDetail] = React.useState('');
  const [importText, setImportText] = React.useState('');
  const [groupArea, setGroupArea] = React.useState<string>('site');
  const [pageSel, setPageSel] = React.useState<string>('home');
  const [colorTarget, setColorTarget] = React.useState<'site' | 'page'>('site');

  const label = (k: TokenKey) => (ar ? DEFAULT_THEME.tokens[k].labelAr : DEFAULT_THEME.tokens[k].labelEn);
  const spec = theme.tokens[active];

  // The editor's own history. Every change the editor makes goes through update(), so this is
  // the one place a step is recorded - swatches, groups, presets, page knobs, import and the
  // Default button included. Depth 50; saving clears it (see save()).
  const HISTORY = 50;
  const [past, setPast] = React.useState<Theme[]>([]);
  const [future, setFuture] = React.useState<Theme[]>([]);
  const update = (next: Theme) => {
    const merged = mergeWithDefault(next);
    if (JSON.stringify(merged) !== JSON.stringify(theme)) {
      setPast((p) => [...p, theme].slice(-HISTORY));
      setFuture([]);
    }
    setTheme(merged);
    applyTheme(merged);
  };
  const undo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture((f) => [theme, ...f].slice(0, HISTORY));
    setTheme(prev); applyTheme(prev);
    setMsg(ar ? 'رجعت خطوة لورا.' : 'Undone one step.');
  };
  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture(future.slice(1));
    setPast((p) => [...p, theme].slice(-HISTORY));
    setTheme(next); applyTheme(next);
    setMsg(ar ? 'رجعت خطوة لقدام.' : 'Redone one step.');
  };
  // Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z while the editor is open. Text fields keep their own undo.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [past, future, theme]);
  // A colour change goes to the site, or to the page the owner picked, never both.
  const commitToken = (nextSpec: TokenSpec) => {
    if (colorTarget === 'page') {
      const pages = theme.shape.pageTokens || {};
      update({ ...theme, shape: { ...theme.shape, pageTokens: { ...pages, [pageSel]: { ...(pages[pageSel] || {}), [active]: nextSpec } } } });
    } else {
      update({ ...theme, tokens: { ...theme.tokens, [active]: nextSpec } });
    }
    setMsg('');
  };
  const pick = (family: Family, shade: Shade) => {
    if (!SCALES[family][shade]) return;
    // Picking a colour is the owner taking over: the tile stops following the ink.
    commitToken({ ...spec, family, shade, hex: undefined, followInk: false });
  };
  const pickHex = (hex: string) => commitToken({ ...spec, hex, followInk: false });
  const backToInk = () => {
    const def = DEFAULT_THEME.tokens[active];
    commitToken({ ...spec, hex: undefined, followInk: def.followInk });
  };
  const [colorOpen, setColorOpen] = useState(false);
  const colorRef = React.useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!colorOpen) return;
    const away = (e: MouseEvent | TouchEvent) => {
      if (colorRef.current && !colorRef.current.contains(e.target as Node)) setColorOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away, { passive: true });
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); };
  }, [colorOpen]);
  const setShape = (patch: Partial<Shape>) => update({ ...theme, shape: { ...theme.shape, ...patch } });

  // A group press writes ordinary token values, exactly as picking a swatch does, so the
  // fine controls below show the result immediately and nothing is overridden behind them.
  const applyGroup = (set: GroupSet) => {
    const tokens = { ...theme.tokens };
    set.pick.forEach(([key, family, shade]) => {
      if (!SCALES[family]?.[shade]) return;
      const shipped = DEFAULT_TOKENS[key];
      // A group that asks for the shipped shade means the shipped colour, exact hex included.
      // Writing the scale value instead would land one shade away from what the site ships.
      if (shipped && shipped.family === family && shipped.shade === shade) {
        tokens[key] = { ...shipped };
        return;
      }
      tokens[key] = { ...tokens[key], family, shade, hex: undefined, followInk: false };
    });
    update({ ...theme, tokens });
    setMsg(ar ? `المجموعة «${set.ar}» اتطبقت. التفاصيل تحت اتظبطت عليها.` : `Group "${set.en}" applied. The controls below now show it.`);
  };

  const save = async () => {
    setBusy(true); setErr(''); setMsg(''); setErrDetail('');
    try {
      await saveTheme(theme);
      // Saving makes what is stored the new baseline: an undo after a save would change the
      // editor without changing what visitors get, and the two would disagree until the next save.
      setPast([]); setFuture([]);
      setMsg(ar ? 'اتحفظ. أي زائر هيفتح الموقع هيلاقي الشكل ده.' : 'Saved. Every visitor now gets this theme.');
    } catch (e: any) {
      // The owner gets a sentence he can act on; the technical text is kept behind a
      // disclosure so it can be copied for a report without being read as the message.
      const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || e?.code === 'theme-not-on-server';
      setErr(offline
        ? (ar ? 'مفيش اتصال بالإنترنت، فالتصميم مااتحفظش على الخادم. تعديلاتك لسه موجودة على الجهاز ده، وهتتحفظ أول ما الاتصال يرجع وتضغط احفظ تاني.' : 'There is no connection, so the theme was not saved to the server. Your changes are still on this device and will save as soon as the connection is back and you press Save again.')
        : (ar ? 'الخادم مارضيش يحفظ التصميم. تعديلاتك لسه موجودة على الجهاز ده. جرّب تحفظ تاني، ولو فضلت المشكلة ابعت التفاصيل.' : 'The server did not accept the theme. Your changes are still on this device. Try saving again, and if it keeps failing send the details.'));
      setErrDetail((String(e?.code || e?.name || '') + ' ' + String(e?.message || e)).trim());
    } finally { setBusy(false); }
  };

  const exportTheme = async () => {
    const text = JSON.stringify({ tokens: theme.tokens, shape: theme.shape }, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setMsg(ar ? 'التصميم اتنسخ. تقدر تحفظه، أو تلزقه في متصفح تاني.' : 'Theme copied. Keep it, or paste it into another browser.');
    } catch {
      setErr(ar ? 'المتصفح منع النسخ. اختار النص من الصندوق وانسخه بنفسك.' : 'The browser blocked the copy. Select the text in the box and copy it yourself.');
    }
    setImportText(text);
  };

  const importTheme = () => {
    setErr(''); setMsg('');
    try {
      const parsed = JSON.parse(importText);
      if (!parsed || typeof parsed !== 'object' || !parsed.tokens || !parsed.shape) throw new Error('shape');
      update(mergeWithDefault(parsed as Theme));
      setMsg(ar ? 'التصميم اتقرأ. بص عليه على الصفحة، ولو عاجبك احفظه.' : 'Theme read. Check it on the page, then save it.');
    } catch {
      setErr(ar ? 'النص ده مش تصميم صالح. الصق التصميم زي ما اتنسخ بالظبط.' : 'That text is not a valid theme. Paste it exactly as it was copied.');
    }
  };

  const isTile = active === 'logo1' || active === 'logo2' || active === 'logo3' || active === 'logo4';
  // The toast's three colours have a shipped value the owner chose, so they get their own way
  // back to it without hunting for the exact hex.
  const isToastColor = active === 'undoBg' || active === 'undoFg' || active === 'undoEdge';

  return (
    <div className="panel" data-testid="theme-editor">
      <h2>{ar ? 'الألوان والمقاسات' : 'Colours and sizes'}</h2>
      <p className="hint">
        {ar
          ? 'اختار عنصر من القايمة، وبعدها اختار له أي درجة من أي عائلة، أو أي لون خالص من المنتقي الحر. الصفحة بتتغير قدامك على طول. ولما تحفظ، الشكل ده هو اللي كل الزوار هيشوفوه.'
          : 'Pick an element from the list, then give it any shade of any family, or any colour at all with the free picker. The whole page repaints live in front of you. Save and every visitor sees it.'}
      </p>
      {msg && <Notice tone="plain">{msg}</Notice>}
      {err && <span data-testid="theme-save-error"><Notice tone="error">{err}</Notice></span>}
      {err && errDetail ? (
        <details className="theme-err-detail" data-testid="theme-save-detail">
          <summary>{ar ? 'تفاصيل تقنية' : 'Technical details'}</summary>
          <p dir="ltr">{errDetail}</p>
        </details>
      ) : null}

      {/* The first layer: a few named groups that change several things at once. The fine
          controls below are the second layer and always show what the group did. */}
      <div className="theme-groups" data-testid="theme-groups">
        <div className="theme-group-areas" role="tablist" aria-label={ar ? 'مناطق التخصيص' : 'Customisation areas'}>
          {AREA_GROUPS.map((a) => (
            <button key={a.id} type="button" role="tab" aria-selected={groupArea === a.id}
              className={groupArea === a.id ? 'is-on' : ''} onClick={() => setGroupArea(a.id)}
              data-testid={`group-area-${a.id}`}>
              {ar ? a.ar : a.en}
            </button>
          ))}
        </div>
        <div className="theme-group-sets">
          {(AREA_GROUPS.find((a) => a.id === groupArea)?.sets || []).map((set) => (
            <button key={set.id} type="button" className="theme-set" onClick={() => applyGroup(set)} data-testid={`set-${groupArea}-${set.id}`}>
              <span className="theme-set-dots" aria-hidden="true">
                {set.pick.slice(0, 4).map(([, f, sh], i) => (
                  <i key={i} style={{ background: SCALES[f]?.[sh] || '#ccc' }} />
                ))}
              </span>
              {ar ? set.ar : set.en}
            </button>
          ))}
        </div>
      </div>

      <div className="theme-grid">
        <div className="theme-tokens">
          {GROUPS.map((g) => (
            <div className="theme-group" key={g.en}>
              <p className="theme-group-label">{ar ? g.ar : g.en}</p>
              <ul>
                {g.keys.map((k) => (
                  <li key={k}>
                    <button
                      type="button"
                      className={k === active ? 'is-on' : ''}
                      onClick={() => setActive(k)}
                      data-testid={`token-${k}`}
                    >
                      <span
                        className="theme-dot"
                        style={{ background: followsInk(theme.tokens[k]) ? 'var(--t-logo-ink)' : colorOf(theme.tokens[k]) }}
                      />
                      <span>{label(k)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="theme-palette">
          <p className="theme-now">
            <span className="theme-dot big" style={{ background: colorOf(spec) }} />
            <b>{label(active)}</b>
            <code dir="ltr">{colorOf(spec)}</code>
          </p>

          {/* The mark itself, at the sizes it is actually used, so a colour choice is judged
              where it lives and not only on a swatch. */}
          <div className="theme-mark-preview" data-testid="theme-mark-preview">
            <div className="theme-mark-row">
              <LogoMark className="theme-mark-lg" />
              <div className="theme-mark-sizes">
                <LogoMark className="theme-mark-md" />
                <LogoMark className="theme-mark-sm" />
                <LogoMark className="theme-mark-xs" />
              </div>
            </div>
            <p className="hint">
              {ar
                ? 'الشعار بأحجامه الحقيقية: الهيدر، حجم صغير، وأيقونة التاب. المربعات الأربع، لكل واحد لونه لوحده.'
                : 'The mark at header, small and tab-icon size. Each of the four tiles has its own colour.'}
            </p>
          </div>

          {isTile && (
            <p className="hint theme-tile-note" data-testid="tile-note">
              {ar
                ? 'المربع ده دلوقتي ماشي مع لون الشعار، فبيتقلب مع الفاتح والغامق. أول ما تختار له لون، يبقى لونك أنت في الوضعين.'
                : 'This tile follows the logo ink right now, so it flips with light and dark. The moment you pick a colour it becomes yours in both themes.'}
            </p>
          )}

          <div className="theme-free">
            <span className="theme-free-pick" ref={colorRef}>
              <span>{ar ? 'أي لون' : 'Any colour'}</span>
              <button
                type="button"
                className="theme-color-btn"
                style={{ background: colorOf(spec) }}
                onClick={() => setColorOpen((o: boolean) => !o)}
                onKeyDown={(e) => { if (e.key === 'Escape') setColorOpen(false); }}
                aria-haspopup="dialog"
                aria-expanded={colorOpen}
                aria-label={ar ? 'أي لون' : 'Any colour'}
                data-testid="theme-free-color"
              />
              {colorOpen && (
                <div
                  className="theme-color-pop"
                  role="dialog"
                  aria-label={ar ? 'اختار لون' : 'Pick a colour'}
                  onKeyDown={(e) => { if (e.key === 'Escape') setColorOpen(false); }}
                >
                  {FAMILIES.map((f) => (
                    <div className="theme-color-pop-row" key={f}>
                      {SHADES.map((sh) => {
                        const c = SCALES[f][sh];
                        if (!c) return null;
                        return (
                          <button
                            key={sh}
                            type="button"
                            className="theme-color-pop-sw"
                            style={{ background: c }}
                            title={`${f} ${sh} ${c}`}
                            aria-label={`${f} ${sh}`}
                            onClick={() => { pickHex(c); setColorOpen(false); }}
                            data-testid={`pop-${f}-${sh}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </span>
            <input
              type="text"
              className="theme-hex"
              dir="ltr"
              value={colorOf(spec)}
              onChange={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-fA-F]{6}$/.test(v)) pickHex(v); }}
              data-testid="theme-hex"
              aria-label={ar ? 'كود اللون' : 'Hex code'}
            />
            {isToastColor && (
              <Btn
                kind="ghost"
                onClick={() => update({ ...theme, tokens: { ...theme.tokens, [active]: { ...DEFAULT_TOKENS[active] } } })}
                data-testid="toast-color-reset"
              >
                {ar ? 'افتراضي' : 'Default'}
              </Btn>
            )}
            {isTile && (
              <Btn kind="ghost" onClick={backToInk} data-testid="tile-follow-ink">
                {ar ? 'خلّيه يتبع الشعار تاني' : 'Follow the ink again'}
              </Btn>
            )}
          </div>

          <div className="theme-presets" data-testid="theme-presets">
            <span className="theme-group-label">{ar ? 'تصميمات جاهزة' : 'Ready themes'}</span>
            <div className="theme-preset-row">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="theme-preset"
                  onClick={() => { update({ ...theme, tokens: p.tokens }); setMsg(''); }}
                  data-testid={`preset-${p.id}`}
                >
                  <span className="theme-preset-dots" aria-hidden="true">
                    <i style={{ background: colorOf(p.tokens.bg) }} />
                    <i style={{ background: colorOf(p.tokens.surface) }} />
                    <i style={{ background: colorOf(p.tokens.brand) }} />
                    <i style={{ background: colorOf(p.tokens.logo4) }} />
                  </span>
                  {ar ? p.labelAr : p.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="theme-matrix">
            <div className="theme-row is-head">
              <span className="theme-fam" />
              <div className="theme-swatches">
                {SHADES.map((sh) => <span key={sh} className="theme-shade-label">{sh}</span>)}
              </div>
            </div>
          {FAMILIES.map((f) => (
            <div className="theme-row" key={f}>
              <span className="theme-fam">{ar ? FAMILY_AR[f] : FAMILY_EN[f]}</span>
              <div className="theme-swatches">
                {SHADES.map((sh) => {
                  const c = SCALES[f][sh];
                  if (!c) return <span key={sh} className="theme-swatch is-empty" />;
                  const on = !spec.hex && spec.family === f && spec.shade === sh;
                  return (
                    <button
                      key={sh}
                      type="button"
                      title={`${f} ${sh} ${c}`}
                      aria-label={`${f} ${sh}`}
                      className={`theme-swatch${on ? ' is-on' : ''}`}
                      style={{ background: c }}
                      onClick={() => pick(f, sh)}
                      data-testid={`sw-${f}-${sh}`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          </div>

      <div className="theme-shape">
        <label className="field">
          <span>{ar ? 'استدارة الحواف' : 'Corner radius'} — {theme.shape.radius}px</span>
          <Slider min={0} max={32} step={1} value={theme.shape.radius} onChange={(v: number) => setShape({ radius: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-radius" />
        </label>
        {([
          ['ctlLine', 'سُمك حدود الأزرار', 'Control border', 'ctl-line', 8],
          ['fieldLine', 'سُمك حدود الحقول', 'Field border', 'field-line', 8],
          ['fieldRadius', 'استدارة الحقول', 'Field corners', 'field-radius', 24],
        ] as const).map(([key, arLabel, enLabel, testId, top]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? `${theme.shape[key]}px` : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={0} max={top} step={1} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        {([
          ['cardShadow', 'ظل الكروت', 'Card elevation', 'card-shadow'],
          ['ctlShadow', 'ظل الأزرار', 'Control elevation', 'ctl-shadow'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? theme.shape[key] : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={0} max={3} step={1} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        {/* The undo toast, control by control. Every one of these paints the toast and nothing
            else, and every default is exactly what the site ships, so nothing moves until the
            owner touches one. */}
        <div className="theme-toast" data-testid="toast-controls">
          <p className="theme-group-label">{ar ? 'شريط التراجع' : 'Undo toast'}</p>
          {([
            ['undoRadius', 'استدارة شريط التراجع', 'Toast corners', 'toast-radius', 0, 32, 1, 'px', 14],
            ['undoSize', 'حجم خط شريط التراجع', 'Toast text size', 'toast-size', 11, 20, 1, 'px', 13],
            ['undoShadow', 'قوة ظل شريط التراجع', 'Toast shadow strength', 'toast-shadow', 0, 3, 0.25, '', 1],
            ['undoOpacity', 'شفافية شريط التراجع', 'Toast opacity', 'toast-opacity', 40, 100, 5, '%', 100],
          ] as const).map(([key, arLabel, enLabel, testId, min, max, step, unit, shipped]) => (
            <label className="field" key={key}>
              <span>
                {ar ? arLabel : enLabel} — {(theme.shape as any)[key] ?? shipped}{unit}
                <button type="button" className="theme-reset" onClick={() => setShape({ [key]: shipped } as any)} data-testid={`${testId}-reset`}>
                  {ar ? 'افتراضي' : 'Default'}
                </button>
              </span>
              <Slider min={min} max={max} step={step} value={(theme.shape as any)[key] ?? shipped} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
            </label>
          ))}
          <label className="field">
            <span>{ar ? 'خط شريط التراجع' : 'Toast font'}</span>
            <span data-testid="toast-font" className="pick-slot">
              <Pick
                ariaLabel={ar ? 'خط شريط التراجع' : 'Toast font'}
                value={String(theme.shape.undoFont ?? 0)}
                onChange={(v) => setShape({ undoFont: Number(v) } as any)}
                options={FONT_STACKS.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))}
              />
            </span>
          </label>
          <p className="hint">
            {ar
              ? 'الشريط بيظهر لما تغيّر حاجة. الألوان التلاتة في القايمة اللي فوق (شريط التراجع)، والباقي هنا.'
              : 'The toast appears whenever a change lands. Its three colours are in the list above (Undo toast); the rest are here.'}
          </p>
        </div>
        {([
          ['btnH', 'طول الأزرار', 'Button height', 'btn-h'],
          ['fieldH', 'طول حقول الكتابة', 'Field height', 'field-h'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? `${theme.shape[key]}px` : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={44} max={64} step={1} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        {([
          ['cardRadius', 'استدارة الكروت', 'Card corners', 'card-radius'],
          ['cardLine', 'سُمك حدود الكروت', 'Card border', 'card-line'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? `${theme.shape[key]}px` : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={0} max={32} step={1} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        <label className="field">
          <span>{ar ? 'حجم الخط' : 'Text size'} — {theme.shape.scale}%</span>
          <Slider min={85} max={120} step={1} value={theme.shape.scale} onChange={(v: number) => setShape({ scale: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-scale" />
        </label>
        <label className="field">
          <span>{ar ? 'استدارة القوائم والاختيارات' : 'Control corners'} — {theme.shape.controlRadius}px</span>
          <Slider min={0} max={28} step={1} value={theme.shape.controlRadius} onChange={(v: number) => setShape({ controlRadius: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-controlRadius" />
        </label>
        <label className="field">
          <span>{ar ? 'الكثافة (المسافات)' : 'Density'} — {theme.shape.density}%</span>
          <Slider min={80} max={130} step={1} value={theme.shape.density} onChange={(v: number) => setShape({ density: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-density" />
        </label>
        {([
          ['spaceCard', 'حشو الكروت', 'Card padding', 'shape-spacecard'],
          ['spaceRow', 'مسافة صفوف القوائم', 'List row padding', 'shape-spacerow'],
          ['spaceInner', 'مسافة جوه الكارت', 'Inside a card', 'shape-spaceinner'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ?? 100}%
              <button
                type="button"
                className="theme-reset"
                onClick={() => setShape({ [key]: 100 } as any)}
                data-testid={`${testId}-reset`}
              >
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider
              min={60}
              max={160}
              step={5}
              value={theme.shape[key] ?? 100}
              onChange={(v: number) => setShape({ [key]: v } as any)}
              label={ar ? 'ضبط' : 'Adjust'}
              testId={testId}
            />
          </label>
        ))}
        {/* Type, role by role. A size is a percentage of what the role already is; a weight
            is an absolute, and 0 means the stylesheet keeps its own; tracking is a delta on
            top of whatever tracking the element already carries. */}
        {([
          ['typeBody', 'حجم النص الأساسي', 'Body size', 'type-body'],
          ['typeSmall', 'حجم النص الصغير', 'Small text size', 'type-small'],
          ['typeLabel', 'حجم التسميات', 'Label size', 'type-label'],
          ['typeButton', 'حجم نص الأزرار', 'Button text size', 'type-button'],
          ['typeBadge', 'حجم الشرائط', 'Badge size', 'type-badge'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ?? 100}%
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 100 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={60} max={160} step={5} value={theme.shape[key] ?? 100} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        {([
          ['wBody', 'ثقل النص الأساسي', 'Body weight', 'w-body'],
          ['wSmall', 'ثقل النص الصغير', 'Small text weight', 'w-small'],
          ['wLabel', 'ثقل التسميات', 'Label weight', 'w-label'],
          ['wHead', 'ثقل العناوين', 'Heading weight', 'w-head'],
          ['wButton', 'ثقل الأزرار', 'Button weight', 'w-button'],
          ['wBadge', 'ثقل الشرائط', 'Badge weight', 'w-badge'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? theme.shape[key] : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={400} max={800} step={100} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        {([
          ['trackHead', 'تباعد حروف العناوين', 'Heading tracking', 'track-head'],
          ['trackBadge', 'تباعد حروف الشرائط', 'Badge tracking', 'track-badge'],
        ] as const).map(([key, arLabel, enLabel, testId]) => (
          <label className="field" key={key}>
            <span>
              {ar ? arLabel : enLabel} — {theme.shape[key] ? `${(theme.shape[key] / 100).toFixed(2)}em` : ar ? 'زي ما هو' : 'As shipped'}
              <button type="button" className="theme-reset" onClick={() => setShape({ [key]: 0 } as any)} data-testid={`${testId}-reset`}>
                {ar ? 'افتراضي' : 'Default'}
              </button>
            </span>
            <Slider min={-10} max={20} step={1} value={theme.shape[key] ?? 0} onChange={(v: number) => setShape({ [key]: v } as any)} label={ar ? 'ضبط' : 'Adjust'} testId={testId} />
          </label>
        ))}
        <label className="field">
          <span>{ar ? 'عرض الصفحة' : 'Page width'} — {theme.shape.container ?? 1200}px</span>
          <Slider min={1100} max={1720} step={20} value={theme.shape.container ?? 1200} onChange={(v: number) => setShape({ container: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-container" />
        </label>
        <label className="field">
          <span>{ar ? 'عمق الظل' : 'Shadow depth'} — {theme.shape.shadow ?? 1}</span>
          <Slider min={0} max={3} step={1} value={theme.shape.shadow ?? 1} onChange={(v: number) => setShape({ shadow: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-shadow" />
        </label>
        <label className="field">
          <span>{ar ? 'سُمك الحدود' : 'Border weight'} — {theme.shape.lineW ?? 1}px</span>
          <Slider min={0} max={3} step={1} value={theme.shape.lineW ?? 1} onChange={(v: number) => setShape({ lineW: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-linew" />
        </label>
        <label className="field">
          <span>{ar ? 'تباعد السطور' : 'Line height'} — {(theme.shape.lineHeight ?? 1.7).toFixed(2)}</span>
          <Slider min={1.3} max={2.2} step={0.05} value={theme.shape.lineHeight ?? 1.7} onChange={(v: number) => setShape({ lineHeight: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-lh" />
        </label>
        <label className="field">
          <span>{ar ? 'عرض القايمة الجانبية' : 'Sidebar width'} — {theme.shape.rail ?? 220}px</span>
          <Slider min={160} max={300} step={5} value={theme.shape.rail ?? 220} onChange={(v: number) => setShape({ rail: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-rail" />
        </label>
        <label className="field">
          <span>{ar ? 'حجم الشعار في الهيدر' : 'Mark size in the header'} — {theme.shape.mark ?? 38}px</span>
          <Slider min={24} max={64} step={2} value={theme.shape.mark ?? 38} onChange={(v: number) => setShape({ mark: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-mark" />
        </label>
        <label className="field">
          <span>{ar ? 'ارتفاع الهيدر' : 'Header height'} — {theme.shape.header ?? 56}px</span>
          <Slider min={48} max={96} step={2} value={theme.shape.header ?? 56} onChange={(v: number) => setShape({ header: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-header" />
        </label>
        <label className="field theme-switch">
          <span>{ar ? 'أيقونة التاب تتبع ألوان الشعار' : 'Tab icon follows the mark colours'}</span>
          <Switch checked={theme.shape.favicon !== false}
            onChange={(v) => setShape({ favicon: v })} label={ar ? 'أيقونة التاب تتبع ألوان الشعار' : 'Tab icon follows the mark colours'} testId="shape-favicon" />
        </label>
        <label className="field">
          <span>{ar ? 'خط النصوص' : 'Text face'}</span>
          <span data-testid="font-text" className="pick-slot"><Pick ariaLabel={ar ? 'خط النصوص' : 'Text face'} value={String(theme.shape.fontText ?? 0)} onChange={(v) => setShape({ fontText: Number(v) })} options={FONT_STACKS.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))} /></span>
        </label>
        <label className="field">
          <span>{ar ? 'خط العناوين' : 'Heading face'}</span>
          <span data-testid="font-head" className="pick-slot"><Pick ariaLabel={ar ? 'خط العناوين' : 'Heading face'} value={String(theme.shape.fontHead ?? 0)} onChange={(v) => setShape({ fontHead: Number(v) })} options={FONT_STACKS.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))} /></span>
        </label>
        <label className="field">
          <span>{ar ? 'حجم العناوين' : 'Heading size'} — {theme.shape.headScale ?? 100}%</span>
          <Slider min={85} max={125} step={5} value={theme.shape.headScale ?? 100} onChange={(v: number) => setShape({ headScale: v })} label={ar ? 'ضبط' : 'Adjust'} testId="head-scale" />
        </label>
        <label className="field">
          <span>{ar ? 'مدة الحركة' : 'Motion length'} — {theme.shape.motion ?? 160}ms</span>
          <Slider min={0} max={600} step={20} value={theme.shape.motion ?? 160} onChange={(v: number) => setShape({ motion: v })} label={ar ? 'ضبط' : 'Adjust'} testId="shape-motion" />
        </label>
        <label className="field">
          <span>{ar ? 'إيقاع الحركة' : 'Motion curve'}</span>
          <span data-testid="shape-ease" className="pick-slot"><Pick ariaLabel={ar ? 'إيقاع الحركة' : 'Motion curve'} value={String(theme.shape.ease ?? 0)} onChange={(v) => setShape({ ease: Number(v) })} options={EASES.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))} /></span>
        </label>
        <label className="field">
          <span>{ar ? 'قوة الحركة' : 'Motion strength'}</span>
          <span data-testid="shape-level" className="pick-slot"><Pick ariaLabel={ar ? 'قوة الحركة' : 'Motion strength'} value={String(theme.shape.level ?? 1)} onChange={(v) => setShape({ level: Number(v) })} options={LEVELS.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))} /></span>
        </label>
        <label className="field theme-switch">
          <span>{ar ? 'حركة البطاقات واللوحات' : 'Card and panel motion'}</span>
          <Switch checked={theme.shape.surfaces !== false}
            onChange={(v) => setShape({ surfaces: v })} label={ar ? 'حركة البطاقات واللوحات' : 'Card and panel motion'} testId="shape-surfaces" />
        </label>
      </div>

      <div className="theme-layout" data-testid="theme-layout">
        <h3>{ar ? 'ترتيب الصفحة' : 'Page order'}</h3>
        <p className="hint">
          {ar
            ? 'رتّب بلوكات لوحة المالك زي ما تحب، أو خبّي اللي مش محتاجه دلوقتي. الترتيب بيتحفظ مع التصميم.'
            : 'Reorder the owner dashboard blocks, or hide the ones you do not need right now. The order saves with the theme.'}
        </p>
        <div className="theme-layout-rows">
          {LAYOUT_BLOCKS.map((b) => {
            const order = String(theme.shape.order ?? DEFAULT_SHAPE.order).split(',').filter(Boolean);
            const hidden = String(theme.shape.hidden ?? '').split(',').filter(Boolean);
            const pos = order.indexOf(b.id);
            const isHidden = hidden.includes(b.id);
            return (
              <div className="theme-layout-row" key={b.id} data-hidden={isHidden ? 'yes' : 'no'}>
                <span>{ar ? b.ar : b.en}</span>
                <button type="button" className="btn btn-ghost" disabled={pos <= 0}
                  onClick={() => {
                    const next = order.slice();
                    const j = next.indexOf(b.id);
                    if (j > 0) { next.splice(j, 1); next.splice(j - 1, 0, b.id); }
                    setShape({ order: next.join(',') });
                  }}
                  data-testid={`lay-up-${b.id}`} aria-label={ar ? 'اطلع' : 'Move up'}>↑</button>
                <button type="button" className="btn btn-ghost" disabled={pos < 0 || pos >= order.length - 1}
                  onClick={() => {
                    const next = order.slice();
                    const j = next.indexOf(b.id);
                    if (j >= 0 && j < next.length - 1) { next.splice(j, 1); next.splice(j + 1, 0, b.id); }
                    setShape({ order: next.join(',') });
                  }}
                  data-testid={`lay-down-${b.id}`} aria-label={ar ? 'انزل' : 'Move down'}>↓</button>
                <button type="button" className="btn btn-ghost"
                  onClick={() => setShape({ hidden: (isHidden ? hidden.filter((x) => x !== b.id) : [...hidden, b.id]).join(',') })}
                  data-testid={`lay-hide-${b.id}`} aria-pressed={isHidden}>
                  {isHidden ? (ar ? 'إظهار' : 'Show') : (ar ? 'إخفاء' : 'Hide')}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="theme-pages" data-testid="theme-pages">
        <h3>{ar ? 'شكل كل صفحة لوحدها' : 'Each page on its own'}</h3>
        <p className="hint">
          {ar
            ? 'اختار صفحة وظبط عرضها أو كثافتها أو خطها، من غير ما تتغيّر باقي الصفحات. أي قيمة مش متظبطة هنا بتورث شكل الموقع كله.'
            : 'Pick a page and set its width, density or type face without changing the other pages. Anything you leave alone inherits the site look.'}
        </p>
        <div className="row theme-page-color" data-testid="page-color-target">
          <span>{ar ? 'الألوان تتطبق على' : 'Colours apply to'}</span>
          <button type="button" className="btn btn-ghost" aria-pressed={colorTarget === 'site'}
            data-testid="page-color-site" onClick={() => setColorTarget('site')}>{ar ? 'الموقع كله' : 'Whole site'}</button>
          <button type="button" className="btn btn-ghost" aria-pressed={colorTarget === 'page'}
            data-testid="page-color-page" onClick={() => setColorTarget('page')}>{ar ? 'الصفحة المختارة' : 'Selected page'}</button>
          <button type="button" className="btn btn-ghost"
            disabled={!Object.keys((theme.shape.pageTokens || {})[pageSel] || {}).length}
            data-testid="page-colors-clear"
            onClick={() => {
              const pages = { ...(theme.shape.pageTokens || {}) };
              delete pages[pageSel];
              setShape({ pageTokens: pages });
            }}>{ar ? 'امسح ألوان الصفحة' : 'Clear this page\'s colours'}</button>
        </div>
        <div className="row theme-page-picks">
          {PAGE_LIST.map((pg) => (
            <button key={pg.id} type="button" className="btn btn-ghost" aria-pressed={pageSel === pg.id}
              data-testid={`page-pick-${pg.id}`} onClick={() => setPageSel(pg.id)}>
              {ar ? pg.ar : pg.en}
            </button>
          ))}
        </div>
        {(() => {
          const ov = (theme.shape.pages || {})[pageSel] || {};
          const put = (knob: PageKnob, v: number) =>
            setShape({ pages: { ...(theme.shape.pages || {}), [pageSel]: { ...ov, [knob]: v } } });
          const drop = (knob: PageKnob) => {
            const next = { ...ov };
            delete next[knob];
            setShape({ pages: { ...(theme.shape.pages || {}), [pageSel]: next } });
          };
          return PAGE_KNOB_UI.map((k) => {
            const own = typeof ov[k.key] === 'number';
            const val = own ? Number(ov[k.key]) : Number(theme.shape[k.key]);
            const isFace = k.key === 'fontText' || k.key === 'fontHead';
            return (
              <div className="theme-page-row" key={k.key} data-override={own ? 'yes' : 'no'}>
                <span>{ar ? k.ar : k.en} — {val}{k.unit}</span>
                {isFace ? (
                  <span className="pick-slot" data-testid={`page-${pageSel}-${k.key}`}>
                    <Pick ariaLabel={ar ? k.ar : k.en} value={String(val)} onChange={(v) => put(k.key, Number(v))}
                      options={FONT_STACKS.map((f, i) => ({ value: String(i), label: ar ? f.labelAr : f.labelEn }))} />
                  </span>
                ) : (
                  <Slider min={k.min} max={k.max} step={k.step} value={val} onChange={(v: number) => put(k.key, v)}
                    label={ar ? 'ضبط' : 'Adjust'} testId={`page-${pageSel}-${k.key}`} />
                )}
                <button type="button" className="btn btn-ghost" disabled={!own} onClick={() => drop(k.key)}
                  data-testid={`page-inherit-${pageSel}-${k.key}`}>{ar ? 'ورّث' : 'Inherit'}</button>
              </div>
            );
          });
        })()}
      </div>

      <div className="row theme-actions">
        <Btn kind="ghost" onClick={undo} disabled={!past.length} data-testid="theme-undo">
          {ar ? 'تراجع' : 'Undo'}
        </Btn>
        <Btn kind="ghost" onClick={redo} disabled={!future.length} data-testid="theme-redo">
          {ar ? 'إعادة' : 'Redo'}
        </Btn>
        <Btn onClick={save} disabled={busy}>{ar ? (busy ? 'بيحفظ…' : 'احفظ التصميم') : (busy ? 'Saving…' : 'Save theme')}</Btn>
        <Btn kind="ghost" onClick={() => { update(DEFAULT_THEME); setMsg(''); }}>
          {ar ? 'رجّع الافتراضي' : 'Reset to default'}
        </Btn>
        <Btn kind="ghost" onClick={exportTheme} data-testid="theme-export">
          {ar ? 'انسخ التصميم' : 'Copy theme'}
        </Btn>
      </div>

      <details className="theme-io" data-testid="theme-io">
        <summary>{ar ? 'نقل التصميم بين المتصفحات' : 'Move a theme between browsers'}</summary>
        <p className="hint">
          {ar
            ? 'انسخ التصميم من هنا، والصقه في المتصفح التاني، واضغط استورد. مفيد لو ظبطت شكل على جهاز وعايز نفس الشكل على جهاز تاني.'
            : 'Copy a theme here, paste it in another browser, and press import. Useful when you set a look on one device and want it on another.'}
        </p>
        <textarea
          className="theme-io-box"
          dir="ltr"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={ar ? 'الصق التصميم هنا' : 'Paste a theme here'}
          data-testid="theme-io-box"
        />
        <div className="row">
          <Btn kind="ghost" onClick={importTheme} data-testid="theme-import">
            {ar ? 'استورد' : 'Import'}
          </Btn>
        </div>
      </details>
        </div>
      </div>

    </div>
  );
}
