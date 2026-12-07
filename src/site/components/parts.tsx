import React, { useEffect, useRef, useState } from 'react';
import { FileButton, Link } from '../../ui/instinct';
import { type Tool } from '../data/tools';
import { type Guide } from '../data/platform';
import { A, P, catAr, coOfTool, guideById, slugOf, toolPath } from '../lib/lookup';
import { T } from '../lib/T';
import { Inst, useStore, useTx } from '../state/store';

export const INST: { v: Inst; l: string; en: string }[] = [{ v: 'yes', l: 'مثبت', en: 'Installed' }, { v: 'wip', l: 'جاري التثبيت', en: 'Installing' }, { v: 'no', l: 'غير مثبت', en: 'Not installed' }, { v: 'un', l: 'غير محدد', en: 'Unset' }];
// INST labels: use tx(o.l, o.en) at render time.

export function TNE({ id }: { id: number }) {
  const s = useStore();
  const tx = useTx();
  const [open, setOpen] = useState(false);
  const [tagIn, setTagIn] = useState('');
  const [noteIn, setNoteIn] = useState<string | null>(null);
  const tags = s.tags[id] || [];
  const note = s.notes[id] || '';
  const addTag = () => { const v = tagIn.trim(); if (v) { s.addTag(id, v); setTagIn(''); } };
  return (
    <div className="pf-tne">
      {tags.map((t) => <span key={t} className="pf-tag pf-t-all pf-tne-tag"><bdi>{t}</bdi><button type="button" aria-label={tx(`شيل وسم ${t}`, `Remove tag ${t}`)} onClick={() => s.removeTag(id, t)}>×</button></span>)}
      {note && !open ? <div className="lib-meta pf-tne-note">{tx('ملاحظتك:', 'Your note:')} {note}</div> : null}
      <button type="button" className="pf-bb" aria-expanded={open} aria-controls={`pf-tne-${id}`} onClick={() => setOpen(!open)}>{open ? tx('قفل', 'Close') : (tags.length || note ? tx('وسومك وملاحظتك', 'Your tags and note') : tx('وسم أو ملاحظة', 'Tag or note'))}</button>
      {open && (
        <div className="pf-tne-edit" id={`pf-tne-${id}`}>
          <div className="pf-tne-row">
            <input className="pf-tne-in" value={tagIn} maxLength={30} placeholder={tx('وسم جديد (لحد 30 حرف)', 'New tag (up to 30 chars)')} onChange={(e) => setTagIn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} />
            <button type="button" className="pf-bb" onClick={addTag} disabled={tags.length >= 10}>{tx('أضف الوسم', 'Add tag')}</button>
          </div>
          <textarea className="pf-tne-ta" value={noteIn === null ? note : noteIn} maxLength={500} rows={2} placeholder={tx('ملاحظة خاصة بيك عن الأداة (لحد 500 حرف)', 'Your private note about the tool (up to 500 chars)')} onChange={(e) => setNoteIn(e.target.value)} />
          <button type="button" className="pf-bb" onClick={() => { s.setNote(id, noteIn === null ? note : noteIn); setNoteIn(null); }}>{tx('احفظ الملاحظة', 'Save note')}</button>
        </div>
      )}
    </div>
  );
}

