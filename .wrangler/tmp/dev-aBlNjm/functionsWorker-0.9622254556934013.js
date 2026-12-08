var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-7s06wM/checked-fetch.js
var urls = /* @__PURE__ */ new Set();
function checkURL(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls.has(url.toString())) {
      urls.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});

// .wrangler/tmp/pages-0OazYR/functionsWorker-0.9622254556934013.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var urls2 = /* @__PURE__ */ new Set();
function checkURL2(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls2.has(url.toString())) {
      urls2.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL2, "checkURL");
__name2(checkURL2, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL2(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});
var MAX_ATTEMPTS = 5;
var IP_PER_HOUR = 20;
var json = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var sha256 = /* @__PURE__ */ __name2(async (value) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "sha256");
var b64url = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs8 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, scope) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iss: clientEmail, sub: clientEmail, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs8(privateKeyPem), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
}, "signJwt");
var accessToken = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const assertion = await signJwt(clientEmail, privateKey, "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(assertion)}`
  });
  if (!r.ok) return "";
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var uidForEmail = /* @__PURE__ */ __name2(async (project, email, clientEmail, privateKey) => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return { uid: "", ok: false };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({ email: [email] })
  });
  if (!r.ok) return { uid: "", ok: false };
  const j = await r.json().catch(() => ({}));
  const hit = (j.users || []).find((u) => String(u.email || "").toLowerCase() === email);
  return { uid: hit?.localId || "", ok: true };
}, "uidForEmail");
var checkCode = /* @__PURE__ */ __name2(async (env, role, email, code) => {
  const key = `alt:${role}:${email}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return "expired";
  const record = JSON.parse(raw);
  if (record.attempts >= MAX_ATTEMPTS) {
    await env.OTP_CODES.delete(key);
    return "too_many";
  }
  if (await sha256(code) !== record.hash) {
    record.attempts += 1;
    await env.OTP_CODES.put(key, JSON.stringify(record), { expirationTtl: 600 });
    return "wrong";
  }
  return "ok";
}, "checkCode");
var onRequestPost = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let owner = "";
  let second = "";
  let ownerCode = "";
  let secondCode = "";
  try {
    const body = await request.json();
    owner = String(body?.owner || "").trim().toLowerCase();
    second = String(body?.second || "").trim().toLowerCase();
    ownerCode = String(body?.ownerCode || "").replace(/\D/g, "");
    secondCode = String(body?.secondCode || "").replace(/\D/g, "");
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  if (!owner || !second || owner === second || ownerCode.length !== 6 || secondCode.length !== 6) {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json({ ok: false, error: "not_configured" }, 503);
  const ip = String(request.headers.get("cf-connecting-ip") || "unknown");
  const ipKey = `alt_ip:${ip}`;
  const ipUsed = Number(await env.OTP_CODES.get(ipKey) || 0);
  if (ipUsed >= IP_PER_HOUR) return json({ ok: false, error: "rate_limited" }, 429);
  await env.OTP_CODES.put(ipKey, String(ipUsed + 1), { expirationTtl: 3600 });
  const ownerCheck = await checkCode(env, "owner", owner, ownerCode);
  if (ownerCheck !== "ok") return json({ ok: false, error: ownerCheck, field: "ownerCode" }, 400);
  const secondCheck = await checkCode(env, "second", second, secondCode);
  if (secondCheck !== "ok") return json({ ok: false, error: secondCheck, field: "secondCode" }, 400);
  await env.OTP_CODES.delete(`alt:owner:${owner}`);
  await env.OTP_CODES.delete(`alt:second:${second}`);
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) {
    return json({ ok: false, error: "not_configured" }, 503);
  }
  const ownerLookup = await uidForEmail(sa.project_id, owner, sa.client_email, sa.private_key);
  if (!ownerLookup.ok) return json({ ok: false, error: "lookup_failed" }, 502);
  if (!ownerLookup.uid) return json({ ok: false, error: "no_account", field: "owner" }, 404);
  const secondLookup = await uidForEmail(sa.project_id, second, sa.client_email, sa.private_key);
  if (!secondLookup.ok) return json({ ok: false, error: "lookup_failed" }, 502);
  if (secondLookup.uid && secondLookup.uid !== ownerLookup.uid) {
    return json({ ok: false, error: "second_in_use", field: "second" }, 409);
  }
  if (secondLookup.uid === ownerLookup.uid) {
    return json({ ok: true, uid: ownerLookup.uid, already: true });
  }
  await env.OTP_CODES.put(`altmap:${second}`, ownerLookup.uid);
  await env.OTP_CODES.delete(`alt_rl:owner:${owner}`);
  await env.OTP_CODES.delete(`alt_rl:second:${second}`);
  const at = (/* @__PURE__ */ new Date()).toISOString();
  console.log(JSON.stringify({ event: "alt_email_linked", owner, second, uid: ownerLookup.uid, at, ip }));
  return json({ ok: true, uid: ownerLookup.uid, second });
}, "onRequestPost");
var TTL_SECONDS = 600;
var PER_HOUR = 3;
var json2 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var sha2562 = /* @__PURE__ */ __name2(async (value) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "sha256");
var sixDigits = /* @__PURE__ */ __name2(() => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(1e5 + buf[0] % 9e5);
}, "sixDigits");
var looksLikeEmail = /* @__PURE__ */ __name2((value) => typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value), "looksLikeEmail");
var onRequestPost2 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let email = "";
  let role = "";
  try {
    const body = await request.json();
    email = String(body?.email || "").trim().toLowerCase();
    role = String(body?.role || "");
  } catch {
    return json2({ ok: false, error: "bad_request" }, 400);
  }
  if (!looksLikeEmail(email) || role !== "owner" && role !== "second") {
    return json2({ ok: false, error: "bad_email" }, 400);
  }
  if (!env?.OTP_CODES || !env?.EMAILJS_SERVICE_ID || !env?.EMAILJS_TEMPLATE_ID || !env?.EMAILJS_PUBLIC_KEY || !env?.EMAILJS_PRIVATE_KEY) {
    return json2({ ok: false, error: "not_configured" }, 503);
  }
  const rlKey = `alt_rl:${role}:${email}`;
  const used = Number(await env.OTP_CODES.get(rlKey) || 0);
  if (used >= PER_HOUR) return json2({ ok: false, error: "rate_limited" }, 429);
  await env.OTP_CODES.put(rlKey, String(used + 1), { expirationTtl: 3600 });
  const code = sixDigits();
  await env.OTP_CODES.put(
    `alt:${role}:${email}`,
    JSON.stringify({ hash: await sha2562(code), attempts: 0, email, role }),
    { expirationTtl: TTL_SECONDS }
  );
  const send2 = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      service_id: env.EMAILJS_SERVICE_ID,
      template_id: env.EMAILJS_TEMPLATE_ID,
      user_id: env.EMAILJS_PUBLIC_KEY,
      accessToken: env.EMAILJS_PRIVATE_KEY,
      template_params: { to_email: email, passcode: code, time: String(TTL_SECONDS / 60) }
    })
  });
  if (!send2.ok) {
    await env.OTP_CODES.delete(`alt:${role}:${email}`);
    return json2({ ok: false, error: "send_failed" }, 502);
  }
  return json2({ ok: true });
}, "onRequestPost");
var json3 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var b64url2 = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs82 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt2 = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, uid, claims) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url2(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url2(JSON.stringify({
    iss: clientEmail,
    sub: clientEmail,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid,
    claims
  }));
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs82(privateKeyPem), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url2(new Uint8Array(sig))}`;
}, "signJwt");
var accessToken2 = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const assertion = await signJwt2(clientEmail, privateKey, "", {});
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url2(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url2(JSON.stringify({
    iss: clientEmail,
    sub: clientEmail,
    scope: "https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs82(privateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  const jwt = `${header}.${payload}.${b64url2(new Uint8Array(sig))}`;
  void assertion;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`
  });
  if (!r.ok) return "";
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var uidForEmail2 = /* @__PURE__ */ __name2(async (project, email, clientEmail, privateKey) => {
  const bearer = await accessToken2(clientEmail, privateKey);
  if (!bearer) return { uid: "", ok: false };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({ email: [email] })
  });
  if (!r.ok) return { uid: "", ok: false };
  const j = await r.json().catch(() => ({}));
  const hit = (j.users || []).find((u) => String(u.email || "").toLowerCase() === email);
  return { uid: hit?.localId || "", ok: true };
}, "uidForEmail");
var emailFromIdToken = /* @__PURE__ */ __name2((idToken) => {
  try {
    const part = idToken.split(".")[1] || "";
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(padded + "=".repeat((4 - padded.length % 4) % 4)));
    const email = String(claims.email || claims.preferred_username || "").trim().toLowerCase();
    return email;
  } catch {
    return "";
  }
}, "emailFromIdToken");
var cookie = /* @__PURE__ */ __name2((request, name) => {
  const raw = request.headers.get("cookie") || "";
  const hit = raw.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : "";
}, "cookie");
var onRequestGet = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const back = /* @__PURE__ */ __name2((params) => new Response(null, { status: 302, headers: { location: `${url.origin}/#/signin?${params}`, "cache-control": "no-store" } }), "back");
  if (!env?.MS_CLIENT_ID || !env?.MS_CLIENT_SECRET || !env?.FIREBASE_SA) return json3({ ok: false, error: "not_configured" }, 503);
  if (!code || !state || state !== cookie(request, "eai_ms_state")) return back("ms=state");
  const redirectUri = env.MS_REDIRECT_URI || `${url.origin}/api/ms/callback`;
  const tenant = env.MS_TENANT || "common";
  const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.MS_CLIENT_ID,
      client_secret: env.MS_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      scope: "openid profile email"
    }).toString()
  });
  if (!tokenRes.ok) return back("ms=exchange");
  const tokens = await tokenRes.json().catch(() => ({}));
  const email = emailFromIdToken(tokens.id_token || "");
  if (!email) return back("ms=noemail");
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json3({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return json3({ ok: false, error: "not_configured" }, 503);
  const found = await uidForEmail2(sa.project_id, email, sa.client_email, sa.private_key);
  if (!found.ok) return back("ms=lookup");
  if (!found.uid) return back("ms=noaccount");
  const customToken = await signJwt2(sa.client_email, sa.private_key, found.uid, { email, email_verified: true, ms_linked: true });
  console.log(JSON.stringify({ event: "ms_signin", email, uid: found.uid, at: (/* @__PURE__ */ new Date()).toISOString() }));
  return new Response(null, {
    status: 302,
    headers: {
      location: `${url.origin}/#/signin?ms=ok&t=${encodeURIComponent(customToken)}`,
      "set-cookie": "eai_ms_state=; Path=/api/ms; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
      "cache-control": "no-store"
    }
  });
}, "onRequestGet");
var json4 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var randomState = /* @__PURE__ */ __name2(() => {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "randomState");
var onRequestGet2 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  if (!env?.MS_CLIENT_ID) return json4({ ok: false, error: "not_configured" }, 503);
  const url = new URL(request.url);
  const redirectUri = env.MS_REDIRECT_URI || `${url.origin}/api/ms/callback`;
  const tenant = env.MS_TENANT || "common";
  const state = randomState();
  const authorize = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
  authorize.searchParams.set("client_id", env.MS_CLIENT_ID);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("scope", "openid profile email");
  authorize.searchParams.set("response_mode", "query");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 302,
    headers: {
      location: authorize.toString(),
      // The state is kept where the browser cannot rewrite it: a cookie set here, compared there.
      "set-cookie": `eai_ms_state=${state}; Path=/api/ms; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      "cache-control": "no-store"
    }
  });
}, "onRequestGet");
var MAX_ATTEMPTS2 = 5;
var IP_PER_HOUR2 = 20;
var json5 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var sha2563 = /* @__PURE__ */ __name2(async (value) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "sha256");
var b64url3 = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs83 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt3 = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, uid, claims) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url3(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url3(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
      iat: now,
      exp: now + 3600,
      uid,
      claims
    })
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs83(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url3(new Uint8Array(sig))}`;
}, "signJwt");
var accessToken3 = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url3(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url3(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      scope: "https://www.googleapis.com/auth/identitytoolkit",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600
    })
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs83(privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  const assertion = `${header}.${payload}.${b64url3(new Uint8Array(sig))}`;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var markEmailVerified = /* @__PURE__ */ __name2(async (project, uid, clientEmail, privateKey) => {
  const bearer = await accessToken3(clientEmail, privateKey);
  if (!bearer) return false;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({ localId: uid, emailVerified: true })
  });
  return r.ok;
}, "markEmailVerified");
var createUser = /* @__PURE__ */ __name2(async (project, email, clientEmail, privateKey) => {
  const bearer = await accessToken3(clientEmail, privateKey);
  if (!bearer) return "";
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({ email, emailVerified: true })
  });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.localId) return j.localId;
  if (String(j?.error?.message || "") === "DUPLICATE_EMAIL") return uidForEmail3(project, email, clientEmail, privateKey);
  return "";
}, "createUser");
var lookupUser = /* @__PURE__ */ __name2(async (project, email, clientEmail, privateKey) => {
  const bearer = await accessToken3(clientEmail, privateKey);
  if (!bearer) return { uid: "", hasPassword: false };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({ email: [email] })
  });
  if (!r.ok) return { uid: "", hasPassword: false };
  const j = await r.json().catch(() => ({}));
  const hit = (j.users || []).find((u) => String(u.email || "").toLowerCase() === email);
  return { uid: hit?.localId || "", hasPassword: Boolean(hit?.passwordHash) };
}, "lookupUser");
var uidForEmail3 = /* @__PURE__ */ __name2(async (project, email, clientEmail, privateKey) => (await lookupUser(project, email, clientEmail, privateKey)).uid, "uidForEmail");
var onRequestPost3 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let email = "";
  let code = "";
  let create = false;
  try {
    const body = await request.json();
    email = String(body?.email || "").trim().toLowerCase();
    code = String(body?.code || "").replace(/\D/g, "");
    create = body?.create === true;
  } catch {
    return json5({ ok: false, error: "bad_request" }, 400);
  }
  if (!email || code.length !== 6) return json5({ ok: false, error: "bad_request" }, 400);
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json5({ ok: false, error: "not_configured" }, 503);
  const ip = String(request.headers.get("cf-connecting-ip") || "unknown");
  const ipKey = `si_ip:${ip}`;
  const ipUsed = Number(await env.OTP_CODES.get(ipKey) || 0);
  if (ipUsed >= IP_PER_HOUR2) return json5({ ok: false, error: "rate_limited" }, 429);
  await env.OTP_CODES.put(ipKey, String(ipUsed + 1), { expirationTtl: 3600 });
  const key = `otp:${email}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return json5({ ok: false, error: "expired" }, 400);
  const record = JSON.parse(raw);
  if (record.attempts >= MAX_ATTEMPTS2) {
    await env.OTP_CODES.delete(key);
    return json5({ ok: false, error: "too_many" }, 429);
  }
  if (await sha2563(code) !== record.hash) {
    record.attempts += 1;
    await env.OTP_CODES.put(key, JSON.stringify(record), { expirationTtl: 600 });
    return json5({ ok: false, error: "wrong" }, 400);
  }
  await env.OTP_CODES.delete(key);
  await env.OTP_CODES.delete(`rl:${email}`);
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json5({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) {
    return json5({ ok: false, error: "not_configured" }, 503);
  }
  const mapped = await env.OTP_CODES.get(`altmap:${email}`);
  const found = mapped ? { uid: mapped, hasPassword: false } : await lookupUser(sa.project_id, email, sa.client_email, sa.private_key);
  let uid = found.uid;
  let hasPassword = found.hasPassword;
  if (!uid && create) {
    const made = await createUser(sa.project_id, email, sa.client_email, sa.private_key);
    if (made) {
      uid = made;
      hasPassword = false;
    }
  }
  if (!uid) return json5({ ok: false, error: "no_account" }, 404);
  await markEmailVerified(sa.project_id, uid, sa.client_email, sa.private_key);
  const claims = { email, email_verified: true };
  if (mapped) claims.linked_email = true;
  if (!hasPassword) claims.code_only = true;
  const customToken = await signJwt3(sa.client_email, sa.private_key, uid, claims);
  const at = (/* @__PURE__ */ new Date()).toISOString();
  console.log(JSON.stringify({ event: create ? "otp_signup" : "otp_signin", email, uid, at, ip }));
  await env.OTP_CODES.put(
    `si:${at}:${email}`,
    JSON.stringify({ email, uid, at, ip }),
    { expirationTtl: 60 * 60 * 24 * 30 }
  );
  return json5({ ok: true, customToken, uid });
}, "onRequestPost");
var json6 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var b64url4 = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs84 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt4 = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, payload) => {
  const header = b64url4(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url4(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs84(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${b64url4(new Uint8Array(sig))}`;
}, "signJwt");
var accessToken4 = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const now = Math.floor(Date.now() / 1e3);
  const assertion = await signJwt4(clientEmail, privateKey, {
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var docUrl = /* @__PURE__ */ __name2((project, path) => `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`, "docUrl");
var onRequestPost4 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  const auth = String(request.headers.get("authorization") || "");
  const idToken = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!idToken) return json6({ ok: false, error: "no_session" }, 401);
  let token2 = "";
  try {
    const body = await request.json();
    token2 = String(body?.token || "");
  } catch {
    return json6({ ok: false, error: "bad_request" }, 400);
  }
  if (!/^[0-9a-f]{32}$/.test(token2)) return json6({ ok: false, error: "bad_token" }, 400);
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json6({ ok: false, error: "not_configured" }, 503);
  const raw = await env.OTP_CODES.get(`tgsess:${token2}`);
  if (!raw) return json6({ ok: false, error: "expired" }, 400);
  const session = JSON.parse(raw);
  if (session.mode !== "identity" || session.status !== "identity_confirmed" || !session.tgUserId) {
    return json6({ ok: false, error: "not_verified" }, 403);
  }
  const tgId = String(session.tgUserId).replace(/[^0-9]/g, "");
  if (!tgId) return json6({ ok: false, error: "not_verified" }, 403);
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json6({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return json6({ ok: false, error: "not_configured" }, 503);
  const bearer = await accessToken4(sa.client_email, sa.private_key);
  if (!bearer) return json6({ ok: false, error: "not_configured" }, 503);
  const authed = { authorization: `Bearer ${bearer}`, "content-type": "application/json" };
  const lookup = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup", {
    method: "POST",
    headers: authed,
    body: JSON.stringify({ idToken })
  });
  const looked = await lookup.json().catch(() => ({}));
  const uid = looked?.users?.[0]?.localId || "";
  if (!lookup.ok || !uid) return json6({ ok: false, error: "no_session" }, 401);
  const existing = await fetch(docUrl(sa.project_id, `tgLinks/${tgId}`), { headers: authed });
  if (existing.ok) {
    const doc = await existing.json().catch(() => ({}));
    const owner = doc?.fields?.uid?.stringValue || "";
    if (owner && owner !== uid) return json6({ ok: false, error: "already_linked" }, 409);
  } else if (existing.status !== 404) {
    return json6({ ok: false, error: "link_failed" }, 502);
  }
  const shown = session.tgUsername ? `@${session.tgUsername}` : tgId;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const username = session.tgUsername ? String(session.tgUsername) : "";
  const writeLink = await fetch(
    `${docUrl(sa.project_id, `tgLinks/${tgId}`)}?updateMask.fieldPaths=uid&updateMask.fieldPaths=username&updateMask.fieldPaths=at`,
    {
      method: "PATCH",
      headers: authed,
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          username: { stringValue: username },
          at: { timestampValue: now }
        }
      })
    }
  );
  if (!writeLink.ok) return json6({ ok: false, error: "link_failed" }, 502);
  const writeUser = await fetch(`${docUrl(sa.project_id, `users/${uid}`)}?updateMask.fieldPaths=telegram`, {
    method: "PATCH",
    headers: authed,
    body: JSON.stringify({
      fields: {
        telegram: {
          mapValue: {
            fields: {
              id: { stringValue: tgId },
              username: { stringValue: username },
              at: { timestampValue: now }
            }
          }
        }
      }
    })
  });
  if (!writeUser.ok) return json6({ ok: false, error: "link_failed" }, 502);
  await env.OTP_CODES.put(`tgsess:${token2}`, JSON.stringify({ ...session, status: "linked" }), {
    expirationTtl: 900
  });
  return json6({ ok: true, telegram: { id: tgId, username, shown } });
}, "onRequestPost");
var onRequestOptions = /* @__PURE__ */ __name2(async () => new Response(null, {
  status: 204,
  headers: {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "POST, OPTIONS"
  }
}), "onRequestOptions");
var json7 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var b64url5 = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs85 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt5 = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, payload) => {
  const header = b64url5(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url5(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs85(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${b64url5(new Uint8Array(sig))}`;
}, "signJwt");
var accessToken5 = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const now = Math.floor(Date.now() / 1e3);
  const assertion = await signJwt5(clientEmail, privateKey, {
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var docUrl2 = /* @__PURE__ */ __name2((project, path) => `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`, "docUrl");
var onRequestPost5 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  const auth = String(request.headers.get("authorization") || "");
  const idToken = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!idToken) return json7({ ok: false, error: "no_session" }, 401);
  if (!env?.FIREBASE_SA) return json7({ ok: false, error: "not_configured" }, 503);
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json7({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return json7({ ok: false, error: "not_configured" }, 503);
  const bearer = await accessToken5(sa.client_email, sa.private_key);
  if (!bearer) return json7({ ok: false, error: "not_configured" }, 503);
  const authed = { authorization: `Bearer ${bearer}`, "content-type": "application/json" };
  const lookup = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup", {
    method: "POST",
    headers: authed,
    body: JSON.stringify({ idToken })
  });
  const looked = await lookup.json().catch(() => ({}));
  const uid = looked?.users?.[0]?.localId || "";
  if (!lookup.ok || !uid) return json7({ ok: false, error: "no_session" }, 401);
  const r = await fetch(docUrl2(sa.project_id, `users/${uid}`), { headers: authed });
  if (r.status === 404) return json7({ ok: true, linked: false });
  if (!r.ok) return json7({ ok: false, error: "read_failed" }, 502);
  const doc = await r.json().catch(() => ({}));
  const tg = doc?.fields?.telegram?.mapValue?.fields || {};
  const id = tg?.id?.stringValue || "";
  const username = tg?.username?.stringValue || "";
  if (!id) return json7({ ok: true, linked: false });
  return json7({ ok: true, linked: true, telegram: { id, username, shown: username ? `@${username}` : id } });
}, "onRequestPost");
var onRequestOptions2 = /* @__PURE__ */ __name2(async () => new Response(null, {
  status: 204,
  headers: {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "POST, OPTIONS"
  }
}), "onRequestOptions");
var json8 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var b64url6 = /* @__PURE__ */ __name2((bytes) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let s = "";
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, "b64url");
var pemToPkcs86 = /* @__PURE__ */ __name2((pem) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}, "pemToPkcs8");
var signJwt6 = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem, uid, claims) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url6(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url6(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
      iat: now,
      exp: now + 3600,
      uid,
      claims
    })
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs86(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url6(new Uint8Array(sig))}`;
}, "signJwt");
var oauthAssertion = /* @__PURE__ */ __name2(async (clientEmail, privateKeyPem) => {
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url6(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url6(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600
    })
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs86(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url6(new Uint8Array(sig))}`;
}, "oauthAssertion");
var accessToken6 = /* @__PURE__ */ __name2(async (clientEmail, privateKey) => {
  const assertion = await oauthAssertion(clientEmail, privateKey);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token || "";
}, "accessToken");
var linkedUid = /* @__PURE__ */ __name2(async (project, tgId, clientEmail, privateKey) => {
  const bearer = await accessToken6(clientEmail, privateKey);
  if (!bearer) return "";
  const r = await fetch(
    `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/tgLinks/${tgId}`,
    { headers: { authorization: `Bearer ${bearer}` } }
  );
  if (!r.ok) return "";
  const doc = await r.json().catch(() => ({}));
  return doc?.fields?.uid?.stringValue || "";
}, "linkedUid");
var onRequestPost6 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let token2 = "";
  try {
    const body = await request.json();
    token2 = String(body?.token || "");
  } catch {
    return json8({ ok: false, error: "bad_request" }, 400);
  }
  if (!/^[0-9a-f]{32}$/.test(token2)) return json8({ ok: false, error: "bad_token" }, 400);
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json8({ ok: false, error: "not_configured" }, 503);
  const raw = await env.OTP_CODES.get(`tgsess:${token2}`);
  if (!raw) return json8({ ok: false, error: "expired" }, 400);
  const session = JSON.parse(raw);
  let uid = "";
  let claims = {};
  let shown = "";
  if (session.mode === "identity") {
    if (session.status !== "identity_confirmed" || !session.tgUserId) {
      return json8({ ok: false, error: "not_verified" }, 403);
    }
    const tgId = String(session.tgUserId).replace(/[^0-9]/g, "");
    if (!tgId) return json8({ ok: false, error: "not_verified" }, 403);
    let saEarly = {};
    try {
      saEarly = JSON.parse(String(env.FIREBASE_SA));
    } catch {
      saEarly = {};
    }
    const attachedTo = saEarly.client_email && saEarly.private_key && saEarly.project_id ? await linkedUid(saEarly.project_id, tgId, saEarly.client_email, saEarly.private_key) : "";
    uid = attachedTo || `tg_${tgId}`;
    claims = { telegram_id: tgId, telegram_verified: true };
    shown = session.tgUsername ? `@${session.tgUsername}` : tgId;
  } else {
    if (session.status !== "verified" || session.phoneVerifiedBy !== "telegram" || !session.phone) {
      return json8({ ok: false, error: "not_verified" }, 403);
    }
    const digits = String(session.phone).replace(/[^0-9]/g, "");
    if (digits.length < 6) return json8({ ok: false, error: "not_verified" }, 403);
    uid = `phone_${digits}`;
    claims = { phone: `+${digits}`, phone_verified: true };
    shown = `+${digits}`;
  }
  let sa = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json8({ ok: false, error: "not_configured" }, 503);
  }
  if (!sa.client_email || !sa.private_key) return json8({ ok: false, error: "not_configured" }, 503);
  const customToken = await signJwt6(sa.client_email, sa.private_key, uid, claims);
  await env.OTP_CODES.put(`tgsess:${token2}`, JSON.stringify({ ...session, status: "minted" }), {
    expirationTtl: 900
  });
  return json8({ ok: true, customToken, uid, mode: session.mode || "phone", shown });
}, "onRequestPost");
var TTL_SECONDS2 = 900;
var json9 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var token = /* @__PURE__ */ __name2(() => {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "token");
var onRequestPost7 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let mode = "phone";
  try {
    const body = await request.json();
    if (body?.mode === "identity") mode = "identity";
  } catch {
  }
  if (!env?.OTP_CODES || !env?.TELEGRAM_BOT_TOKEN) return json9({ ok: false, error: "not_configured" }, 503);
  const bot = String(env.TG_BOT_USERNAME || "eaiworld_verify_bot").replace(/^@/, "");
  const id = token();
  await env.OTP_CODES.put(
    `tgsess:${id}`,
    JSON.stringify({ status: "awaiting_chat", mode, createdAt: Date.now() }),
    { expirationTtl: TTL_SECONDS2 }
  );
  return json9({
    ok: true,
    mode,
    token: id,
    link: `https://t.me/${bot}?start=${id}`,
    bot,
    expiresIn: TTL_SECONDS2
  });
}, "onRequestPost");
var onRequestOptions3 = /* @__PURE__ */ __name2(async () => new Response(null, {
  status: 204,
  headers: {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type"
  }
}), "onRequestOptions");
var json10 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var mask = /* @__PURE__ */ __name2((phone) => {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length < 5) return "\u2022\u2022\u2022";
  return `${phone.startsWith("+") ? "+" : ""}${digits.slice(0, 2)}\u2022\u2022\u2022${digits.slice(-3)}`;
}, "mask");
var onRequestGet3 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  const token2 = new URL(request.url).searchParams.get("token") || "";
  if (!/^[0-9a-f]{32}$/.test(token2)) return json10({ ok: false, error: "bad_token" }, 400);
  if (!env?.OTP_CODES) return json10({ ok: false, error: "not_configured" }, 503);
  const raw = await env.OTP_CODES.get(`tgsess:${token2}`);
  if (!raw) return json10({ ok: true, status: "expired" });
  const session = JSON.parse(raw);
  return json10({
    ok: true,
    status: session.status,
    mode: session.mode || "phone",
    phone: session.status === "verified" ? session.phone : session.phone ? mask(session.phone) : null,
    verifiedBy: session.status === "verified" ? session.phoneVerifiedBy : null
  });
}, "onRequestGet");
var MAX_ATTEMPTS3 = 5;
var TTL_SECONDS3 = 900;
var json11 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var sha2564 = /* @__PURE__ */ __name2(async (value) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "sha256");
var onRequestPost8 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  let token2 = "";
  let code = "";
  try {
    const body = await request.json();
    token2 = String(body?.token || "");
    code = String(body?.code || "").replace(/\D/g, "");
  } catch {
    return json11({ ok: false, error: "bad_request" }, 400);
  }
  if (!/^[0-9a-f]{32}$/.test(token2) || code.length !== 6) return json11({ ok: false, error: "bad_request" }, 400);
  if (!env?.OTP_CODES) return json11({ ok: false, error: "not_configured" }, 503);
  const key = `tgsess:${token2}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return json11({ ok: false, error: "expired" }, 400);
  const session = JSON.parse(raw);
  if (session.status !== "code_sent") return json11({ ok: false, error: "no_code" }, 400);
  if ((session.attempts || 0) >= MAX_ATTEMPTS3) {
    await env.OTP_CODES.delete(key);
    return json11({ ok: false, error: "too_many" }, 429);
  }
  if (await sha2564(code) !== session.hash) {
    session.attempts = (session.attempts || 0) + 1;
    await env.OTP_CODES.put(key, JSON.stringify(session), { expirationTtl: TTL_SECONDS3 });
    return json11({ ok: false, error: "wrong" }, 400);
  }
  await env.OTP_CODES.put(
    key,
    JSON.stringify({ ...session, status: "verified", hash: null, verifiedAt: Date.now() }),
    { expirationTtl: TTL_SECONDS3 }
  );
  return json11({ ok: true, phone: session.phone, verifiedBy: session.phoneVerifiedBy });
}, "onRequestPost");
var TTL_SECONDS4 = 900;
var json12 = /* @__PURE__ */ __name2((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
}), "json");
var sha2565 = /* @__PURE__ */ __name2(async (value) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}, "sha256");
var sixDigits2 = /* @__PURE__ */ __name2(() => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(1e5 + buf[0] % 9e5);
}, "sixDigits");
var apiBase = /* @__PURE__ */ __name2((env) => String(env.TG_API_BASE || "https://api.telegram.org"), "apiBase");
var send = /* @__PURE__ */ __name2((env, chatId, text, replyMarkup) => fetch(`${apiBase(env)}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...replyMarkup ? { reply_markup: replyMarkup } : {}
  })
}), "send");
var sessionKey = /* @__PURE__ */ __name2((token2) => `tgsess:${token2}`, "sessionKey");
var readSession = /* @__PURE__ */ __name2(async (env, token2) => {
  const raw = await env.OTP_CODES.get(sessionKey(token2));
  return raw ? JSON.parse(raw) : null;
}, "readSession");
var writeSession = /* @__PURE__ */ __name2((env, token2, value) => env.OTP_CODES.put(sessionKey(token2), JSON.stringify(value), { expirationTtl: TTL_SECONDS4 }), "writeSession");
var onRequestPost9 = /* @__PURE__ */ __name2(async (context) => {
  const { request, env } = context;
  const secret = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!env?.TG_WEBHOOK_SECRET || secret !== env.TG_WEBHOOK_SECRET) return json12({ ok: false }, 401);
  if (!env?.OTP_CODES || !env?.TELEGRAM_BOT_TOKEN) return json12({ ok: false }, 503);
  let update = null;
  try {
    update = await request.json();
  } catch {
    return json12({ ok: true });
  }
  const message = update?.message;
  if (!message || !message.chat?.id) return json12({ ok: true });
  const chatId = message.chat.id;
  const fromId = message.from?.id;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  if (text.startsWith("/start")) {
    const token2 = text.split(/\s+/)[1] || "";
    if (!/^[0-9a-f]{32}$/.test(token2)) return json12({ ok: true });
    const session = await readSession(env, token2);
    if (!session || session.status !== "awaiting_chat") return json12({ ok: true });
    if (session.mode === "identity") {
      await writeSession(env, token2, {
        ...session,
        status: "identity_confirmed",
        chatId,
        tgUserId: String(fromId),
        tgUsername: message.from?.username || null,
        confirmedAt: Date.now()
      });
      await send(env, chatId, "\u062A\u0645 \u0627\u0644\u062A\u0623\u0643\u064A\u062F. \u0627\u0631\u062C\u0639 \u0644\u0644\u0645\u0648\u0642\u0639.\nConfirmed. Go back to the site.");
      return json12({ ok: true });
    }
    await writeSession(env, token2, { ...session, status: "awaiting_contact", chatId, fromId });
    await env.OTP_CODES.put(`tgchat:${chatId}`, token2, { expirationTtl: TTL_SECONDS4 });
    await send(
      env,
      chatId,
      "\u0644\u062A\u0623\u0643\u064A\u062F \u0631\u0642\u0645\u0643\u060C \u0627\u0636\u063A\u0637 \u0627\u0644\u0632\u0631 \u062A\u062D\u062A \u0648\u0627\u0628\u0639\u062A \u0631\u0642\u0645\u0643.\nTo confirm your number, tap the button below and share it.",
      {
        keyboard: [[{ text: "\u0627\u0628\u0639\u062A \u0631\u0642\u0645\u064A / Share my number", request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true
      }
    );
    return json12({ ok: true });
  }
  if (message.contact) {
    const contact = message.contact;
    if (!fromId || contact.user_id !== fromId) return json12({ ok: true });
    const phone = String(contact.phone_number || "").trim();
    if (!/^\+?[0-9]{6,20}$/.test(phone)) return json12({ ok: true });
    const token2 = await env.OTP_CODES.get(`tgchat:${chatId}`) || "";
    const session = token2 ? await readSession(env, token2) : null;
    if (!token2 || !session || session.status !== "awaiting_contact" || session.chatId !== chatId) {
      return json12({ ok: true });
    }
    const code = sixDigits2();
    await writeSession(env, token2, {
      ...session,
      status: "code_sent",
      phone,
      phoneVerifiedBy: "telegram",
      hash: await sha2565(code),
      attempts: 0,
      sentAt: Date.now()
    });
    await send(
      env,
      chatId,
      `\u0643\u0648\u062F \u0627\u0644\u062A\u0623\u0643\u064A\u062F \u0628\u062A\u0627\u0639\u0643: ${code}
\u064A\u0646\u062A\u0647\u064A \u0628\u0639\u062F 15 \u062F\u0642\u064A\u0642\u0629.

Your verification code: ${code}
It expires in 15 minutes.`,
      { remove_keyboard: true }
    );
    return json12({ ok: true });
  }
  return json12({ ok: true });
}, "onRequestPost");
var onRequestGet4 = /* @__PURE__ */ __name2(async () => json12({ ok: true }), "onRequestGet");
var onRequest = /* @__PURE__ */ __name2(async () => new Response("Not found", {
  status: 404,
  headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
}), "onRequest");
var routes = [
  {
    routePath: "/api/alt/link",
    mountPath: "/api/alt",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost]
  },
  {
    routePath: "/api/alt/send",
    mountPath: "/api/alt",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost2]
  },
  {
    routePath: "/api/ms/callback",
    mountPath: "/api/ms",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet]
  },
  {
    routePath: "/api/ms/start",
    mountPath: "/api/ms",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet2]
  },
  {
    routePath: "/api/otp/signin",
    mountPath: "/api/otp",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost3]
  },
  {
    routePath: "/api/tg/link",
    mountPath: "/api/tg",
    method: "OPTIONS",
    middlewares: [],
    modules: [onRequestOptions]
  },
  {
    routePath: "/api/tg/link",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost4]
  },
  {
    routePath: "/api/tg/linked",
    mountPath: "/api/tg",
    method: "OPTIONS",
    middlewares: [],
    modules: [onRequestOptions2]
  },
  {
    routePath: "/api/tg/linked",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost5]
  },
  {
    routePath: "/api/tg/session",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost6]
  },
  {
    routePath: "/api/tg/start",
    mountPath: "/api/tg",
    method: "OPTIONS",
    middlewares: [],
    modules: [onRequestOptions3]
  },
  {
    routePath: "/api/tg/start",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost7]
  },
  {
    routePath: "/api/tg/status",
    mountPath: "/api/tg",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet3]
  },
  {
    routePath: "/api/tg/verify",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost8]
  },
  {
    routePath: "/api/tg/webhook",
    mountPath: "/api/tg",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet4]
  },
  {
    routePath: "/api/tg/webhook",
    mountPath: "/api/tg",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost9]
  },
  {
    routePath: "/tools.json",
    mountPath: "/",
    method: "",
    middlewares: [],
    modules: [onRequest]
  }
];
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
__name2(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name2(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name2(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name2(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name2(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name2(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
__name2(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
__name2(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name2(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
__name2(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
__name2(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
__name2(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
__name2(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
__name2(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
__name2(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token2 = tokens_1[_i];
    if (typeof token2 === "string") {
      route += escapeString(encode(token2));
    } else {
      var prefix = escapeString(encode(token2.prefix));
      var suffix = escapeString(encode(token2.suffix));
      if (token2.pattern) {
        if (keys)
          keys.push(token2);
        if (prefix || suffix) {
          if (token2.modifier === "+" || token2.modifier === "*") {
            var mod = token2.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token2.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token2.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token2.pattern, ")").concat(suffix, ")").concat(token2.modifier);
          }
        } else {
          if (token2.modifier === "+" || token2.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token2.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token2.pattern, ")").concat(token2.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token2.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
__name2(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");
__name2(pathToRegexp, "pathToRegexp");
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function getOriginalPathPrefix(requestPath, normalizedPrefix) {
  let end = 0;
  for (let index = 0; index < normalizedPrefix.length; index++) {
    end++;
    if (normalizedPrefix[index] === "/") {
      while (requestPath[end] === "/") {
        end++;
      }
    }
  }
  return requestPath.slice(0, end);
}
__name(getOriginalPathPrefix, "getOriginalPathPrefix");
__name2(getOriginalPathPrefix, "getOriginalPathPrefix");
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  const normalizedRequestPath = requestPath.replace(/\/+/g, "/");
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath) || routeMatcher(normalizedRequestPath);
    const originalMountMatch = mountMatcher(requestPath);
    const mountMatchResult = originalMountMatch || mountMatcher(normalizedRequestPath);
    if (matchResult && mountMatchResult) {
      const path = originalMountMatch ? originalMountMatch.path : getOriginalPathPrefix(requestPath, mountMatchResult.path);
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
__name2(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name2(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name2(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name2((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
var drainBody = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
__name2(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = pages_template_worker_default;
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
__name2(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
__name2(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");
__name2(__facade_invoke__, "__facade_invoke__");
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  static {
    __name(this, "___Facade_ScheduledController__");
  }
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name2(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name2(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name2(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
__name2(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name2((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name2((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
__name2(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;

// ../../home/sandbox/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default2 = drainBody2;

// ../../home/sandbox/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError2(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError2(e.cause)
  };
}
__name(reduceError2, "reduceError");
var jsonError2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError2(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default2 = jsonError2;

// .wrangler/tmp/bundle-7s06wM/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__2 = [
  middleware_ensure_req_body_drained_default2,
  middleware_miniflare3_json_error_default2
];
var middleware_insertion_facade_default2 = middleware_loader_entry_default;

// ../../home/sandbox/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__2 = [];
function __facade_register__2(...args) {
  __facade_middleware__2.push(...args.flat());
}
__name(__facade_register__2, "__facade_register__");
function __facade_invokeChain__2(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__2(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__2, "__facade_invokeChain__");
function __facade_invoke__2(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__2(request, env, ctx, dispatch, [
    ...__facade_middleware__2,
    finalMiddleware
  ]);
}
__name(__facade_invoke__2, "__facade_invoke__");

// .wrangler/tmp/bundle-7s06wM/middleware-loader.entry.ts
var __Facade_ScheduledController__2 = class ___Facade_ScheduledController__2 {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__2)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler2(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__2(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__2(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler2, "wrapExportedHandler");
function wrapWorkerEntrypoint2(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__2(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__2(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint2, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY2;
if (typeof middleware_insertion_facade_default2 === "object") {
  WRAPPED_ENTRY2 = wrapExportedHandler2(middleware_insertion_facade_default2);
} else if (typeof middleware_insertion_facade_default2 === "function") {
  WRAPPED_ENTRY2 = wrapWorkerEntrypoint2(middleware_insertion_facade_default2);
}
var middleware_loader_entry_default2 = WRAPPED_ENTRY2;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__2 as __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default2 as default
};
//# sourceMappingURL=functionsWorker-0.9622254556934013.js.map
