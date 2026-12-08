import React, { useMemo, useState } from 'react';
import { Link } from '../../ui/instinct';
import { SectionsNavHere } from '../../ui/navSlot';
import { Pick } from '../../ui/kit';
import { type Tool, toolsAr } from '../data/tools';
import { dataLang, localizeTool, setDataLang } from '../lib/l10n';
import { A, P, guideById, toolPath } from '../lib/lookup';
import { platformsOf } from './parts';
import { useStore, useTx } from '../state/store';

// The catalogue: a toolbar (count, sort, price filter, view) and a responsive grid
// of tool cards. This is the main area of the home page and of every category page.
const PAGE = 36;

// Search must find the same tools whichever language is on screen, so the haystack carries the
// tool's text in both languages: what the card shows now, the Arabic copy it ships with, and the
// English copy from data/en/tools.json. The card itself still renders in the visitor's language.
const SEARCH_TEXT = new Map<number, string>();
{
  const was = dataLang();
  for (const t of toolsAr) {
    setDataLang('ar'); const ar = localizeTool(t);
    setDataLang('en'); const en = localizeTool(t);
    SEARCH_TEXT.set(t.id, [ar.n, ar.d, ar.pro, ar.con, ar.who, en.n, en.d, en.pro, en.con, en.who]
      .filter(Boolean).join(' ').toLowerCase());
  }
  setDataLang(was);
}
const searchText = (t: Tool) => SEARCH_TEXT.get(t.id) || [t.n, t.d, t.pro, t.con, t.who].filter(Boolean).join(' ').toLowerCase();

const oneLine = (s: string, max = 120) => {
  const first = (s || '').split(/(?<=\.)\s/)[0] || '';
  const cut = first.length > max ? first.slice(0, max).replace(/[\s،,.-]+$/, '') + '…' : first;
  return cut;
};


// One tap anywhere on a card's body opens the tool, on release, with no waiting and no timer.
// What separates a tap from a scroll is the gesture, not a delay: a press that moves past
// DRAG_PX, a press whose page scrolled under it, or a press that lands while the page is still
// coasting from a scroll is not a tap. A press that starts on a link, button, field or label
// belongs to that control. The keyboard path is the card's name link, a real link with a real
// focus ring.
const DRAG_PX = 10;
const COAST_MS = 120;
let lastScrollAt = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { passive: true, capture: true });
}
const tapState = new WeakMap<Element, { x: number; y: number; scrollY: number; moved: boolean; at: number }>();
const isInnerControl = (target: EventTarget | null) =>
  !!(target instanceof Element && target.closest('a, button, input, textarea, select, label, [role="button"], [contenteditable="true"]'));

function onCardPointerDown(e: React.PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  if (isInnerControl(e.target)) { tapState.delete(el); return; }
  tapState.set(el, { x: e.clientX, y: e.clientY, scrollY: window.scrollY, moved: false, at: Date.now() });
}

function onCardPointerMove(e: React.PointerEvent) {
  const st = tapState.get(e.currentTarget as HTMLElement);
  if (!st) return;
  if (Math.abs(e.clientX - st.x) > DRAG_PX || Math.abs(e.clientY - st.y) > DRAG_PX) st.moved = true;
}

function onCardPointerUp(e: React.PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  const st = tapState.get(el);
  tapState.delete(el);
  if (!st) return;
  if (st.moved) return;                                   // the finger travelled: a drag
  if (Math.abs(window.scrollY - st.scrollY) > 2) return;  // the page moved under the press
  if (Date.now() - lastScrollAt < COAST_MS) return;       // still coasting from a scroll
  const id = Number(el.dataset.toolId);
  if (id) window.location.hash = toolPath(id);
}

function onCardPointerCancel(e: React.PointerEvent) {
  tapState.delete(e.currentTarget as HTMLElement);
}

