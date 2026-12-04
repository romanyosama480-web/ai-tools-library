import React, { useMemo, useState } from 'react';
import { ChoiceRow, FileButton, Link, TextField } from '../../ui/instinct';
import { type Tool } from '../data/tools';
import { A, P, catByKey, guideIds, slugOf } from '../lib/lookup';
import { T } from '../lib/T';
import { useStore, useTx } from '../state/store';
import { BulkBar, SelBox, StarBtn, TNE } from './parts';

// ---------- Tool list item + filterable browser (used by category/search/custom-cat pages)
const PAGE = 30;
export function ToolItem({ t, showCat }: { t: Tool; showCat?: boolean }) {
  const tx = useTx();
  return (
    <li className="lib-item">
      <div className="lib-top">
        <SelBox id={t.id} />
        <span className="lib-num">{t.id}</span>
        {t.u ? <a className="lib-name" href={t.u} target="_blank" rel="noopener noreferrer"><bdi>{t.n}</bdi></a> : <span className="lib-name"><bdi>{t.n}</bdi></span>}
        <span className="lib-badge">{P[t.p] || t.p}</span>
        <span className="lib-badge">{tx('العربي:', 'Arabic:')} {A[t.a] || t.a}</span>
        {t.retired ? <span className="lib-badge lib-retired">{tx('متوقف كموقع مستقل (1 ديسمبر 2026)', 'Discontinued as a standalone site (December 1, 2026)')}</span> : null}
        {t.sunset ? <span className="lib-badge lib-retired">{t.sunset}</span> : null}
        {t.fresh ? <span className="lib-badge lib-new">{tx('إضافة ديسمبر 2026', 'Added December 2026')}</span> : null}
        {t.src && t.src.startsWith('auto') ? <span className="lib-badge lib-auto">{tx('مسودة تلقائية', 'Auto draft')}</span> : null}
        {t.src === 'user' ? <span className="lib-badge lib-user">{tx('مخصصة', 'Custom')}</span> : null}
      </div>
      <div className="lib-desc"><T s={t.d} /></div>
      {(t.pro || t.con) && (
        <div className="lib-pc">
          {t.pro && <span className="lib-pro"><T s={t.pro} /></span>}
          {t.con && <span className="lib-con"><T s={t.con} /></span>}
        </div>
      )}
      {t.who && <div className="lib-meta">{tx('مناسب لـ:', 'Good for:')} <T s={t.who} /></div>}
      {t.pd && <div className="lib-meta">{tx('السعر:', 'Price:')} <T s={t.pd} /></div>}
      {t.retired && <div className="lib-meta">{tx('بدائل رسمية:', 'Official alternatives:')} <a href="https://www.remove.bg/faq" target="_blank" rel="noopener noreferrer">الويب (Canva)</a> · <a href="https://www.remove.bg/api" target="_blank" rel="noopener noreferrer">الـAPI (Leonardo.Ai)</a></div>}
      {t.note && <div className="lib-meta">{tx('ملاحظة:', 'Note:')} <T s={t.note} /></div>}
      <div className="pf-acts"><StarBtn id={t.id} /></div>
      <TNE id={t.id} />
      {showCat && catByKey[t.c] && <div className="lib-meta"><Link to={`/c/${slugOf(t.c)}`}>{catByKey[t.c].ar}</Link></div>}
    </li>
  );
}


export function ToolBrowser({ list, label }: { list: Tool[]; label: string }) {
  const store = useStore();
  const tx = useTx();
  const [q, setQ] = useState('');
  const [price, setPrice] = useState('All');
  const [arabic, setArabic] = useState(false);
  const [sort, setSort] = useState<string>(store.prefs.sort || 'id');
  const [shown, setShown] = useState(PAGE);
  const out = useMemo(() => {
    const s = q.trim().toLowerCase();
    let r = list.filter((t) => (price === 'All' || t.p === price) && (!arabic || t.a === 'Yes') && (!s || (t.n + ' ' + t.d + ' ' + t.pro + ' ' + t.con + ' ' + t.who + ' ' + (store.tags[t.id] || []).join(' ') + ' ' + (store.notes[t.id] || '')).toLowerCase().includes(s)));
    if (sort === 'name') r = [...r].sort((x, y) => x.n.localeCompare(y.n));
    if (sort === 'guide') r = [...r].sort((x, y) => Number(guideIds.has(y.id)) - Number(guideIds.has(x.id)));
    return r;
  }, [list, q, price, arabic, sort, store.tags, store.notes]);
  return (
    <>
      <TextField label={label} value={q} onChange={(v: string) => { setQ(v); setShown(PAGE); }} />
      <ChoiceRow label={tx('نوع السعر', 'Price type')} value={price} onChange={(v: string) => { setPrice(v); setShown(PAGE); }} options={['All', 'Free', 'Freemium', 'Paid', 'Usage-based', 'Open source', 'Enterprise'].map((p) => ({ value: p, label: p === 'All' ? tx('أي سعر', 'Any price') : P[p] }))} />
      <ChoiceRow label={tx('دعم العربي', 'Arabic support')} value={arabic ? 'y' : 'n'} onChange={(v: string) => { setArabic(v === 'y'); setShown(PAGE); }} options={[{ value: 'n', label: tx('الكل', 'All') }, { value: 'y', label: tx('العربي مدعوم', 'Arabic supported') }]} />
      <ChoiceRow label={tx('الترتيب', 'Sort')} value={sort} onChange={(v: string) => { setSort(v); setShown(PAGE); }} options={[{ value: 'id', label: tx('حسب الرقم', 'By number') }, { value: 'name', label: tx('أبجدي بالاسم', 'By name') }, { value: 'guide', label: tx('أصحاب الأدلة أولًا', 'Guided tools first') }]} />
      <p className="lib-count">{tx(`${out.length} من ${list.length}`, `${out.length} of ${list.length}`)}</p>
      {out.length === 0 && <p className="lib-empty">{tx('مفيش أداة مطابقة. شيل فلتر أو غيّر كلمة البحث.', 'No matching tool. Remove a filter or change the search word.')}</p>}
      <BulkBar ids={out.map((t) => t.id)} mode="browse" />
      <ol className="lib-list">{out.slice(0, shown).map((t) => <ToolItem key={t.id} t={t} showCat={label === tx('بحث عام', 'General search')} />)}</ol>
      {shown < out.length && <FileButton variant="secondary" onClick={() => setShown(shown + 60)}>{tx(`عرض المزيد (فاضل ${out.length - shown})`, `Show more (${out.length - shown} left)`)}</FileButton>}
    </>
  );
}

