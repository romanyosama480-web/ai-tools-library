// POST /api/otp/verify  { email, code }
// Checks the code against the stored hash, counts wrong attempts, and deletes the
// code once it is used. The browser only creates the account after this answers ok.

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
  let email = '';
  let code = '';
  try {
    const body = await request.json();
    email = String(body?.email || '').trim().toLowerCase();
    code = String(body?.code || '').replace(/\D/g, '');
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!email || code.length !== 6) return json({ ok: false, error: 'bad_request' }, 400);
  if (!env?.OTP_CODES) return json({ ok: false, error: 'not_configured' }, 503);

  const key = `otp:${email}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return json({ ok: false, error: 'expired' }, 400);

  const record = JSON.parse(raw) as { hash: string; attempts: number };
  if (record.attempts >= MAX_ATTEMPTS) {
    await env.OTP_CODES.delete(key);
    return json({ ok: false, error: 'too_many' }, 429);
  }

  if ((await sha256(code)) !== record.hash) {
    record.attempts += 1;
    await env.OTP_CODES.put(key, JSON.stringify(record), { expirationTtl: 600 });
    return json({ ok: false, error: 'wrong' }, 400);
  }

  await env.OTP_CODES.delete(key);
  await env.OTP_CODES.delete(`rl:${email}`);
  return json({ ok: true });
};
