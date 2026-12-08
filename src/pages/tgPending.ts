// The Telegram door hands the visitor to another app, and a phone will drop this tab while they
// are there. The pending session therefore lives on the device, not only in React state: a tab
// that comes back reloaded resumes the same session instead of starting a second one and waiting
// on a token nobody is listening for any more.
export type PendingTg = { token: string; mode: 'phone' | 'identity'; link: string; at: number };

const KEY = 'eai.tg.pending.v1';
const DEVICE_KEY = 'eai.tg.device.v1';

// A random id for this browser, kept on the device. The Telegram session is claimed back with it,
// so finishing never depends on a token surviving in a URL.
export function readDeviceId(): string {
  try {
    const kept = localStorage.getItem(DEVICE_KEY) || '';
    if (/^[0-9a-f]{32}$/.test(kept)) return kept;
    const bytes = new Uint8Array(16);
    (window.crypto || (window as any).msCrypto).getRandomValues(bytes);
    const made = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch {
    return '';
  }
}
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
