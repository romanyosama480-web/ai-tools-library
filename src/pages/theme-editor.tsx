import React from 'react';
import { Btn, Notice } from '../ui/kit';
import { useStore } from '../app/store';
import {
  applyTheme, colorOf, DEFAULT_THEME, FAMILIES, mergeWithDefault, readLocalTheme, saveTheme,
  SCALES, type Family, type Shade, type Shape, type Theme, type TokenKey,
} from '../theme/engine';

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
  { ar: 'الهوية والشعار', en: 'Brand and logo', keys: ['brand', 'brand2', 'brandInk', 'logoInk', 'logoMark'] },
  { ar: 'التمييز', en: 'Accent', keys: ['accent', 'accentInk'] },
  { ar: 'الحالة', en: 'Status', keys: ['ok', 'warn', 'danger'] },
  {
    ar: 'عناصر التحكم',
    en: 'Controls',
    keys: ['ctlSurface', 'ctlLine', 'ctlText', 'ctlHover', 'ctlSelected', 'ctlMark', 'ctlBackdrop'],
  },
];

// Admin → theme. The owner picks, for any single thing on the site, any shade of
// any of the eight families; the whole app repaints live, and one save makes it
// the theme every visitor gets.
export function ThemeEditor() {
  const { lang } = useStore();
  const ar = lang === 'ar';
  const [theme, setTheme] = React.useState<Theme>(() => readLocalTheme());
  const [active, setActive] = React.useState<TokenKey>('brand');
  const [msg, setMsg] = React.useState('');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const label = (k: TokenKey) => (ar ? DEFAULT_THEME.tokens[k].labelAr : DEFAULT_THEME.tokens[k].labelEn);
  const spec = theme.tokens[active];

  const update = (next: Theme) => {
    const merged = mergeWithDefault(next);
    setTheme(merged);
    applyTheme(merged);
  };
  const pick = (family: Family, shade: Shade) => {
    if (!SCALES[family][shade]) return;
    update({ ...theme, tokens: { ...theme.tokens, [active]: { ...spec, family, shade } } });
    setMsg('');
  };
  const setShape = (patch: Partial<Shape>) => update({ ...theme, shape: { ...theme.shape, ...patch } });

  const save = async () => {
    setBusy(true); setErr(''); setMsg('');
    try {
      await saveTheme(theme);
      setMsg(ar ? 'اتحفظ. كل زائر هيفتح الموقع يلاقي التصميم ده.' : 'Saved. Every visitor now gets this theme.');
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally { setBusy(false); }
  };

  return (
    <div className="panel" data-testid="theme-editor">
      <h2>{ar ? 'الألوان والمقاسات' : 'Colours and sizes'}</h2>
      <p className="hint">
        {ar
          ? 'اختار عنصر من القايمة، وبعدين اختار له أي لون من أي عيلة وأي درجة. الصفحة كلها بتتغير فورًا قدامك. لما تحفظ، كل الزوار يشوفوا نفس الشكل.'
          : 'Pick an element from the list, then give it any shade of any family. The whole page repaints live in front of you. Save and every visitor sees it.'}
      </p>
      {msg && <Notice tone="plain">{msg}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}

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
                      <span className="theme-dot" style={{ background: colorOf(theme.tokens[k]) }} />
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
                  const on = spec.family === f && spec.shade === sh;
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
          <input type="range" min={0} max={32} step={1} value={theme.shape.radius}
            onChange={(e) => setShape({ radius: Number(e.target.value) })} />
        </label>
        <label className="field">
          <span>{ar ? 'حجم الخط' : 'Text size'} — {theme.shape.scale}%</span>
          <input type="range" min={85} max={120} step={1} value={theme.shape.scale}
            onChange={(e) => setShape({ scale: Number(e.target.value) })} />
        </label>
        <label className="field">
          <span>{ar ? 'استدارة القوايم والاختيارات' : 'Control corners'} — {theme.shape.controlRadius}px</span>
          <input type="range" min={0} max={28} step={1} value={theme.shape.controlRadius}
            onChange={(e) => setShape({ controlRadius: Number(e.target.value) })} />
        </label>
        <label className="field">
          <span>{ar ? 'الكثافة (المسافات)' : 'Density'} — {theme.shape.density}%</span>
          <input type="range" min={80} max={130} step={1} value={theme.shape.density}
            onChange={(e) => setShape({ density: Number(e.target.value) })} />
        </label>
      </div>

      <div className="row theme-actions">
        <Btn onClick={save} disabled={busy}>{ar ? (busy ? 'بيحفظ…' : 'احفظ التصميم') : (busy ? 'Saving…' : 'Save theme')}</Btn>
        <Btn kind="ghost" onClick={() => { update(DEFAULT_THEME); setMsg(''); }}>
          {ar ? 'رجّع الافتراضي' : 'Reset to default'}
        </Btn>
      </div>
        </div>
      </div>

    </div>
  );
}