export function StarBtn({ id }: { id: number }) {
  const s = useStore();
  const tx = useTx();
  const fav = s.favs.includes(id);
  return <FileButton variant="secondary" onClick={() => s.toggleFav(id)}>{fav ? tx('★ في قائمتي', '★ In my list') : tx('☆ أضف لقائمتي', '☆ Add to my list')}</FileButton>;
}
export function SelBox({ id }: { id: number }) {
  const s = useStore();
  const tx = useTx();
  const on = s.sel.includes(id);
  return <label className={`pf-selbox${on ? ' is-on' : ''}`}><input type="checkbox" checked={on} onChange={() => s.toggleSel(id)} /><span>{on ? tx('محدد', 'Selected') : tx('تحديد', 'Select')}</span></label>;
}
export function BulkBar({ ids, mode }: { ids: number[]; mode: 'browse' | 'mine' }) {
  const s = useStore();
  const tx = useTx();
  const eff = s.sel.filter((i) => ids.includes(i));
  const all = ids.length > 0 && eff.length === ids.length;
  const inList = eff.filter((i) => s.favs.includes(i));
  const act = (a: string) => s.bulk(a, a === 'add' ? eff.filter((i) => !s.favs.includes(i)) : eff);
  // Selection mode is opt-in: a person says they want to select, then the toolbar appears.
  // It also opens on its own the moment a card checkbox is ticked, so that path still works.
  const [on, setOn] = useState(false);
  const open = on || eff.length > 0;
  const done = () => { setOn(false); s.setSel(s.sel.filter((i) => !ids.includes(i))); };
  // The control that opens selection mode stays in place and is also the way out of it, so the
  // same tap that opened the toolbar closes it. A ticked card still opens it on its own.
  return (
    <>
      <div className="pf-bulk-head">
        <button
          type="button"
          className={`pf-bb${open ? ' is-on' : ''}`}
          data-testid="select-toggle"
          aria-expanded={open}
          aria-controls="pf-bulk-toolbar"
          onClick={() => (open ? done() : setOn(true))}
        >{open ? tx('قفل', 'Close') : tx('تحديد', 'Select')}</button>
      </div>
      {open && (
      <div className="pf-bulk" id="pf-bulk-toolbar" role="toolbar" aria-label={tx('تحديد متعدد', 'Multi-select')}>
      <div className="pf-bulk-top">
        <span className="pf-bulk-n">{tx(`محدد ${eff.length} من ${ids.length}`, `${eff.length} of ${ids.length} selected`)}</span>
        <span className="pf-bulk-sel">
          <button type="button" className="pf-bb" onClick={() => s.setSel(all ? s.sel.filter((i) => !ids.includes(i)) : Array.from(new Set([...s.sel, ...ids])))}>{all ? tx('إلغاء تحديد الكل', 'Deselect all') : tx(`تحديد الكل (${ids.length})`, `Select all (${ids.length})`)}</button>
          <button type="button" className="pf-bb" onClick={() => s.setSel([...s.sel.filter((i) => !ids.includes(i)), ...ids.filter((i) => !s.sel.includes(i))])}>{tx('عكس التحديد', 'Invert selection')}</button>
          <button type="button" className="pf-bb" data-testid="select-done" onClick={done}>{tx('إنهاء التحديد', 'Done selecting')}</button>
        </span>
      </div>
      {eff.length > 0 && (
        <div className="pf-bulk-act">
          {mode === 'browse' ? (
            <button type="button" className="pf-ba pf-ba-main" onClick={() => act('add')}>{tx(`★ أضف ${eff.length} لقائمتي`, `★ Add ${eff.length} to my list`)}</button>
          ) : (
            <>
              <span className="pf-bulk-lab">{tx('انقل المحدد إلى:', 'Move selected to:')}</span>
              {INST.map((o) => <button key={o.v} type="button" className={`pf-ba pf-ba-${o.v}`} onClick={() => act(o.v)}>{tx(o.l, o.en)}</button>)}
              <button type="button" className="pf-ba pf-ba-del" onClick={() => act('remove')}>{tx(`حذف من قائمتي (${inList.length})`, `Remove from my list (${inList.length})`)}</button>
            </>
          )}
        </div>
      )}
      </div>
      )}
    </>
  );
}
export function RoList({ cat, list, byId }: { cat: string; list: number[]; byId: (i: number) => Tool }) {
  const s = useStore();
  const tx = useTx();
  const [pick, setPick] = useState<number | null>(null);
  const ref = useRef<HTMLOListElement>(null);
  const latest = useRef({ list, moveTo: s.moveTo });
  latest.current = { list, moveTo: s.moveTo };
  useEffect(() => {
    const ol = ref.current;
    if (!ol) return;
    type D = { id: number; li: HTMLElement; idx: number; drop: number };
    let drag: D | null = null;
    let pend: { id: number; li: HTMLElement; x: number; y: number } | null = null;
    let timer: number | undefined;
    const rows = () => Array.from(ol.querySelectorAll<HTMLElement>('li.pf-ro-row'));
    const clear = () => rows().forEach((x) => x.classList.remove('pf-drop-before', 'pf-drop-after'));
    const begin = (li: HTMLElement, id: number) => {
      const idx = latest.current.list.indexOf(id);
      drag = { id, li, idx, drop: idx };
      li.classList.add('pf-dragging');
      try { if (navigator.vibrate) navigator.vibrate(15); } catch (_) { /* ignore */ }
    };
    const update = (y: number) => {
      if (!drag) return;
      const others = rows().filter((x) => x !== drag!.li);
      let n = 0;
      others.forEach((x) => { const r = x.getBoundingClientRect(); if (y > r.top + r.height / 2) n++; });
      drag.drop = n;
      clear();
      if (others.length) { if (n < others.length) others[n].classList.add('pf-drop-before'); else others[others.length - 1].classList.add('pf-drop-after'); }
    };
    const end = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      clear();
      d.li.classList.remove('pf-dragging');
      if (d.drop !== d.idx) latest.current.moveTo(cat, latest.current.list, d.id, d.drop);
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const tg = e.target as HTMLElement;
      const li = tg.closest('li.pf-ro-row') as HTMLElement | null;
      if (!li) return;
      const id = Number(li.dataset.id);
      if (tg.closest('.pf-grip2')) { e.preventDefault(); begin(li, id); }
      else if (!tg.closest('button')) {
        pend = { id, li, x: e.touches[0].clientX, y: e.touches[0].clientY };
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { if (pend) { begin(pend.li, pend.id); pend = null; } }, 420);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      if (drag) { if (e.cancelable) e.preventDefault(); update(t.clientY); }
      else if (pend && (Math.abs(t.clientY - pend.y) > 8 || Math.abs(t.clientX - pend.x) > 8)) { window.clearTimeout(timer); pend = null; }
    };
    const onTouchEnd = () => { window.clearTimeout(timer); pend = null; end(); };
    const onPtrDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      const tg = e.target as HTMLElement;
      const li = tg.closest('li.pf-ro-row') as HTMLElement | null;
      if (!li || !tg.closest('.pf-grip2')) return;
      e.preventDefault();
      begin(li, Number(li.dataset.id));
      const mv = (ev: PointerEvent) => update(ev.clientY);
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); end(); };
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    };
    const noMenu = (e: Event) => e.preventDefault();
    ol.addEventListener('touchstart', onTouchStart, { passive: false });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('touchcancel', onTouchEnd);
    ol.addEventListener('pointerdown', onPtrDown);
    ol.addEventListener('contextmenu', noMenu);
    return () => {
      window.clearTimeout(timer);
      ol.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
      ol.removeEventListener('pointerdown', onPtrDown);
      ol.removeEventListener('contextmenu', noMenu);
    };
  }, [cat]);
  const go = (id: number, p: number) => s.moveTo(cat, list, id, p);
  const pi = pick == null ? -1 : list.indexOf(pick);
  const slot = (k: number) => {
    if (pick == null || pi < 0) return null;
    const final = k > pi ? k - 1 : k;
    if (final === pi) return null;
    return <li key={`slot${k}`} className="pf-ro-slot"><button type="button" className="pf-slot-b" onClick={() => { go(pick, final); setPick(null); }}>{tx(`⬇ انقل هنا (مكان رقم ${final + 1})`, `⬇ Move here (position ${final + 1})`)}</button></li>;
  };
  return (
    <>
      <p className="lib-meta pf-ro-hint">{tx('3 طرق: اسحب ⠿ بإيدك، أو اضغط مطولًا على أي سطر واسحبه، أو اضغط على الأداة (أو "حدد") واختار "انقل هنا". ▲ ▼ بتنقل خطوة خطوة.', '3 ways: drag the ⠿ handle, long-press any row and drag, or tap the tool (or "Pick") then choose "Move here". ▲ ▼ move one step at a time.')}</p>
      {pick != null && <div className="pf-pickbar"><span>{tx('محدد للنقل:', 'Picked to move:')} <bdi>{byId(pick).n}</bdi>. {tx('اختار "انقل هنا" في المكان اللي عايزه.', 'Choose "Move here" where you want it.')}</span><button type="button" className="pf-bb" onClick={() => setPick(null)}>{tx('إلغاء', 'Cancel')}</button></div>}
      <ol className="pf-ro" ref={ref}>
        {list.flatMap((id, k) => [slot(k), (
          <li key={id} className={`pf-ro-row${pick === id ? ' is-picked' : ''}`} data-pfcat={cat} data-id={id}>
            <button type="button" className="pf-grip2" aria-label={tx(`اسحب ${byId(id).n} لتغيير ترتيبه`, `Drag ${byId(id).n} to reorder`)}>⠿</button>
            <span className="lib-num">{k + 1}</span>
            <span className="lib-name" onClick={() => setPick(pick === id ? null : id)}><bdi>{byId(id).n}</bdi></span>
            <button type="button" className={`pf-bb pf-pick${pick === id ? ' is-on' : ''}`} onClick={() => setPick(pick === id ? null : id)}>{pick === id ? tx('محدد ✓', 'Picked ✓') : tx('حدد', 'Pick')}</button>
            <span className="pf-mover-sm">
              <button type="button" className="pf-bb" disabled={k === 0} onClick={() => go(id, k - 1)} aria-label={tx('فوق', 'Up')}>▲</button>
              <button type="button" className="pf-bb" disabled={k === list.length - 1} onClick={() => go(id, k + 1)} aria-label={tx('تحت', 'Down')}>▼</button>
            </span>
          </li>
        )]).concat(slot(list.length) ? [slot(list.length)] : [])}
      </ol>
    </>
  );
}
export function InstPick({ id }: { id: number }) {
  const s = useStore();
  const tx = useTx();
  const cur: Inst = s.inst[id] || 'un';
  return (
    <span className="pf-inst" role="group" aria-label={tx('حالة التثبيت', 'Install status')}>
      {INST.map((o) => <button key={o.v} type="button" className={`pf-inst-b pf-inst-${o.v}${cur === o.v ? ' is-on' : ''}`} aria-pressed={cur === o.v} onClick={() => s.setInst(id, o.v)}>{tx(o.l, o.en)}</button>)}
    </span>
  );
}

