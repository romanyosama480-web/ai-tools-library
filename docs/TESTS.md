# Tests: what lives where, and what CI runs

`tests/` holds the suites that guard the site: 22 files, and CI runs all 22 - `ui-suites` covers 20
of them across five jobs, `english.yml` runs `english-sweep` and `deny-rules`. `claim-ui.mjs` and
`roles-ui.mjs` share one emulator session in `account-guards`, `claim-ui` first, because `roles-ui`
signs in as the account it creates; both are slow, minutes of real browser work each. Those two are
also the ones worth running by hand with `npm run test:ui` before touching the login wall, the
account page or the owner claim. `tests/archive/` holds one-off debug probes from past debugging
sessions (110 files) - kept for reference, not run anywhere, and not a signal of anything.

CI is `.github/workflows/ui-suites.yml` (jobs: theme-switch, site-guards, theme-guards,
admin-guards, account-guards) plus `english.yml`, which runs the English sweep and the denied-rules
pass.

- Gate-off suites (built with `VITE_ACCOUNTS=0`, served on 4600): `theme-switch`, `dark-sweep`
  (light and dark), `library-controls`, `toolpage`, `search-parity`, `combo-library`,
  `combo-cards`, `single-tap`, `view-switch`.
- Emulator suites (`npm run build:emulator`, then `firebase emulators:exec`): `theme-combo`,
  `theme-default-diff`, `preset-undo`, `undo-site`, `theme-undo`, `admin-theme-ui`,
  `admin-taborder`, `device-matrix`, `rules.test`, `english-sweep`, `claim-ui`, `roles-ui`.
- `npm run test:theme-switch` builds the gate-off build, serves it through
  `scripts/with-preview.mjs` (which hands the suite its origin and stops the server afterwards),
  and runs the switch suite. `npm run test:theme-undo` does the same for the editor suite through
  the emulator. `npm run test:ui` runs `claim-ui` then `roles-ui`.
- `deny-rules.mjs` runs inside the English sweep's second pass, where theme writes are denied.

When you add a suite, put it in `tests/`, wire it into the workflow as its own step, and say in
its first comment which build it needs and how to run it by hand. A suite that only runs when
someone remembers is not a guard.

## The order dependence, and how it was found (December 8, 2026)

CI went red on `theme-guards` and `admin-guards` while the same suites passed on a developer box. The
failing line was the same in both jobs:

    await page.waitForFunction(() => /استكشاف|Explore/.test(document.body.innerText), { timeout: 45000 })

It waits for the signed-in home page after the suite clicks the app's own "I verified my email" refresh
button. It timed out in whichever suite ran SECOND in a job, never in the first.

What it actually was, from a temporary dump inside `theme-undo.mjs` run in that second position:

    PROBE wait TIMEOUT
    PROBE url http://127.0.0.1:4174/#/signin
    PROBE role null
    PROBE keys eai.site-lang,eai.signin.draft.v1

The page was the SIGN-UP form, and the app said the address already had an account and to press sign-in.
Each of these suites used to create its owner account by signing up through the gate and then reading it
back with `getUserByEmail`. The first suite in a session could do that; every later suite landed on
sign-up for an account that already existed, sign-up was refused, no session was created, and the 45-second
wait for the signed-in home could never resolve.

The fix, in `theme-undo`, `admin-taborder`, `admin-theme-ui` and `device-matrix`: create the owner with the
admin SDK before the gate opens, and choose the sign-in tab explicitly, so the gate is only ever signed into.
No timeout was raised and no chain was merged. Proven both ways on a fresh emulator: `theme-undo` alone
(8/8, 41s) and `preset-undo && theme-undo` (8/8, 53s); `admin-theme-ui && admin-taborder` (12 checks,
TABORDER-PASS, 77s).

Two related defects were found on the way. Every one of these suites also PATCHed `meta/owners` as an
unauthenticated REST call, which the rules deny (403 on read, write and delete), so those lines were silent
403s and were removed. And the comment claiming the suites depend on that write was wrong and is corrected
in place.

If you write a new emulator suite: create the accounts it needs with the admin SDK, sign in through the
sign-in tab, and never assume it runs first.
