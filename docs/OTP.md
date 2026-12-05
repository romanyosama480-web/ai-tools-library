# Email OTP (server-side code check)

The gate sends a 6-digit code before any account exists. The browser calls the two
Pages Functions below; the account is created only after `/api/otp/verify` answers ok.

- `functions/api/otp/send.ts` - makes the code, stores only its SHA-256 hash in KV
  for 10 minutes, caps each address at 3 codes an hour, sends the code with Brevo.
  The code is never returned to the browser and never logged.
- `functions/api/otp/verify.ts` - compares the hash, allows 5 wrong tries, deletes
  the code once it is used or exhausted.

## What Cloudflare needs (no card, free plan)

| Name | Type | Value |
| --- | --- | --- |
| `OTP_CODES` | KV namespace binding | a KV namespace, e.g. `eai-otp` |
| `BREVO_API_KEY` | encrypted variable | Brevo -> SMTP & API -> API keys |
| `OTP_SENDER` | encrypted variable | the sender address verified in Brevo |

Secrets are set from the dashboard or with
`npx wrangler pages secret put BREVO_API_KEY --project-name eai-world`.
Never commit them, never print them.

## Why no service account

Verification happens before the account exists, so the function never needs admin
credentials: it answers ok, and the page itself calls `createUserWithEmailAndPassword`
immediately afterwards. Nothing can be created without a code the server accepted.

## Phone

Off by design. Firebase sends verification SMS on the Blaze plan only (per-SMS
billing, card required). The phone option stays behind `VITE_PHONE_SIGNIN=0` and is
not rendered while that is off.
