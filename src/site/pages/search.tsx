import React from 'react';
import { Group, Paragraph } from '../../ui/instinct';
import { tools } from '../data/tools';
import { useStore, useTx } from '../state/store';
import { ToolBrowser } from '../components/browse';

// ---------- Global search page
export function SearchPage() {
  const store = useStore();
  const tx = useTx();
  const list = store.merged.filter((t) => !store.hidden.includes(t.id));
  return (
    <Group label={tx(`${tools.length} أداة`, `${tools.length} tools`)} heading={tx('بحث في كل الأدوات', 'Search all tools')}>
      <Paragraph>{tx('دوّر بالاسم أو بالاستخدام، مثلًا: ترجمة، فيديو، PDF، محاسبة. النتيجة بتظهر القسم تحت كل أداة.', 'Search by name or use, for example: translation, video, PDF, accounting. Results show the category under each tool.')}</Paragraph>
      <ToolBrowser list={list} label={tx('بحث عام', 'General search')} />
    </Group>
  );
}