export function Catalogue({ list, title, sub, nav, initialQuery }: { list: Tool[]; title?: React.ReactNode; sub?: React.ReactNode; nav?: boolean; initialQuery?: string }) {
  const store = useStore();
  const tx = useTx();
  const [q, setQ] = useState(initialQuery || '');
  const [price, setPrice] = useState('All');
  const [sort, setSort] = useState('id');
  const [view, setView] = useState<'grid' | 'list'>(store.prefs.view === 'compact' ? 'list' : 'grid');
  const [shown, setShown] = useState(PAGE);

  const out = useMemo(() => {
    const s = q.trim().toLowerCase();
    let r = list.filter((t) => (price === 'All' || t.p === price)
      && (!s || searchText(t).includes(s)));
    if (sort === 'name') r = [...r].sort((x, y) => x.n.localeCompare(y.n));
    if (sort === 'price') r = [...r].sort((x, y) => String(x.p).localeCompare(String(y.p)));
    return r;
  }, [list, q, price, sort]);

  return (
    <section className="cat" data-testid="catalogue">
      {title && <h1 className="cat-title">{title}</h1>}
      {nav ? <SectionsNavHere /> : null}
      {sub && <div className="cat-sub">{sub}</div>}

      <div className="cat-toolbar">
        <span className="cat-count" data-testid="cat-count">{tx(`${out.length} أداة`, `${out.length} tools`)}</span>
        <label className="cat-field">
          <span className="cat-sr">{tx('فلتر بالاسم', 'Filter by name')}</span>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
            placeholder={tx('فلتر بالاسم أو الاستخدام', 'Filter by name or use')} />
        </label>
        <div className="cat-field">
          <span className="cat-sr">{tx('فلتر', 'Filter')}</span>
          <Pick
            ariaLabel={tx('فلتر', 'Filter')}
            buttonLabel={price === 'All' ? tx('فلتر', 'Filter') : `${tx('فلتر', 'Filter')}: ${P[price] || price}`}
            value={price}
            onChange={(v) => { setPrice(v); setShown(PAGE); }}
            options={['All', 'Free', 'Freemium', 'Paid', 'Usage-based', 'Open source', 'Enterprise'].map((p) => ({
              value: p,
              label: p === 'All' ? tx('فلتر', 'Filter') : (P[p] || p),
            }))}
          />
        </div>
        <div className="cat-field">
          <span className="cat-sr">{tx('الترتيب', 'Sort')}</span>
          <Pick
            ariaLabel={tx('الترتيب', 'Sort')}
            value={sort}
            onChange={setSort}
            options={[
              { value: 'id', label: tx('الترتيب: افتراضي', 'Sort: default') },
              { value: 'name', label: tx('الترتيب: الاسم', 'Sort: name') },
              { value: 'price', label: tx('الترتيب: السعر', 'Sort: price') },
            ]}
          />
        </div>
        <div className="cat-view" role="group" aria-label={tx('طريقة العرض', 'View')}>
          <button type="button" className={view === 'grid' ? 'is-on' : ''} onClick={() => setView('grid')} aria-pressed={view === 'grid'}>{tx('شبكة', 'Grid')}</button>
          <button type="button" className={view === 'list' ? 'is-on' : ''} onClick={() => setView('list')} aria-pressed={view === 'list'}>{tx('قائمة', 'List')}</button>
        </div>
      </div>

      {out.length === 0 && store.catalogPending && !q.trim() && price === 'All'
        && <p className="cat-empty" data-testid="catalog-pending">{tx('بنجهّز الأدوات… هتظهر هنا واحدة ورا التانية.', 'Getting the tools ready. They appear here as they arrive.')}</p>}
      {out.length === 0 && !(store.catalogPending && !q.trim() && price === 'All')
        && <p className="cat-empty">{tx('مفيش أداة مطابقة. شيل فلتر أو غيّر كلمة البحث.', 'No matching tool. Remove a filter or change the search word.')}</p>}

      <ul className={view === 'grid' ? 'tgrid' : 'tgrid is-list'} data-testid="tool-grid">
        {out.slice(0, shown).map((t) => {
          const g = guideById[t.id];
          const plats = platformsOf(g, tx('كمبيوتر', 'Desktop')).slice(0, 3);
          return (
            <li
              className="tcard"
              key={t.id}
              data-tool-id={t.id}
              onPointerDown={onCardPointerDown}
              onPointerMove={onCardPointerMove}
              onPointerUp={onCardPointerUp}
              onPointerCancel={onCardPointerCancel}
            >
              <div className="tcard-top">
                <Link className="tcard-name" to={toolPath(t.id)}><bdi>{t.n}</bdi></Link>
                <span className="tcard-price" data-price={t.p}>{P[t.p] || t.p}</span>
              </div>
              <p className="tcard-desc">{oneLine(t.d)}</p>
              <div className="tcard-actions">
                <button type="button" className={store.favs.includes(t.id) ? 'tact is-on' : 'tact'} aria-pressed={store.favs.includes(t.id)} onClick={() => store.toggleFav(t.id)}>
                  {store.favs.includes(t.id) ? tx('في قائمتي', 'In my list') : tx('أضف لقائمتي', 'Add to my list')}
                </button>
                <button type="button" className={store.cmp.includes(t.id) ? 'tact is-on' : 'tact'} aria-pressed={store.cmp.includes(t.id)} onClick={() => store.toggleCmp(t.id)}>
                  {store.cmp.includes(t.id) ? tx('للمقارنة', 'In compare') : tx('قارن', 'Compare')}
                </button>
              </div>
              <div className="tcard-foot">
                {t.a === 'Yes' && <span className="tcard-tag is-ar">{tx('عربي', 'Arabic')}</span>}
                {plats.map((p) => <span className="tcard-tag" key={p}>{p}</span>)}
                {g && <span className="tcard-tag is-guide">{tx('دليل كامل', 'Full guide')}</span>}
              </div>
            </li>
          );
        })}
      </ul>

      {shown < out.length && (
        <button type="button" className="cat-more" onClick={() => setShown(shown + 60)}>
          {tx(`عرض المزيد (فاضل ${out.length - shown})`, `Show more (${out.length - shown} left)`)}
        </button>
      )}
    </section>
  );
}
