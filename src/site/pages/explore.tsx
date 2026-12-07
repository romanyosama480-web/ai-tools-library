import React, { useMemo, useState } from 'react';
import { ChoiceRow, FileButton, Group, TextField } from '../../ui/instinct';
import { catMeta } from '../data/meta';
import { P, coOfTool, guideById } from '../lib/lookup';
import { useStore, useTx } from '../state/store';
import { BulkBar, ToolCard } from '../components/parts';

// ---------- Explore
export function ExplorePage() {
  const s = useStore();
  const tx = useTx();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [price, setPrice] = useState('All');
  const [arabic, setArabic] = useState('n');
  const [plat, setPlat] = useState('All');
  const [only, setOnly] = useState('all');
  const [sort, setSort] = useState<string>(s.prefs.sort || 'id');
  const [shown, setShown] = useState(40);
  const [viewName, setViewName] = useState('');
  const out = useMemo(() => {
    const k = q.trim().toLowerCase();
    let r = s.merged.filter((t) => !s.hidden.includes(t.id)).filter((t) => {
      const g = guideById[t.id];
      if (cat !== 'All' && t.c !== cat) return false;
      if (price !== 'All' && t.p !== price) return false;
      if (arabic === 'y' && t.a !== 'Yes') return false;
      if (plat === 'android' && !g?.android) return false;
      if (plat === 'ios' && !g?.ios) return false;
      if (plat === 'desktop' && !g?.desktop) return false;
      if (only === 'guide' && !g) return false;
      if (only === 'fav' && !s.favs.includes(t.id)) return false;
      if (!k) return true;
      const co = coOfTool[t.id]?.n || '';
      return (t.n + ' ' + t.d + ' ' + t.pro + ' ' + t.con + ' ' + t.who + ' ' + co + ' ' + (s.tags[t.id] || []).join(' ') + ' ' + (s.notes[t.id] || '')).toLowerCase().includes(k);
    });
    if (sort === 'name') r = [...r].sort((a, b) => a.n.localeCompare(b.n));
    if (sort === 'guide') r = [...r].sort((a, b) => Number(!!guideById[b.id]) - Number(!!guideById[a.id]));
    return r;
  }, [q, cat, price, arabic, plat, only, sort, s.favs, s.merged, s.hidden, s.tags, s.notes]);
  const reset = () => { setQ(''); setCat('All'); setPrice('All'); setArabic('n'); setPlat('All'); setOnly('all'); setSort('id'); setShown(40); };
  // How many filters are doing something, so the folded control can say so on a phone.
  const activeFilters = [q.trim() !== '', cat !== 'All', price !== 'All', arabic !== 'n', plat !== 'All', only !== 'all', sort !== 'id'].filter(Boolean).length;
  // null follows the rule below; true or false is the visitor having decided for themselves.
  const [filtersOpen, setFiltersOpen] = useState<boolean | null>(null);
  const autoOpen = cat !== 'All' || price !== 'All' || arabic !== 'n' || plat !== 'All' || only !== 'all' || sort !== 'id';
  const open = filtersOpen === null ? autoOpen : filtersOpen;
  const w = (f: (v: string) => void) => (v: string) => { f(v); setShown(40); };
  return (
    <>
      <Group nav label={tx('استكشاف متقدم', 'Advanced explore')} heading={tx('دوّر وفلتر وقارن', 'Search, filter and compare')}>
        <TextField label={tx('ابحث بالاسم أو الاستخدام أو الشركة', 'Search by name, use or company')} value={q} onChange={w(setQ)}
          hint={tx('مثال: كتابة، صور، ترجمة، محادثة', 'e.g. writing, images, translation, chat')} />
        <button type="button" className="pf-filters-toggle" aria-expanded={open} aria-controls="pf-filters-block" onClick={() => setFiltersOpen(!open)} data-testid="filters-toggle">
          {tx('الفلاتر', 'Filters')}{activeFilters ? ` (${activeFilters})` : ''}
          <span aria-hidden="true">{open ? '▲' : '▼'}</span>
        </button>
        <div id="pf-filters-block" className={`pf-filters${open ? ' is-open' : ''}`} data-testid="filters-block">
        <p className="pf-note">{tx('الفلاتر دي مؤقتة، أما قائمتك والمقارنة والعرض فبيتحفظوا على جهازك.', 'These filters are temporary; your list, compare and view settings are saved on your device.')}</p>
        <ChoiceRow label={tx('القسم', 'Category')} value={cat} onChange={w(setCat)} options={[{ value: 'All', label: tx('كل الأقسام', 'All categories') }, ...catMeta.map((c) => ({ value: c.key, label: c.ar }))]} />
        <ChoiceRow label={tx('السعر', 'Price')} value={price} onChange={w(setPrice)} options={['All', 'Free', 'Freemium', 'Paid', 'Usage-based', 'Open source', 'Enterprise'].map((p) => ({ value: p, label: p === 'All' ? tx('أي سعر', 'Any price') : P[p] }))} />
        <ChoiceRow label={tx('العربي', 'Arabic')} value={arabic} onChange={w(setArabic)} options={[{ value: 'n', label: tx('الكل', 'All') }, { value: 'y', label: tx('مدعوم', 'Supported') }]} />
        <ChoiceRow label={tx('متاح على', 'Available on')} value={plat} onChange={w(setPlat)} options={[{ value: 'All', label: tx('أي منصة', 'Any platform') }, { value: 'android', label: 'Android' }, { value: 'ios', label: 'iOS' }, { value: 'desktop', label: tx('كمبيوتر', 'Desktop') }]} />
        <ChoiceRow label={tx('النوع', 'Type')} value={only} onChange={w(setOnly)} options={[{ value: 'all', label: tx('كل الأدوات', 'All tools') }, { value: 'guide', label: tx('اللي ليها دليل', 'Has a guide') }, { value: 'fav', label: tx('قائمتي', 'My list') }]} />
        <ChoiceRow label={tx('الترتيب', 'Sort')} value={sort} onChange={w(setSort)} options={[{ value: 'id', label: tx('الترتيب الأصلي', 'Original order') }, { value: 'name', label: tx('أبجدي', 'Alphabetical') }, { value: 'guide', label: tx('الأدلة أولًا', 'Guides first') }]} />
        <div className="pf-views">
          <div className="pf-tne-row">
            <input className="pf-tne-in" value={viewName} maxLength={30} placeholder={tx('اسم العرض (مثال: أدوات مجانية للعربي)', 'View name (e.g. free Arabic tools)')} onChange={(e) => setViewName(e.target.value)} />
            <button type="button" className="pf-bb" onClick={() => { const v = viewName.trim(); if (v) { s.addView({ name: v, q, cat, price, arabic, plat, only, sort }); setViewName(''); } }} disabled={s.views.length >= 10}>{tx('احفظ العرض الحالي', 'Save current view')}</button>
          </div>
          {s.views.length > 0 && <div className="pf-tne">{s.views.map((v) => <span key={v.name} className="pf-tag pf-t-all pf-tne-tag"><button type="button" className="pf-view-go" onClick={() => { setQ(v.q); setCat(v.cat); setPrice(v.price); setArabic(v.arabic); setPlat(v.plat); setOnly(v.only); setSort(v.sort); setShown(40); }}><bdi>{v.name}</bdi></button><button type="button" aria-label={tx(`احذف عرض ${v.name}`, `Delete view ${v.name}`)} onClick={() => s.delView(v.name)}>×</button></span>)}</div>}
        </div>
        <div className="pf-row">
          <FileButton variant="secondary" onClick={reset}>{tx('إعادة ضبط الفلاتر', 'Reset filters')}</FileButton>
          <FileButton variant="secondary" onClick={() => s.setPrefs({ ...s.prefs, view: s.prefs.view === 'cards' ? 'compact' : 'cards' })}>{s.prefs.view === 'cards' ? tx('عرض مضغوط', 'Compact view') : tx('عرض مفصل', 'Detailed view')}</FileButton>
          <FileButton variant="secondary" onClick={() => s.setPrefs({ ...s.prefs, big: !s.prefs.big })}>{s.prefs.big ? tx('خط عادي', 'Normal font') : tx('خط أكبر', 'Bigger font')}</FileButton>
        </div>
        </div>
        {s.msg ? <p className="lib-meta">{s.msg}</p> : null}
        <div className="lib-head">
          <p className="lib-count">{tx(`${out.length} من ${s.merged.filter((t) => !s.hidden.includes(t.id)).length} أداة`, `${out.length} of ${s.merged.filter((t) => !s.hidden.includes(t.id)).length} tools`)}</p>
          <BulkBar ids={out.map((t) => t.id)} mode="browse" />
        </div>
        {out.length === 0 && <p className="lib-empty">{tx('مفيش نتيجة. جرّب إعادة ضبط الفلاتر.', 'No results. Try resetting the filters.')}</p>}
        <ol className="lib-list">{out.slice(0, shown).map((t) => <ToolCard key={t.id} t={t} />)}</ol>
        {shown < out.length && <FileButton variant="secondary" onClick={() => setShown(shown + 60)}>{tx(`عرض المزيد (فاضل ${out.length - shown})`, `Show more (${out.length - shown} left)`)}</FileButton>}
      </Group>
    </>
  );
}
