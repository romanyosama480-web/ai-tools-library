// The device is the claim. A browser that started a Telegram session asks for it back by the id it
// keeps in its own storage, so a link that loses its query string, an in-app browser that rewrites
// the address, or a tab that came back reloaded all finish the same way. The token in a ?tg= link
// still works, but nothing depends on it.
import { deviceIndex, getDoc, readSa, readSession } from './_store';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const mask = (phone: string) => {
  const digits = String(phone).replace(/[^0-9]/g, '');
  return digits.length >= 6 ? `+${digits.slice(0, 2)}\u2022\u2022\u2022${digits.slice(-3)}` : '';
};

export const onRequestPost = async ({ request, env }: any) => {
  if (!readSa(env)) return json({ ok: false, error: 'not_configured' }, 503);
  const body = await request.json().catch(() => ({}) as any);
  const deviceId = String((body as any)?.deviceId || '');
  if (!/^[0-9a-f]{32}$/.test(deviceId)) return json({ ok: false, error: 'bad_device' }, 400);

  const idx = await getDoc(env, deviceIndex(deviceId)).catch(() => null);
  const token = String((idx as any)?.token || '');
  if (!token) return json({ ok: false, error: 'none' }, 200);

  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: false, error: 'expired' }, 200);
  // A session belongs to the device that opened it.
  if (session.deviceId && session.deviceId !== deviceId) return json({ ok: false, error: 'other_device' }, 200);

  const done = session.status === 'identity_confirmed' || session.status === 'verified' || session.status === 'minted' || session.status === 'linked';
  return json({
    ok: done,
    token,
    status: session.status,
    mode: session.mode || 'identity',
    phone: session.phone ? mask(session.phone) : null,
  });
};
