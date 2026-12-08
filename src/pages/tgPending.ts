// The Telegram door hands the visitor to another app, and a phone will drop this tab while they
// are there. The pending session therefore lives on the device, not only in React state: a tab
// that comes back reloaded resumes the same session instead of starting a second one and waiting
// on a token nobody is listening for any more.
export type PendingTg = { token: string; mode: 'phone' | 'identity'; link: string; at: number };

const KEY = 'eai.tg.pending.v1';
// The server keeps a session for 15 minutes; anything older cannot be finished anyway.
export const TG_TTL_MS = 15 * 60 * 1000;

export function readPendingTg(): PendingTg | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingTg;
    if (!p || !/^[0-9a-f]{32}$/.test(String(p.token || ''))) return null;
    if (!p.at || Date.now() - p.at > TG_TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return { token: p.token, mode: p.mode === 'identity' ? 'identity' : 'phone', link: String(p.link || ''), at: p.at };
  } catch {
    return null;
  }
}

export function savePendingTg(p: PendingTg): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: the door still works for this visit */
  }
}

export function clearPendingTg(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}
