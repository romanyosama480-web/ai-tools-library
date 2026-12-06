import { tools, type Tool } from '../data/tools';
import { catMeta, priceAr, arabicAr } from '../data/meta';
import { cos, guides, type Co, type Guide } from '../data/platform';
import { type Prof } from '../data/surfaces';
import { profiles2, profiles2Ids } from '../data/profiles2';
import { profiles as profiles0 } from '../data/surfaces';
import { lazyMap, liveProfiles } from './l10n';

export const profiles: Prof[] = liveProfiles([...profiles0.filter((x) => !profiles2Ids.has(x.id)), ...profiles2]) as Prof[];
export const profById: Record<number, Prof> = lazyMap(() => Object.fromEntries(profiles.map((p) => [p.id, p])));

export const P = priceAr as Record<string, string>;
export const A = arabicAr as Record<string, string>;
// English labels for the two enum fields (price, Arabic support) used in pickers.
export const PEN: Record<string, string> = { Free: 'Free', Freemium: 'Freemium', Paid: 'Paid', 'Usage-based': 'Usage-based', 'Open source': 'Open source', Enterprise: 'Enterprise', Unknown: 'Unknown' };
export const AEN: Record<string, string> = { Yes: 'Yes', Works: 'Works', Partial: 'Partial', No: 'No', Unknown: 'Unknown' };
export const toolById: Record<number, Tool> = lazyMap(() => Object.fromEntries(tools.map((t) => [t.id, t])));
export const guideById: Record<number, Guide> = lazyMap(() => Object.fromEntries(guides.map((g) => [g.id, g])));
export const coById: Record<string, Co> = lazyMap(() => Object.fromEntries(cos.map((c) => [c.id, c])));
export const coOfTool: Record<number, Co> = lazyMap(() => {
  const m: Record<number, Co> = {};
  cos.forEach((c) => c.tools.forEach((t) => (m[t] = c)));
  return m;
});
export const catAr: Record<string, string> = lazyMap(() => Object.fromEntries(catMeta.map((c) => [c.key, c.ar])));
export const slugOf = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const edges: Record<number, Set<number>> = lazyMap(() => {
  const e: Record<number, Set<number>> = {};
  guides.forEach((g) => g.rel.forEach((r) => { (e[g.id] = e[g.id] || new Set()).add(r); (e[r] = e[r] || new Set()).add(g.id); }));
  return e;
});
export const relOf = (id: number) => Array.from(edges[id] || []);
export const toolPath = (id: number) => (guideById[id] ? `/t/${id}` : toolById[id] ? `/c/${slugOf(toolById[id].c)}` : '/mine');

export const catByKey: Record<string, (typeof catMeta)[number]> = lazyMap(() => Object.fromEntries(catMeta.map((c) => [c.key, c])));
export const countBy: Record<string, number> = lazyMap(() => {
  const m: Record<string, number> = {};
  tools.forEach((t) => (m[t.c] = (m[t.c] || 0) + 1));
  return m;
});
export const guideIds = new Set(guides.map((g) => g.id));
