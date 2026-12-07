import React from 'react';
import { useStore } from '../state/store';
import { Catalogue } from '../components/catalogue';
import { useTx } from '../state/store';

// ---------- Home: the catalogue, nothing above it but the toolbar.
export function Home() {
  const store = useStore();
  const tx = useTx();
  const list = store.merged.filter((t) => !store.hidden.includes(t.id));
  return <Catalogue nav list={list} title={tx('أدوات الذكاء الاصطناعي', 'AI tools')} />;
}
