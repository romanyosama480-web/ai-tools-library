import React, { useMemo, useRef, useState } from 'react';
import { Callout, FileButton, Group, Link } from '../../ui/instinct';
import { type Tool } from '../data/tools';
import { catMeta } from '../data/meta';
import { catAr, edges, toolById, toolPath } from '../lib/lookup';
import { CCat, Inst, SavedView, useStore, useTx } from '../state/store';
import { BulkBar, RoList, ToolCard } from '../components/parts';

// ---------- My list

export function Backup() {
  const s = useStore();
  const tx = useTx();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const doExport = () => {
    const data = { app: 'eai-world', version: 2, exported: new Date().toISOString(), favs: s.favs, inst: s.inst, cmp: s.cmp, prefs: s.prefs, ord: s.ord, custom: s.custom, hidden: s.hidden, ccats: s.ccats, hcats: s.hcats, tags: s.tags, notes: s.notes, views: s.views };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'eai-world-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg(tx('اتنزل ملف النسخة الاحتياطية. احتفظ بيه — لو مسحت بيانات المتصفح أو غيّرت جهازك، استرجع منه كل حاجة.', 'The backup file downloaded. Keep it: if you clear browser data or change devices, you can restore everything from it.'));
  };
  const doImport = (f: File) => {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(String(rd.result));
        if (!d || !Array.isArray(d.favs)) throw new Error('bad');
        s.setPrefs({ ...(d.prefs || { view: 'cards', big: false }) });
        const dc = (Array.isArray(d.custom) ? (d.custom as Tool[]).filter((t) => t && typeof t.n === 'string' && typeof t.id === 'number' && t.id >= 900000).map((t) => ({ ...({ pro: '', con: '', pd: '', note: '', who: '', u: '', d: '', p: 'Free', a: 'Unknown', c: '', src: 'user' } as Partial<Tool>), ...t } as Tool)) : []);
        s.setCustomAll(dc);
        if (Array.isArray(d.ccats)) s.setCcatsAll((d.ccats as CCat[]).filter((c) => c && typeof c.key === 'string' && typeof c.ar === 'string'));
        if (Array.isArray(d.hidden)) s.setHiddenAll((d.hidden as number[]).filter((i) => toolById[i]));
        if (Array.isArray(d.hcats)) s.setHcatsAll((d.hcats as string[]).filter((k) => catAr[k]));
        if (d.tags && typeof d.tags === 'object') { const vt: Record<number, string[]> = {}; Object.entries(d.tags as Record<string, unknown>).forEach(([k2, v2]) => { const id = +k2; if (ok(id) && Array.isArray(v2)) { const clean = (v2 as unknown[]).filter((x) => typeof x === 'string').map((x) => (x as string).slice(0, 30)).slice(0, 10); if (clean.length) vt[id] = clean; } }); s.setTagsAll(vt); }
        if (d.notes && typeof d.notes === 'object') { const vn: Record<number, string> = {}; Object.entries(d.notes as Record<string, unknown>).forEach(([k2, v2]) => { const id = +k2; if (ok(id) && typeof v2 === 'string' && (v2 as string).trim()) vn[id] = (v2 as string).slice(0, 500); }); s.setNotesAll(vn); }
        if (Array.isArray(d.views)) s.setViewsAll((d.views as SavedView[]).filter((v) => v && typeof v.name === 'string').slice(0, 10));
        const cMap: Record<number, Tool> = Object.fromEntries(dc.map((t) => [t.id, t]));
        const ok = (i: number) => toolById[i] || cMap[i];
        const cur = new Set(s.favs);
        const want = new Set((d.favs as number[]).filter(ok));
        s.bulk('add', [...want].filter((i) => !cur.has(i)));
        s.bulk('remove', [...cur].filter((i) => !want.has(i)));
        Object.entries(d.inst || {}).forEach(([k, v]) => { if (ok(+k) && ['yes', 'wip', 'no', 'un'].includes(v as string)) s.setInst(+k, v as Inst); });
        (d.cmp || []).forEach((i: number) => { if (ok(i)) s.toggleCmp(i); });
        s.resetOrd();
        Object.entries(d.ord || {}).forEach(([cat, list]) => {
          let cur2: number[] = [];
          (list as number[]).forEach((id, pos) => { if (ok(id)) { s.moveTo(cat, cur2, id, pos); cur2 = [...cur2, id]; } });
        });
        setMsg(tx('اتسترجعت النسخة: قايمتك وحالات التثبيت والترتيب والإعدادات رجعوا.', 'Backup restored: your list, install states, ordering and settings are back.'));
      } catch { setMsg(tx('الملف ده مش نسخة احتياطية صالحة.', 'This file is not a valid backup.')); }
    };
    rd.readAsText(f);
  };
  return (
    <div className="pf-backup">
      <div className="pf-mine-row">
        <FileButton variant="secondary" onClick={doExport}>{tx('تنزيل نسخة احتياطية (JSON)', 'Download backup (JSON)')}</FileButton>
        <FileButton variant="secondary" onClick={() => fileRef.current?.click()}>{tx('استرجاع نسخة', 'Restore backup')}</FileButton>
        <input ref={fileRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
      </div>
      {msg && <p className="lib-meta">{msg}</p>}
    </div>
  );
}

