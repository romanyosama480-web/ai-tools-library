import React from 'react';
import { FileButton, Group, Link } from '../../ui/instinct';
import { type Tool } from '../data/tools';
import { models } from '../data/content';
import { A, P, catAr, coOfTool, guideById, toolPath } from '../lib/lookup';
import { T } from '../lib/T';
import { useStore, useTx } from '../state/store';
import { platformsOf } from '../components/parts';

// ---------- Compare
export function ComparePage() {
  const s = useStore();
  const tx = useTx();
  const list = s.cmp.map((i) => s.byId(i)).filter(Boolean) as Tool[];
  const rows: [string, (t: Tool) => React.ReactNode][] = [
    [tx('القسم', 'Category'), (t) => catAr[t.c] || t.c],
    [tx('الشركة', 'Company'), (t) => coOfTool[t.id]?.n || '-'],
    [tx('السعر', 'Price'), (t) => P[t.p] || t.p],
    [tx('تفاصيل السعر', 'Price details'), (t) => t.pd || '-'],
    [tx('العربي', 'Arabic'), (t) => A[t.a] || t.a],
    [tx('المنصات', 'Platforms'), (t) => [tx('ويب', 'Web'), ...platformsOf(guideById[t.id], tx('كمبيوتر', 'Desktop'))].join(tx('، ', ', '))],
    [tx('ميزة', 'Strength'), (t) => t.pro || '-'],
    [tx('عيب', 'Weakness'), (t) => t.con || '-'],
    [tx('مناسب لـ', 'Good for'), (t) => t.who || '-'],
    [tx('الموديلات', 'Models'), (t) => guideById[t.id]?.models.join(tx('، ', ', ')) || '-'],
  ];
  return (
    <Group nav label={tx('حتى 4 أدوات', 'Up to 4 tools')} heading={tx('المقارنة', 'Compare')}>
      {list.length === 0 && <p className="lib-empty">{tx('ضيف أدوات بزر قارن من الاستكشاف أو من صفحة أي أداة. الاختيار بيتحفظ على جهازك.', 'Add tools with the Compare button from Explore or any tool page. The selection is saved on your device.')}</p>}
      {list.length > 0 && (
        <div className="pf-scroll">
          <table className="pf-table">
            <thead><tr><th></th>{list.map((t) => <th key={t.id}><Link to={toolPath(t.id)}><bdi>{t.n}</bdi></Link></th>)}</tr></thead>
            <tbody>{rows.map(([k, f]) => <tr key={k}><th>{k}</th>{list.map((t) => <td key={t.id}><T s={String(f(t))} /></td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {list.length > 0 && <FileButton variant="secondary" onClick={s.clearCmp}>{tx('مسح المقارنة', 'Clear compare')}</FileButton>}
      <p className="lib-meta">{tx(`${s.cmp.length} من 4 مختارين.`, `${s.cmp.length} of 4 picked.`)} {s.msg}</p>
    </Group>
  );
}
