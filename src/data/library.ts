export type Tool = { id: number; n: string; c: string; u: string; p: string; a: string; d: string };
export type Cat = { key: string; ar: string; en: string };

export type Library = { tools: Tool[]; cats: Cat[]; builtAt: string };

let cached: Library | null = null;

// The catalogue ships as two static files. Zero database reads, which keeps the free tier safe:
// one HTTP fetch of a file, then in-memory filtering.
export async function loadLibrary(): Promise<Library> {
  if (cached) return cached;
  const base = import.meta.env.BASE_URL || './';
  const [toolsRes, catsRes] = await Promise.all([
    fetch(`${base}tools.json`),
    fetch(`${base}categories.json`),
  ]);
  if (!toolsRes.ok || !catsRes.ok) throw new Error('Library files missing. Run scripts/gen_data.py.');
  const tools = (await toolsRes.json()) as Tool[];
  const meta = (await catsRes.json()) as { builtAt: string; cats: Cat[] };
  cached = { tools, cats: meta.cats, builtAt: meta.builtAt };
  return cached;
}

export function filterTools(tools: Tool[], q: string, cat: string | null): Tool[] {
  const needle = q.trim().toLowerCase();
  return tools.filter((t) => {
    if (cat && t.c !== cat) return false;
    if (!needle) return true;
    return t.n.toLowerCase().includes(needle) || t.d.toLowerCase().includes(needle);
  });
}
