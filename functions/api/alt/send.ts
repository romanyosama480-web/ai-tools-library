// POST /api/alt/send  { email, role }
// The "add a second address" flow mails a six-digit code to whichever address is being proved:
// role=owner is the address the account already lives on, role=second is the one being added.
// Both codes live in the same KV namespace as the sign-in codes, under their own prefix, so a
// code mailed here can never be spent at the sign-in door.
//
// Bindings: OTP_CODES (KV), EMAILJS_* (secrets).

const TTL_SECONDS = 600;
const PER_HOUR = 3;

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

const sixDigits = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
};

const looksLikeEmail = (value: unknown) =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let email = '';
  let role = '';
  try {
    const body = await request.json();
    email = String(body?.email || '').trim().toLowerCase();
    role = String(body?.role || '');
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!looksLikeEmail(email) || (role !== 'owner' && role !== 'second')) {
    return json({ ok: false, error: 'bad_email' }, 400);
  }
  if (
    !env?.OTP_CODES ||
    !env?.EMAILJS_SERVICE_ID ||
    !env?.EMAILJS_TEMPLATE_ID ||
    !env?.EMAILJS_PUBLIC_KEY ||
    !env?.EMAILJS_PRIVATE_KEY
  ) {
    return json({ ok: false, error: 'not_configured' }, 503);
  }

  const rlKey = `alt_rl:${role}:${email}`;
  const used = Number((await env.OTP_CODES.get(rlKey)) || 0);
  if (used >= PER_HOUR) return json({ ok: false, error: 'rate_limited' }, 429);
  await env.OTP_CODES.put(rlKey, String(used + 1), { expirationTtl: 3600 });

  const code = sixDigits();
  await env.OTP_CODES.put(
    `alt:${role}:${email}`,
    JSON.stringify({ hash: await sha256(code), attempts: 0, email, role }),
    { expirationTtl: TTL_SECONDS },
  );

  const send = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      service_id: env.EMAILJS_SERVICE_ID,
      template_id: env.EMAILJS_TEMPLATE_ID,
      user_id: env.EMAILJS_PUBLIC_KEY,
      accessToken: env.EMAILJS_PRIVATE_KEY,
      template_params: { to_email: email, passcode: code, time: String(TTL_SECONDS / 60) },
    }),
  });

  if (!send.ok) {
    await env.OTP_CODES.delete(`alt:${role}:${email}`);
    return json({ ok: false, error: 'send_failed' }, 502);
  }
  return json({ ok: true });
};
