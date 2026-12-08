// POST /api/tg/verify  { token, code }
// Checks the code that went into the Telegram chat against the stored hash. On a
// match the session is marked verified and carries the number Telegram vouched for.
// Nothing about an account is decided here.

import { readSa, readSession, writeSession } from './_store';

const MAX_ATTEMPTS = 5;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const sha256 = async (value: string) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let token = '';
  let code = '';
  try {
    const body = await request.json();
    token = String(body?.token || '');
    code = String(body?.code || '').replace(/\D/g, '');
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!/^[0-9a-f]{32}$/.test(token) || code.length !== 6) return json({ ok: false, error: 'bad_request' }, 400);
  if (!readSa(env)) return json({ ok: false, error: 'not_configured' }, 503);

  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: false, error: 'expired' }, 400);
  if (session.status !== 'code_sent') return json({ ok: false, error: 'no_code' }, 400);
  if ((session.attempts || 0) >= MAX_ATTEMPTS) {
    await writeSession(env, token, { ...session, status: 'too_many' });
    return json({ ok: false, error: 'too_many' }, 429);
  }

  if ((await sha256(code)) !== session.hash) {
    await writeSession(env, token, { ...session, attempts: (session.attempts || 0) + 1 });
    return json({ ok: false, error: 'wrong' }, 400);
  }

  await writeSession(env, token, { ...session, status: 'verified', hash: null });
  return json({ ok: true, phone: session.phone, verifiedBy: session.phoneVerifiedBy });
};
