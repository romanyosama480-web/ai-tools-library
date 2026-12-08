// GET /api/tg/status?token=...
// What the waiting browser tab asks while the visitor is in Telegram. It never
// returns the code, and it only returns the number once the code was accepted.

import { readSa, readSession } from './_store';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const mask = (phone: string) => {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 5) return '•••';
  return `${phone.startsWith('+') ? '+' : ''}${digits.slice(0, 2)}•••${digits.slice(-3)}`;
};

export const onRequestGet = async (context: any) => {
  const { request, env } = context;
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!/^[0-9a-f]{32}$/.test(token)) return json({ ok: false, error: 'bad_token' }, 400);
  if (!readSa(env)) return json({ ok: false, error: 'not_configured' }, 503);

  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: true, status: 'expired' });
  return json({
    ok: true,
    status: session.status,
    mode: session.mode || 'phone',
    phone: session.status === 'verified' ? session.phone : session.phone ? mask(session.phone) : null,
    verifiedBy: session.status === 'verified' ? session.phoneVerifiedBy : null,
  });
};