// ---------- small parts
export function LinkBtn({ href, children, ok }: { href: string; children: React.ReactNode; ok?: string }) {
  return (
    <a className="file-button is-compact pf-link" data-variant="secondary" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      {ok === '200' ? <span className="pf-ok"> ✓</span> : null}
    </a>
  );
}
export function Actions({ id }: { id: number }) {
  const s = useStore();
  const tx = useTx();
  const fav = s.favs.includes(id);
  const c = s.cmp.includes(id);
  return (
    <span className="pf-acts">
      <FileButton variant="secondary" onClick={() => s.toggleFav(id)}>{fav ? tx('★ في قائمتي', '★ In my list') : tx('☆ أضف لقائمتي', '☆ Add to my list')}</FileButton>
      <FileButton variant="secondary" onClick={() => s.toggleCmp(id)}>{c ? tx('✓ في المقارنة', '✓ In compare') : s.cmp.length >= 4 ? tx('المقارنة ممتلئة (4)', 'Compare full (4)') : tx('⇄ قارن', '⇄ Compare')}</FileButton>
    </span>
  );
}
export function Chips({ ids }: { ids: number[] }) {
  const s = useStore();
  return (
    <div className="pf-chips">
      {ids.map((i) => s.byId(i) && <Link key={i} className="pf-chip" to={toolPath(i)}><bdi>{s.byId(i)!.n}</bdi></Link>)}
    </div>
  );
}
export function platformsOf(g?: Guide, desktop = 'كمبيوتر') {
  const p: string[] = [];
  if (!g) return p;
  if (g.android) p.push('Android');
  if (g.ios) p.push('iOS');
  if (g.desktop) p.push(desktop);
  return p;
}

