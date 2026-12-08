// POST /api/tg/webhook  (Telegram calls this; nobody else should)
// The bot is not a chat. It does exactly three things:
//   1. /start <token>  -> binds that chat to the waiting browser session and sends
//      one message with a single "share my number" button.
//   2. a contact share -> takes the number Telegram itself vouches for, makes a
//      6-digit code, keeps only its hash in KV, and sends the code into that chat.
//   3. anything else   -> silence. No replies, no echoes, no conversation.
//
// Bindings: FIREBASE_SA (the session store, see _store.ts), TELEGRAM_BOT_TOKEN (secret),
// TG_WEBHOOK_SECRET (secret, the same value passed to setWebhook's secret_token),
// TG_SITE_URL (where the button sends the visitor, defaults to https://eai-world.pages.dev).

import { chatIndex, getDoc, readSa, readSession, setDoc, writeSession } from './_store';

const MAX_ATTEMPTS = 5;
const siteUrl = (env: any) => String(env?.TG_SITE_URL || 'https://eai-world.pages.dev').replace(/\/$/, '');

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

const apiBase = (env: any) => String(env.TG_API_BASE || 'https://api.telegram.org');

const send = (env: any, chatId: number | string, text: string, replyMarkup?: unknown) =>
  fetch(`${apiBase(env)}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
  });


export const onRequestPost = async (context: any) => {
  const { request, env } = context;

  // Telegram sends this header back on every call when setWebhook was given a secret.
  const secret = request.headers.get('x-telegram-bot-api-secret-token') || '';
  if (!env?.TG_WEBHOOK_SECRET || secret !== env.TG_WEBHOOK_SECRET) return json({ ok: false }, 401);
  if (!readSa(env) || !env?.TELEGRAM_BOT_TOKEN) return json({ ok: false }, 503);

  let update: any = null;
  try {
    update = await request.json();
  } catch {
    return json({ ok: true });
  }

  const message = update?.message;
  if (!message || !message.chat?.id) return json({ ok: true });

  const chatId = message.chat.id;
  const fromId = message.from?.id;
  const text = typeof message.text === 'string' ? message.text.trim() : '';

  // 1. the deep link: /start <token>
  if (text.startsWith('/start')) {
    const token = text.split(/\s+/)[1] || '';
    if (!/^[0-9a-f]{32}$/.test(token)) return json({ ok: true });
    const session = await readSession(env, token).catch(() => null);
    if (!session || session.status !== 'awaiting_chat') return json({ ok: true });

    // Telegram identity: opening the link from that account is the whole proof. No code,
    // no contact request, one line back so the person knows to return to the site.
    if (session.mode === 'identity') {
      // The Telegram identity is confirmed here, and the person gets six digits to type on the
      // site. Nothing has to survive in their browser or in a URL for the sign-in to finish.
      const code = sixDigits();
      await writeSession(env, token, {
        ...session,
        status: 'code_sent',
        chatId,
        tgUserId: String(fromId),
        tgUsername: message.from?.username || null,
        confirmedAt: Date.now(),
        hash: await sha256(code),
        attempts: 0,
        sentAt: Date.now(),
      });
      // One message, one button. Tapping it opens the site with the token in the URL, and the site
      // finishes the sign-in on load, so nothing depends on a browser tab still watching a timer.
      await send(env, chatId, `تم التأكيد. اكتب الأرقام دي في الموقع وهتدخل: ${code}\nConfirmed. Type these digits on the site to get in: ${code}`, {
        inline_keyboard: [[{ text: 'ادخل على EAI World', url: `${siteUrl(env)}/?tg=${token}` }]],
      });
      return json({ ok: true });
    }

    await writeSession(env, token, { ...session, status: 'awaiting_contact', chatId, fromId });
    await setDoc(env, chatIndex(chatId), { token, at: Date.now() });
    await send(
      env,
      chatId,
      'لتأكيد رقمك، اضغط الزر تحت وابعت رقمك.\nTo confirm your number, tap the button below and share it.',
      {
        keyboard: [[{ text: 'ابعت رقمي / Share my number', request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    );
    return json({ ok: true });
  }

  // 2. the contact share
  if (message.contact) {
    const contact = message.contact;
    // Only a person sharing their own number, never a card someone forwarded.
    if (!fromId || contact.user_id !== fromId) return json({ ok: true });
    const phone = String(contact.phone_number || '').trim();
    if (!/^\+?[0-9]{6,20}$/.test(phone)) return json({ ok: true });

    // The chat index says which browser session this chat opened, so one chat only
    // ever advances its own session and no other visitor's.
    const chatDoc = await getDoc(env, chatIndex(chatId)).catch(() => null);
    const token = String(chatDoc?.token || '');
    const session = token ? await readSession(env, token).catch(() => null) : null;
    if (!token || !session || session.status !== 'awaiting_contact' || session.chatId !== chatId) {
      return json({ ok: true });
    }

    const code = sixDigits();
    await writeSession(env, token, {
      ...session,
      status: 'code_sent',
      phone,
      phoneVerifiedBy: 'telegram',
      hash: await sha256(code),
      attempts: 0,
      sentAt: Date.now(),
    });
    await send(
      env,
      chatId,
      `كود التأكيد بتاعك: ${code}\nينتهي بعد 15 دقيقة.\n\nYour verification code: ${code}\nIt expires in 15 minutes.`,
      { remove_keyboard: true },
    );
    return json({ ok: true });
  }

  // 3. everything else: silence.
  return json({ ok: true });
};

export const onRequestGet = async () => json({ ok: true });
