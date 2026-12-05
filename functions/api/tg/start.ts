// POST /api/tg/start  { mode }
// Opens a Telegram session: a random token, kept in KV for 15 minutes, and the deep
// link the browser sends the visitor to. The token is the only thing that ties a
// Telegram chat to this browser tab.
//
//   mode 'phone'    the bot asks for a contact share and sends a code into the chat
//   mode 'identity' no code at all: opening the link from a Telegram account is the proof
//
// Bindings (Cloudflare Pages -> Settings):
//   OTP_CODES          KV namespace: holds the session and the hashed code
//   TELEGRAM_BOT_TOKEN secret, the bot's token from BotFather
//   TG_BOT_USERNAME    the bot's username without the @ (defaults to eaiworld_verify_bot)

const TTL_SECONDS = 900;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const token = () => {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let mode = 'phone';
  try {
    const body = await request.json();
    if (body?.mode === 'identity') mode = 'identity';
  } catch {
    /* no body: the phone mode */
  }
  if (!env?.OTP_CODES || !env?.TELEGRAM_BOT_TOKEN) return json({ ok: false, error: 'not_configured' }, 503);

  const bot = String(env.TG_BOT_USERNAME || 'eaiworld_verify_bot').replace(/^@/, '');
  const id = token();
  await env.OTP_CODES.put(
    `tgsess:${id}`,
    JSON.stringify({ status: 'awaiting_chat', mode, createdAt: Date.now() }),
    { expirationTtl: TTL_SECONDS },
  );

  return json({
    ok: true,
    mode,
    token: id,
    link: `https://t.me/${bot}?start=${id}`,
    bot,
    expiresIn: TTL_SECONDS,
  });
};

export const onRequestOptions = async () =>
  new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