// ---------- cards used in lists
export function ToolCard({ t, mine, num, ctrl, cat }: { t: Tool; mine?: boolean; num?: number; ctrl?: React.ReactNode; cat?: string }) {
  const s = useStore();
  const tx = useTx();
  const g = guideById[t.id];
  const co = coOfTool[t.id];
  const compact = s.prefs.view === 'compact';
  return (
    <li className="lib-item pf-card" data-pfcat={cat}>
      <div className="lib-top">
        <SelBox id={t.id} />
        <span className="lib-num">{num ?? t.id}</span>
        {t.src === 'user' ? <span className="lib-name"><bdi>{t.n}</bdi></span> : <Link className="lib-name" to={toolPath(t.id)}><bdi>{t.n}</bdi></Link>}
        {t.src === 'user' ? <span className="lib-badge lib-user">{tx('مخصصة', 'Custom')}</span> : null}
        <span className="lib-badge">{P[t.p] || t.p}</span>
        <span className="lib-badge">{tx('العربي:', 'Arabic:')} {A[t.a] || t.a}</span>
        {g ? <span className="lib-badge pf-guide">{tx('دليل كامل', 'Full guide')}</span> : null}
        {platformsOf(g, tx('كمبيوتر', 'Desktop')).map((p) => <span key={p} className="lib-badge">{p}</span>)}
        {t.retired ? <span className="lib-badge lib-retired">{tx('متوقف كموقع مستقل', 'Discontinued as a standalone site')}</span> : null}
        {t.sunset ? <span className="lib-badge lib-retired">{t.sunset}</span> : null}
        {t.src && t.src.startsWith('auto') ? <span className="lib-badge lib-auto">{tx('مسودة تلقائية', 'Auto draft')}</span> : null}
      </div>
      {!compact && <div className="lib-desc"><T s={t.d} /></div>}
      {!compact && t.note ? <div className="lib-meta"><T s={t.note} /></div> : null}
      {!compact && (co || t.c) && <div className="lib-meta">{co ? <>{tx('الشركة:', 'Company:')} <Link to={`/co/${co.id}`}>{co.n}</Link> · </> : null}{t.c ? <>{tx('القسم:', 'Category:')} <Link to={`/c/${slugOf(t.c)}`}>{catAr[t.c] || s.ccats.find((x) => x.key === t.c)?.ar || t.c}</Link></> : <>{tx('بدون قسم', 'No category')}</>}</div>}
      {mine ? <><div className="pf-mine-row"><InstPick id={t.id} /><StarBtn id={t.id} /></div>{ctrl}</> : <Actions id={t.id} />}
      <TNE id={t.id} />
    </li>
  );
}
