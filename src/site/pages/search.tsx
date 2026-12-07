import React from 'react';
import { Group, Paragraph } from '../../ui/instinct';
import { tools } from '../data/tools';
import { useStore, useTx } from '../state/store';
import { Catalogue } from '../components/catalogue';

// ---------- Global search page
export function SearchPage() {
  const store = useStore();
  const tx = useTx();
  const list = store.merged.filter((t) => !store.hidden.includes(t.id));
  const [iq] = React.useState(() => {
    try { const v = sessionStorage.getItem('eai.q') || ''; sessionStorage.removeItem('eai.q'); return v; } catch { return ''; }
  });
  return (
    <Group nav label={tx(`${tools.length} أداة`, `${tools.length} tools`)} heading={tx('بحث في كل الأدوات', 'Search all tools')}>
      <Paragraph>{tx('دوّر بالاسم أو بالاستخدام، مثلًا: ترجمة، فيديو، PDF، محاسبة. النتيجة بتظهر القسم تحت كل أداة.', 'Search by name or use, for example: translation, video, PDF, accounting. Results show the category under each tool.')}</Paragraph>
      <Catalogue list={list} initialQuery={iq} />
    </Group>
  );
}

