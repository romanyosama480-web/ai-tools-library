// POST /api/otp/send  { email }
// Makes a 6-digit code, keeps only its hash in KV for 10 minutes, and mails the
// code through EmailJS. The code is never returned to the browser and never logged.
//
// Bindings (Cloudflare Pages -> Settings):
//   OTP_CODES            KV namespace, holds the hashed code and the attempt counter
//   EMAILJS_SERVICE_ID   the connected mailbox service in EmailJS
//   EMAILJS_TEMPLATE_ID  the "EAI World OTP" template (takes to_email, passcode, time)
//   EMAILJS_PUBLIC_KEY   EmailJS public key
//   EMAILJS_PRIVATE_KEY  EmailJS private key, secret; the account is in server mode
//   OTP_SENDER           the From address the template is sent from

const TTL_SECONDS = 600;
const MAX_ATTEMPTS = 5;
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
  try {
    const body = await request.json();
    email = String(body?.email || '').trim().toLowerCase();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!looksLikeEmail(email)) return json({ ok: false, error: 'bad_email' }, 400);
  if (
    !env?.OTP_CODES ||
    !env?.EMAILJS_SERVICE_ID ||
    !env?.EMAILJS_TEMPLATE_ID ||
    !env?.EMAILJS_PUBLIC_KEY ||
    !env?.EMAILJS_PRIVATE_KEY
  ) {
    return json({ ok: false, error: 'not_configured' }, 503);
  }

  // Simple per-address hourly cap so the mailbox cannot be used as a cannon.
  const rlKey = `rl:${email}`;
  const used = Number((await env.OTP_CODES.get(rlKey)) || 0);
  if (used >= PER_HOUR) return json({ ok: false, error: 'rate_limited' }, 429);
  await env.OTP_CODES.put(rlKey, String(used + 1), { expirationTtl: 3600 });

  const code = sixDigits();
  await env.OTP_CODES.put(
    `otp:${email}`,
    JSON.stringify({ hash: await sha256(code), attempts: 0 }),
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
      template_params: {
        to_email: email,
        passcode: code,
        time: String(TTL_SECONDS / 60),
      },
    }),
  });

  if (!send.ok) {
    await env.OTP_CODES.delete(`otp:${email}`);
    return json({ ok: false, error: 'send_failed' }, 502);
  }
  return json({ ok: true });
};
