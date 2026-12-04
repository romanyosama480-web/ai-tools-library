// Derived deep-analysis lookups: merged deep entries + December-2026 map (v3) grouped by category.
import { tools } from '../data/tools';
import { catMeta } from '../data/meta';
import { deepA, type Deep } from '../data/deepA';
import { deepB } from '../data/deepB';
import { deepC } from '../data/deepC';
import { deepD } from '../data/deepD';
import { cats as v3cats } from '../data/v3';
import { toolById } from './lookup';

export const deepDIds = new Set(deepD.map((x) => x.id));
export const deep: Deep[] = [...[...deepA, ...deepB, ...deepC].filter((x) => !deepDIds.has(x.id)), ...deepD];
export const v3map: Record<string, string> = { assistants: 'Assistants', open: 'Open source and self-hosted', search: 'Search', study: 'Education', image: 'Image', video: 'Video', audio: 'Audio', code: 'Coding', builders: 'Vibe coding', agents: 'Agents and automation' };
export const v3ByCat: Record<string, { cat: string; items: (typeof v3cats)[number]['tools'] }[]> = {};
v3cats.forEach((c) => {
  const k = v3map[c.id];
  if (!k) return;
  (v3ByCat[k] = v3ByCat[k] || []).push({ cat: c.title, items: c.tools });
});
export const v3Total = v3cats.reduce((s, c) => s + c.tools.length, 0);
export const deepByCat = (k: string) => deep.filter((d) => (toolById[d.id]?.c || d.cat) === k);
export const deepTotal = deep.length + v3Total;
export { v3cats, tools, catMeta };
