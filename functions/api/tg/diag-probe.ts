// TEMPORARY DIAGNOSTIC, deleted as soon as the diagnosis is done.
// The one leg nobody can reach on production is everything after Telegram confirms: the bot token
// and the webhook secret are write-only, so the webhook cannot be driven from outside. This marks
// a session as if the webhook had confirmed it, with a synthetic id, so the rest of the real chain
// can be driven end to end. It refuses every request that does not carry TG_PROBE_SECRET, a random
// value stored as a Cloudflare secret, and no visitor flow calls it.
import { readSa, readSession, writeSession } from './_store';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const PROBE_TG_ID = '999000111';

export const onRequestPost = async ({ request, env }: any) => {
  const secret = String(request.headers.get('x-probe-secret') || '');
  if (!env?.TG_PROBE_SECRET || !secret || secret !== env.TG_PROBE_SECRET) return json({ ok: false }, 401);
  if (!readSa(env)) return json({ ok: false, error: 'not_configured' }, 503);
  const body = await request.json().catch(() => ({}) as any);
  const token = String((body as any)?.token || '');
  if (!/^[0-9a-f]{32}$/.test(token)) return json({ ok: false, error: 'bad_token' }, 400);
  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: false, error: 'expired' }, 400);
  const now = Date.now();
  const wrote = await writeSession(env, token, {
    ...session,
    status: 'identity_confirmed',
    tgUserId: PROBE_TG_ID,
    tgUsername: 'probe_diag',
    confirmedAt: now,
    updatedAt: now,
  });
  const after = await readSession(env, token).catch(() => null);
  return json({
    ok: true,
    wrote,
    readBack: after ? { status: after.status, tgUserId: after.tgUserId } : null,
    uid: `tg_${PROBE_TG_ID}`,
  });
};

// Read one session back by token, for diagnosing what the browser and the bot each saw.
export const onRequestGet = async ({ request, env }: any) => {
  const secret = String(request.headers.get('x-probe-secret') || '');
  if (!env?.TG_PROBE_SECRET || !secret || secret !== env.TG_PROBE_SECRET) return json({ ok: false }, 401);
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!/^[0-9a-f]{32}$/.test(token)) return json({ ok: false, error: 'bad_token' }, 400);
  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: false, error: 'expired' }, 200);
  return json({ ok: true, session: { ...session, hash: session.hash ? 'set' : null } });
};