export function MyListPage() {
  const s = useStore();
  const tx = useTx();
  const [ro, setRo] = useState<string | null>(null);
  const [flt, setFlt] = useState<'all' | Inst>('all');
  const mine0 = s.favs.filter((i) => s.byId(i));
  const stOf = (i: number): Inst => s.inst[i] || 'un';
  const mine = (ro || flt === 'all') ? mine0 : mine0.filter((i) => stOf(i) === flt);
  const links = useMemo(() => {
    const r: [number, number][] = [];
    mine.forEach((a) => mine.forEach((b) => { if (a < b && edges[a]?.has(b)) r.push([a, b]); }));
    return r;
  }, [mine.join(',')]);
  const byCat: Record<string, number[]> = {};
  [...mine].sort((a, b) => a - b).forEach((i) => { const t = s.byId(i)!; byCat[t.c] = [...(byCat[t.c] || []), i]; });
  Object.keys(byCat).forEach((c) => {
    const o = (s.ord[c] || []).filter((i) => byCat[c].includes(i));
    byCat[c] = [...o, ...byCat[c].filter((i) => !o.includes(i))];
  });
  const custom = Object.keys(s.ord).some((c) => byCat[c]);
  return (
    <>
      <Backup />
      <Group nav label={tx('على جهازك', 'On your device')} heading={tx('قائمتي', 'My list')}>
        {!s.ready && <p className="lib-meta">{tx('بيتحمل الحفظ...', 'Loading saved data...')}</p>}
        {mine0.length > 0 && mine.length === 0 && <p className="lib-empty">{tx('مفيش أدوات بالحالة دي.', 'No tools with this status.')}</p>}
        {mine0.length === 0 && s.ready && <p className="lib-empty">{tx('لسه فاضية. اضغط "أضف لقائمتي" على أي أداة.', 'Still empty. Tap "Add to my list" on any tool.')}</p>}
        {mine0.length > 0 && <p className="lib-meta pf-sum">{([['all', tx('الكل', 'All'), 'pf-t-all'], ['yes', tx('مثبت', 'Installed'), 'pf-t-yes'], ['wip', tx('جاري التثبيت', 'Installing'), 'pf-t-wip'], ['no', tx('غير مثبت', 'Not installed'), 'pf-t-no'], ['un', tx('غير محدد', 'Unset'), 'pf-t-un']] as [string, string, string][]).map(([v, l, c]) => <button key={v} type="button" aria-pressed={flt === v} disabled={!!ro} className={`pf-tag ${c} pf-tagb${flt === v ? ' is-on' : ''}`} onClick={() => setFlt(v as 'all' | Inst)}>{l} {v === 'all' ? mine0.length : mine0.filter((i) => stOf(i) === v).length}</button>)}{flt !== 'all' && !ro ? <span>{tx(` · معروض ${mine.length} من ${mine0.length}`, ` · showing ${mine.length} of ${mine0.length}`)}</span> : null}</p>}
        {mine0.length > 0 && <BulkBar ids={mine} mode="mine" />}
        {mine.length > 1 && <div className="pf-ordbar"><span>{tx('الترتيب:', 'Order:')} {custom ? tx('مخصص', 'custom') : tx('افتراضي (حسب رقم الأداة)', 'default (by tool number)')}{tx(' · الأرقام بتتحدث مع كل نقل.', ' · Numbers update with every move.')}</span><button type="button" className="pf-bb" disabled={!custom} onClick={() => s.resetOrd()}>{tx('رجوع للترتيب الافتراضي', 'Back to default order')}</button></div>}
        {[...catMeta.map((m) => m.key), ...s.ccats.map((x) => x.key), ...Object.keys(byCat).filter((k) => k && !catAr[k] && !s.ccats.some((x) => x.key === k))].filter((c) => byCat[c]).map((c) => (
          <div key={c} className="pf-mine-cat">
            <h3 className="pf-mine-h">{catAr[c] || s.ccats.find((x) => x.key === c)?.ar || tx('بدون قسم', 'No category')} <span className="pf-mine-n">{byCat[c].length}</span><button type="button" className="pf-bb pf-bb-cat" onClick={() => { const all = byCat[c].every((i) => s.sel.includes(i)); s.setSel(all ? s.sel.filter((i) => !byCat[c].includes(i)) : Array.from(new Set([...s.sel, ...byCat[c]]))); }}>{byCat[c].every((i) => s.sel.includes(i)) ? tx('إلغاء القسم', 'Deselect category') : tx('تحديد القسم', 'Select category')}</button><button type="button" className="pf-bb pf-bb-cat" onClick={() => setRo(ro === c ? null : c)}>{ro === c ? tx('تم', 'Done') : tx('ترتيب بالسحب', 'Drag to reorder')}</button></h3>
            {ro === c ? (
              <>
                <RoList cat={c} list={byCat[c]} byId={(i) => s.byId(i)!} />
              </>
            ) : <ol className="lib-list">{byCat[c].map((i, k) => <ToolCard key={i} t={s.byId(i)!} mine cat={c} num={k + 1} />)}</ol>}
          </div>
        ))}
        {s.msg ? <p className="lib-meta">{s.msg}</p> : null}
      </Group>
      {mine.length > 1 && (
        <Group label={tx('شبكة أدواتك', 'Your tools network')} heading={tx('مين بيرتبط بمين', 'What connects to what')}>
          {links.length === 0 ? <p className="lib-empty">{tx('مفيش علاقات مسجلة بين الأدوات اللي اخترتها.', 'No recorded relationships between your picked tools.')}</p> : (
            <ul className="pf-tree">{links.map(([a, b]) => <li key={a + '-' + b}><Link to={toolPath(a)}><bdi>{toolById[a].n}</bdi></Link> ↔ <Link to={toolPath(b)}><bdi>{toolById[b].n}</bdi></Link></li>)}</ul>
          )}
        </Group>
      )}
      {mine.length > 0 && (
        <Callout title={tx('عايزني أسجّلك في أداة؟', 'Want me to sign you up for a tool?')} tone="note">
          {tx('قولي في المحادثة اسم الأداة. هبعتلك رابط آمن تدخل منه البريد الإلكتروني وكلمة المرور بنفسك وبعد موافقتك على الأداة بس. ممنوع تكتب بياناتك في الصفحة دي.', 'Tell me the tool name in chat. I will send you a secure link where you enter the email and password yourself, and only after your approval for that tool. Never type your credentials on this page.')}
        </Callout>
      )}
    </>
  );
}
