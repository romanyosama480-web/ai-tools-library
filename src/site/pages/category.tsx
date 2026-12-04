import React from 'react';
import { Callout, Group, Heading, Link, Paragraph, Table } from '../../ui/instinct';
import { catMeta, type CatMeta } from '../data/meta';
import { deepByCat, v3ByCat } from '../lib/deep';
import { slugOf } from '../lib/lookup';
import { T } from '../lib/T';
import { useStore, useTx, type CCat } from '../state/store';
import { ToolBrowser } from '../components/browse';
import { DeepCard, V3Card } from '../components/deepcards';

// ---------- Category pages (built-in + custom)
export function CategoryPage({ c, i }: { c: CatMeta; i: number }) {
  const store = useStore();
  const tx = useTx();
  const list = store.merged.filter((t) => t.c === c.key && !store.hidden.includes(t.id));
  const dd = deepByCat(c.key);
  const v3 = v3ByCat[c.key] || [];
  const prev = catMeta[i - 1];
  const next = catMeta[i + 1];
  return (
    <>
      <Group label={tx(`${list.length} أداة في القسم`, `${list.length} tools in this category`)} heading={c.ar}>
        <Paragraph><T s={c.intro} /></Paragraph>
        <Callout title={tx('رأيي في القسم', 'My take on this category')} tone="note"><T s={c.pick} /></Callout>
      </Group>
      {dd.length > 0 && (
        <Group label={tx(`${dd.length} أدوات بتحليل كامل`, `${dd.length} tools fully analyzed`)} heading={tx('التحليل المعمّق', 'Deep dive')}>
          <Table
            caption={tx('مقارنة بنفس المعايير', 'Compared by the same criteria')}
            options={dd.map((d) => ({ number: d.id, name: d.n }))}
            rows={[
              { label: tx('الأفضل لـ', 'Best for'), values: dd.map((d) => d.best) },
              { label: tx('التسعير', 'Pricing'), values: dd.map((d) => d.price) },
              { label: tx('العربي', 'Arabic'), values: dd.map((d) => d.ar) },
              { label: tx('أقوى نقطة', 'Strongest point'), values: dd.map((d) => d.pros[0]) },
              { label: tx('أضعف نقطة', 'Weakest point'), values: dd.map((d) => d.cons[0]) },
            ]}
          />
          {dd.map((d) => <DeepCard key={d.id} d={d} />)}
        </Group>
      )}
      {v3.length > 0 && (
        <Group label={tx('من خريطة ديسمبر 2026', 'From the December 2026 map')} heading={tx('أحدث الأسماء والإصدارات', 'Newest names and releases')}>
          {v3.map((s) => (
            <div key={s.cat}>
              <Heading sub={tx(`${s.items.length} مدخل`, `${s.items.length} entries`)}>{s.cat}</Heading>
              {s.items.map((t) => <V3Card key={t.name} t={t} />)}
            </div>
          ))}
        </Group>
      )}
      <Group label={tx('كل الأدوات', 'All tools')} heading={tx(`الكتالوج الكامل للقسم (${list.length})`, `Full category catalog (${list.length})`)}>
        <ToolBrowser list={list} label={tx(`بحث في ${c.ar}`, `Search in ${c.ar}`)} />
      </Group>
      <div className="lib-prevnext">
        {prev ? <Link className="file-button is-compact" data-variant="secondary" to={`/c/${slugOf(prev.key)}`}>{tx('السابق:', 'Previous:')} {prev.ar}</Link> : <span />}
        {next ? <Link className="file-button is-compact" data-variant="secondary" to={`/c/${slugOf(next.key)}`}>{tx('التالي:', 'Next:')} {next.ar}</Link> : <span />}
      </div>
    </>
  );
}



export function CustomCatPage({ c }: { c: CCat }) {
  const store = useStore();
  const tx = useTx();
  const list = store.merged.filter((t) => t.c === c.key && !store.hidden.includes(t.id));
  return (
    <Group label={`${list.length} أداة في القسم`} heading={c.ar}>
      <Paragraph>{tx('قسم مخصص أضفته بنفسك من الإعدادات. تقدر تضيف وتعدل أدواته من صفحة الإعدادات.', 'A custom category you added yourself in Settings. You can add and edit its tools from the Settings page.')}</Paragraph>
      <ToolBrowser list={list} label={`بحث في ${c.ar}`} />
    </Group>
  );
}

