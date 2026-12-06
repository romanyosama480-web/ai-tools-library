
import { netJson, NetError, netMessage } from '../app/net';

export type Tool = { id: number; n: string; c: string; u: string; p: string; a: string; d: string };
export type Cat = { key: string; ar: string; en: string };

export type Library = { tools: Tool[]; cats: Cat[]; builtAt: string; savedAt?: number; fromCache?: boolean };

let cached: Library | null = null;

const KEY = 'eai.library.v1';

const readSaved = (): Library | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Library | null;
    return raw && Array.isArray(raw.tools) ? raw : null;
  } catch {
    return null;
  }
};

const save = (lib: Library) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...lib, savedAt: Date.now() }));
  } catch {
    /* storage full: the in-memory copy still serves this visit */
  }
};

// The catalogue ships as two static files. Zero database reads, which keeps the free tier safe:
// one HTTP fetch of a file, then in-memory filtering. If the network refuses, the copy saved on
// the device answers instead and the caller is told it is a saved copy, not today's file.
export async function loadLibrary(): Promise<Library> {
  if (cached) return cached;
  const base = import.meta.env.BASE_URL || './';
  try {
    const [tools, meta] = await Promise.all([
      netJson<Tool[]>(`${base}tools.json`, {}, { timeout: 12000, retries: 1 }),
      netJson<{ builtAt: string; cats: Cat[] }>(`${base}categories.json`, {}, { timeout: 12000, retries: 1 }),
    ]);
    cached = { tools, cats: meta.cats, builtAt: meta.builtAt };
    save(cached);
    return cached;
  } catch (e) {
    const saved = readSaved();
    if (saved) {
      cached = { ...saved, fromCache: true };
      return cached;
    }
    if (e instanceof NetError) throw new Error(netMessage(e.kind, document.documentElement.lang === 'en' ? 'en' : 'ar'));
    throw new Error('Library files missing. Run scripts/gen_data.py.');
  }
}

export function filterTools(tools: Tool[], q: string, cat: string | null): Tool[] {
  const needle = q.trim().toLowerCase();
  return tools.filter((t) => {
    if (cat && t.c !== cat) return false;
    if (!needle) return true;
    return t.n.toLowerCase().includes(needle) || t.d.toLowerCase().includes(needle);
  });
}
