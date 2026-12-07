// GET /api/ms/start
// The Microsoft door, first half. Sends the browser to Microsoft with a state value we can
// check on the way back, and asks only for what a sign-in needs.
//
// Nothing here runs while VITE_MS_SIGNIN is off: the gate does not render the row, so this
// endpoint is never reached. It is complete anyway, so the day the registration exists the
// only change is the two secrets.
//
// Bindings: MS_CLIENT_ID, MS_TENANT (optional, default 'common'), MS_REDIRECT_URI (optional).

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const randomState = () => {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const onRequestGet = async (context: any) => {
  const { request, env } = context;
  if (!env?.MS_CLIENT_ID) return json({ ok: false, error: 'not_configured' }, 503);

  const url = new URL(request.url);
  const redirectUri = env.MS_REDIRECT_URI || `${url.origin}/api/ms/callback`;
  const tenant = env.MS_TENANT || 'common';
  const state = randomState();

  const authorize = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
  authorize.searchParams.set('client_id', env.MS_CLIENT_ID);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('redirect_uri', redirectUri);
  // OpenID Connect sign-in: who the person is, and the address to match against the account.
  // No Graph permission is requested, because nothing here reads their mailbox.
  authorize.searchParams.set('scope', 'openid profile email');
  authorize.searchParams.set('response_mode', 'query');
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('prompt', 'select_account');

  return new Response(null, {
    status: 302,
    headers: {
      location: authorize.toString(),
      // The state is kept where the browser cannot rewrite it: a cookie set here, compared there.
      'set-cookie': `eai_ms_state=${state}; Path=/api/ms; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      'cache-control': 'no-store',
    },
  });
};
