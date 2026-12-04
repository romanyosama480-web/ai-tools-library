import React, { useState } from 'react';
import { ChoiceRow, Facts, FileButton, Group, TextField } from '../../ui/instinct';
import { useStore as useSession } from '../../app/store';
import { roleLabels } from '../../roles';
import { appConfig } from '../../config/appConfig';
import { tools, type Tool } from '../data/tools';
import { catMeta } from '../data/meta';
import { A, AEN, P, PEN, catAr, toolById } from '../lib/lookup';
import { Prefs, useStore , useTx } from '../state/store';
import { PersonalSettings } from '../../pages/personalize';

// ---------- Custom tools & categories management (Stage 1)
export function CustomTools() {
  const s = useStore();
  const tx = useTx();
  const [n, setN] = useState('');
  const [u, setU] = useState('');
  const [d, setD] = useState('');
  const [pr, setPr] = useState('Free');
  const [ar2, setAr2] = useState('Unknown');
  const [c, setC] = useState(catMeta[0].key);
  const [editId, setEditId] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const reset = () => { setN(''); setU(''); setD(''); setPr('Free'); setAr2('Unknown'); setC(catMeta[0].key); setEditId(null); };
  const save = () => {
    if (!n.trim()) { setMsg(tx('اكتب اسم الأداة الأول.', 'Enter the tool name first.')); return; }
    if (u.trim() && !/^https?:\/\//.test(u.trim())) { setMsg(tx('الرابط لازم يبدأ بـ http:// أو https://', 'The link must start with http:// or https://')); return; }
    const base = { n: n.trim(), u: u.trim(), d: d.trim(), p: pr, a: ar2, c, pro: '', con: '', pd: '', note: '', who: '', src: 'user' };
    if (editId) { s.updateCustom(editId, base); setMsg(tx('اتعدلت الأداة.', 'Tool updated.')); } else { s.addCustom(base); setMsg(tx('اتضافت الأداة. هتلاقيها في البحث والاستكشاف وقسمها.', 'Tool added. Find it in Search, Explore and its category.')); }
    reset();
  };
  const startEdit = (t: Tool) => { setEditId(t.id); setN(t.n); setU(t.u); setD(t.d); setPr(t.p || 'Free'); setAr2(t.a || 'Unknown'); setC(t.c || catMeta[0].key); setMsg(tx('بتعدل: ', 'Editing: ') + t.n); };
  return (
    <Group label={tx('أدواتك', 'Your tools')} heading={tx('أدوات مخصصة من عندك', 'Your custom tools')}>
      <TextField label={tx('اسم الأداة (بالإنجليزي زي ما هي)', 'Tool name (in English as-is)')} value={n} onChange={setN} />
      <TextField label={tx('الرابط الرسمي (اختياري)', 'Official link (optional)')} value={u} onChange={setU} />
      <TextField label={tx('وصف قصير (اختياري)', 'Short description (optional)')} value={d} onChange={setD} />
      <ChoiceRow label={tx('السعر', 'Price')} value={pr} onChange={setPr} options={['Free', 'Freemium', 'Paid', 'Usage-based', 'Open source', 'Enterprise', 'Unknown'].map((x) => ({ value: x, label: (s.prefs.lang === 'en' ? PEN[x] : P[x]) || tx('مش معروف', 'Unknown') }))} />
      <ChoiceRow label={tx('دعم العربي', 'Arabic support')} value={ar2} onChange={setAr2} options={['Yes', 'Works', 'Partial', 'No', 'Unknown'].map((x) => ({ value: x, label: (s.prefs.lang === 'en' ? AEN[x] : A[x]) || x }))} />
      <ChoiceRow label={tx('القسم', 'Category')} value={c} onChange={setC} options={[...catMeta.map((x) => ({ value: x.key, label: x.ar })), ...s.ccats.map((x) => ({ value: x.key, label: x.ar + tx(' (مخصص)', ' (custom)') }))]} />
      <div className="pf-row">
        <FileButton variant="secondary" onClick={save}>{editId ? tx('حفظ التعديل', 'Save edit') : tx('أضف الأداة', 'Add tool')}</FileButton>
        {editId ? <FileButton variant="secondary" onClick={() => { reset(); setMsg(''); }}>{tx('إلغاء التعديل', 'Cancel edit')}</FileButton> : null}
      </div>
      {msg ? <p className="lib-meta">{msg}</p> : null}
      {s.custom.length > 0 && (
        <ul className="lib-srclist">
          {s.custom.map((t) => (
            <li key={t.id}><bdi>{t.n}</bdi> · {catAr[t.c] || s.ccats.find((x) => x.key === t.c)?.ar || tx('بدون قسم', 'No category')} · <button type="button" className="pf-bb" onClick={() => startEdit(t)}>{tx('تعديل', 'Edit')}</button> <button type="button" className="pf-bb" onClick={() => s.delCustom(t.id)}>{tx('حذف', 'Delete')}</button></li>
          ))}
        </ul>
      )}
      <p className="lib-meta">{tx('الأداة المخصصة بتظهر في البحث والاستكشاف وقسمها، وتقدر تضيفها لقائمتي وتقارنها، وبتتعلّم بعلامة "مخصصة". بياناتك دي بتتسجّل على جهازك وبتدخل في النسخة الاحتياطية.', 'A custom tool appears in Search, Explore and its category; you can add it to My list and compare it, and it is flagged "Custom". This data is saved on your device and included in the backup.')}</p>
    </Group>
  );
}
export function HiddenTools() {
  const s = useStore();
  const tx = useTx();
  const [q, setQ] = useState('');
  const k = q.trim().toLowerCase();
  const matches = k ? tools.filter((t) => !s.hidden.includes(t.id) && (t.n + ' ' + t.d).toLowerCase().includes(k)).slice(0, 8) : [];
  return (
    <Group label={tx('إخفاء', 'Hiding')} heading={tx('إخفاء أدوات من المكتبة', 'Hide tools from the library')}>
      <TextField label={tx('دوّر على أداة عايز تخفيها', 'Find a tool to hide')} value={q} onChange={setQ} />
      {matches.length > 0 && (
        <ul className="lib-srclist">
          {matches.map((t) => <li key={t.id}><bdi>{t.n}</bdi> · {catAr[t.c] || t.c} · <button type="button" className="pf-bb" onClick={() => s.hideTool(t.id)}>{tx('إخفاء', 'Hide')}</button></li>)}
        </ul>
      )}
      {k && matches.length === 0 && <p className="lib-empty">{tx('مفيش نتيجة.', 'No results.')}</p>}
      {s.hidden.length > 0 && (
        <>
          <p className="lib-meta">{tx(`مخفي دلوقتي: ${s.hidden.length}`, `Hidden now: ${s.hidden.length}`)}</p>
          <ul className="lib-srclist">
            {s.hidden.map((i) => toolById[i] && <li key={i}><bdi>{toolById[i].n}</bdi> · <button type="button" className="pf-bb" onClick={() => s.restoreTool(i)}>{tx('استرجاع', 'Restore')}</button></li>)}
          </ul>
        </>
      )}
      <p className="lib-meta">{tx('الإخفاء بيأثر على نسختك بس: الأداة بتختفي من البحث والاستكشاف وقسمها، ولو كانت في قائمتك بتفضل فيها.', 'Hiding affects only your copy: the tool disappears from Search, Explore and its category, and stays in your list if it was there.')}</p>
    </Group>
  );
}
export function CustomCats() {
  const s = useStore();
  const tx = useTx();
  const [ar, setAr] = useState('');
  const [q, setQ] = useState('');
  const k = q.trim().toLowerCase();
  const matches = k ? catMeta.filter((x) => !s.hcats.includes(x.key) && (x.ar.includes(q.trim()) || x.key.toLowerCase().includes(k))).slice(0, 8) : [];
  return (
    <Group label={tx('الأقسام', 'Categories')} heading={tx('أقسام مخصصة وإخفاء أقسام', 'Custom categories and hiding')}>
      <TextField label={tx('اسم قسم جديد (بالعربي)', 'New category name (in Arabic)')} value={ar} onChange={setAr} />
      <div className="pf-row"><FileButton variant="secondary" onClick={() => { const v = ar.trim(); if (v) { s.addCat(v); setAr(''); } }}>{tx('أضف القسم', 'Add category')}</FileButton></div>
      {s.ccats.length > 0 && (
        <ul className="lib-srclist">
          {s.ccats.map((x) => <li key={x.key}>{x.ar} · {s.custom.filter((t) => t.c === x.key).length} {tx('أداة', 'tools')} · <button type="button" className="pf-bb" onClick={() => s.delCat(x.key)}>{tx('حذف', 'Delete')}</button></li>)}
        </ul>
      )}
      <TextField label={tx('دوّر على قسم من المكتبة عايز تخفيه', 'Find a library category to hide')} value={q} onChange={setQ} />
      {matches.length > 0 && (
        <ul className="lib-srclist">
          {matches.map((x) => <li key={x.key}>{x.ar} · <button type="button" className="pf-bb" onClick={() => s.hideCat(x.key)}>{tx('إخفاء', 'Hide')}</button></li>)}
        </ul>
      )}
      {s.hcats.length > 0 && (
        <ul className="lib-srclist">
          {s.hcats.map((kk) => <li key={kk}>{catAr[kk] || kk} · <button type="button" className="pf-bb" onClick={() => s.restoreCat(kk)}>{tx('استرجاع', 'Restore')}</button></li>)}
        </ul>
      )}
      <p className="lib-meta">{tx('حذف قسم مخصص بيخلي أدواته "بدون قسم" مش بيمسحها. إخفاء قسم من المكتبة بيشيله من الرئيسية بس، وأدواته بتفضل متاحة في البحث.', 'Deleting a custom category leaves its tools "uncategorized", it does not delete them. Hiding a library category removes it from Home only; its tools stay available in Search.')}</p>
    </Group>
  );
}

// ---------- Settings (Stage 1)
export function SettingsPage() {
  const s = useStore();
  const p = s.prefs;
  const set = (patch: Partial<Prefs>) => s.setPrefs({ ...p, ...patch });
  const tx = useTx();
  const signedIn = !!useSession().session;
  return (
    <>
      {signedIn ? <PersonalSettings /> : null}
      <Group label={tx('اللغة', 'Language')} heading={tx('لغة الواجهة', 'Interface language')}>
        <ChoiceRow label={tx('اللغة', 'Language')} value={p.lang || 'ar'} onChange={(v: string) => set({ lang: v as Prefs['lang'] })} options={[{ value: 'ar', label: 'العربية (مصري)' }, { value: 'en', label: 'English' }]} />
        <p className="lib-meta">{tx('العربية هي الافتراضية. الإنجليزية بتنقل الواجهة كلها من اليمين للشمال. ترجمة المحتوى الطويل (الأدلة والتحليلات) بتتضاف على مراحل، وأسماء الأدوات إنجليزي في اللغتين. اللغة الافتراضية لكل الزوار هتتحدد من حساب المالك في مرحلة الحسابات.', 'Arabic is the default. English flips the whole interface left-to-right. Long-form content (guides and deep dives) is being translated in stages; tool names stay English in both. The site-wide default for all visitors will be owner-controlled in the accounts stage.')}</p>
      </Group>
      <Group label={tx('المظهر', 'Appearance')} heading={tx('الإعدادات', 'Settings')}>
        <ChoiceRow label={tx('الثيم', 'Theme')} value={p.theme || 'auto'} onChange={(v: string) => set({ theme: v as Prefs['theme'] })} options={[{ value: 'auto', label: tx('حسب الجهاز', 'Follow device') }, { value: 'light', label: tx('فاتح دايمًا', 'Always light') }, { value: 'dark', label: tx('غامق دايمًا', 'Always dark') }]} />
        <p className="lib-meta">{tx('الثيم بيغيّر محتوى الموسوعة كلها (الخلفيات والخطوط والجداول). الشريط الخارجي للصفحة بيفضل تابع لإعداد جهازك.', 'The theme changes the whole library content (backgrounds, fonts, tables). The outer page bar still follows your device setting.')}</p>
      </Group>
      <Group label={tx('القراءة', 'Reading')} heading={tx('العرض', 'Display')}>
        <ChoiceRow label={tx('حجم الخط', 'Font size')} value={p.font || (p.big ? 'b' : 'n')} onChange={(v: string) => set({ font: v as Prefs['font'] })} options={[{ value: 'n', label: tx('عادي', 'Normal') }, { value: 'b', label: tx('كبير', 'Large') }, { value: 'xl', label: tx('أكبر', 'Largest') }]} />
        <ChoiceRow label={tx('تفاصيل الأدوات', 'Tool cards')} value={p.view} onChange={(v: string) => set({ view: v as Prefs['view'] })} options={[{ value: 'cards', label: tx('مفصلة', 'Detailed') }, { value: 'compact', label: tx('مضغوطة', 'Compact') }]} />
        <ChoiceRow label={tx('الأقسام في الرئيسية', 'Home categories')} value={p.cats || 'grid'} onChange={(v: string) => set({ cats: v as Prefs['cats'] })} options={[{ value: 'grid', label: tx('شبكة', 'Grid') }, { value: 'list', label: tx('قائمة', 'List') }]} />
        <ChoiceRow label={tx('درجة اللون', 'Color tone')} value={p.tone || 'umber'} onChange={(v: string) => set({ tone: v as Prefs['tone'] })} options={[{ value: 'umber', label: tx('بني كلاسيك', 'Classic brown') }, { value: 'coffee', label: tx('بني غامق', 'Dark brown') }, { value: 'sand', label: tx('بني فاتح', 'Light brown') }, { value: 'slate', label: tx('رمادي دافي', 'Warm gray') }]} />
      </Group>
      <Group label={tx('الاستكشاف', 'Browsing')} heading={tx('الافتراضيات', 'Defaults')}>
        <ChoiceRow label={tx('الترتيب الافتراضي', 'Default sort')} value={p.sort || 'id'} onChange={(v: string) => set({ sort: v as Prefs['sort'] })} options={[{ value: 'id', label: tx('حسب الرقم', 'By number') }, { value: 'name', label: tx('أبجدي بالاسم', 'By name') }, { value: 'guide', label: tx('أصحاب الأدلة أولًا', 'Guided tools first') }]} />
        <p className="lib-meta">{tx('بيشتغل في صفحة بحث واستكشاف من أول فتحة. تقدر تغيّر الترتيب جوا الصفحة نفسها من غير ما تأثر على الافتراضي.', 'Applies to search and explore on first open. You can re-sort inside the page without changing the default.')}</p>
      </Group>
      <ProviderSettings />
      <CustomTools />
      <HiddenTools />
      <CustomCats />
      <Group label={tx('إعادة ضبط', 'Reset')} heading={tx('رجوع للوضع الأصلي', 'Back to defaults')}>
        <FileButton variant="secondary" onClick={() => s.setPrefs({ view: 'cards', big: false })}>{tx('إعادة ضبط كل الإعدادات', 'Reset all settings')}</FileButton>
        <p className="lib-meta">{tx('إعداداتك بتتحفظ على جهازك ده. من صفحة قائمتي تقدر تصدّر نسخة احتياطية JSON بتشمل الإعدادات وترجّعها على أي جهاز تاني.', 'Your settings are saved on this device. From My list you can export a JSON backup that includes settings and restore it on any other device.')}</p>
      </Group>
    </>
  );
}

// ---------- Account and roles: the layer the File could not host (accounts need a real origin)
export function ProviderSettings() {
  const tx = useTx();
  const session = useSession();
  if (!appConfig.features.accounts) return null;
  const role = session.role ? roleLabels[session.role][session.lang] : '—';
  return (
    <Group label={tx('الحساب', 'Account')} heading={tx('الدخول والأدوار', 'Sign-in and roles')}>
      <Facts
        items={[
          { label: tx('الحالة', 'Status'), value: session.session ? (session.session.email || session.session.uid) : tx('مش مسجل دخول', 'Not signed in') },
          { label: tx('الدور', 'Role'), value: role },
        ]}
      />
      {session.isFullOwner ? (
        <ChoiceRow
          label={tx('اللغة الافتراضية للزوار', 'Default language for visitors')}
          value={session.defaultLang}
          onChange={(v: string) => { void session.setDefaultLang(v as 'ar' | 'en'); }}
          options={[{ value: 'ar', label: tx('عربي', 'Arabic') }, { value: 'en', label: 'English' }]}
        />
      ) : null}
      <p className="lib-meta">
        <a className="pf-link" href="#/account">{tx('صفحة حسابي', 'My account')}</a>
        {session.isFullOwner || session.role === 'partial_owner' ? <> · <a className="pf-link" href="#/admin">{tx('الإدارة', 'Admin')}</a></> : null}
      </p>
    </Group>
  );
}
