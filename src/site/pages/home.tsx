import React from 'react';
import { useStore } from '../state/store';
import { Catalogue } from '../components/catalogue';

// ---------- Home: the catalogue, nothing above it but the toolbar.
export function Home() {
  const store = useStore();
  const list = store.merged.filter((t) => !store.hidden.includes(t.id));
  return <Catalogue list={list} />;
}
