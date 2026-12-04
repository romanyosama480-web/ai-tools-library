import React from 'react';

export const LATIN = /([A-Za-z0-9][A-Za-z0-9.+&'\-\/$]*(?:[ ]+[A-Za-z0-9][A-Za-z0-9.+&'\-\/$]*)*)/g;
export function T({ s }: { s: string }) {
  if (!/[\u0600-\u06FF]/.test(s)) return <span dir="ltr" className="pf-ltr">{s}</span>;
  return <>{s.split(LATIN).map((p, i) => (i % 2 === 1 ? <bdi key={i}>{p}</bdi> : p))}</>;
}
// related graph, made symmetric
