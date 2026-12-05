// POST /api/otp/send  { email }
// Makes a 6-digit code, keeps only its hash in KV for 10 minutes, and mails the
// code with Brevo. The code is never returned to the browser and never logged.
//
// Bindings (Cloudflare Pages -> Settings):
//   OTP_CODES      KV namespace, holds the hashed code and the attempt counter
//   BREVO_API_KEY  encrypted variable, Brevo API v3 key
//   OTP_SENDER     encrypted variable, the Brevo-verified sender address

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
  if (!env?.OTP_CODES || !env?.BREVO_API_KEY || !env?.OTP_SENDER) {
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

  const send = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'EAI World', email: env.OTP_SENDER },
      to: [{ email }],
      subject: 'كود تأكيد EAI World',
      htmlContent:
        `<div style="font-family:system-ui,sans-serif;direction:rtl;text-align:right">` +
        `<p>كود التأكيد بتاعك:</p>` +
        `<p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>` +
        `<p style="color:#555">الكود صالح 10 دقايق. لو مش إنت اللي طلبه، اتجاهله.</p></div>`,
      textContent: `EAI World verification code: ${code} (valid 10 minutes).`,
    }),
  });

  if (!send.ok) {
    await env.OTP_CODES.delete(`otp:${email}`);
    return json({ ok: false, error: 'send_failed' }, 502);
  }
  return json({ ok: true });
};
