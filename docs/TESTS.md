# Tests: what lives where, and what CI runs

`tests/` holds the suites that guard the site: 22 files, every one of them run by CI or by an
`npm run test:*` script. `tests/archive/` holds one-off probes from past debugging sessions
(110 files) - kept for reference, not run anywhere, and not a signal of anything.

CI is `.github/workflows/ui-suites.yml` (jobs: theme-switch, site-guards, theme-guards,
admin-guards) plus `english.yml`, which runs the English sweep and the denied-rules pass.

- Gate-off suites (built with `VITE_ACCOUNTS=0`, served on 4600): `theme-switch`, `dark-sweep`
  (light and dark), `library-controls`, `toolpage`, `search-parity`, `combo-library`,
  `combo-cards`, `single-tap`, `view-switch`.
- Emulator suites (`npm run build:emulator`, then `firebase emulators:exec`): `theme-combo`,
  `theme-default-diff`, `preset-undo`, `undo-site`, `theme-undo`, `admin-theme-ui`,
  `admin-taborder`, `device-matrix`, `english-sweep`, `claim-ui`, `roles-ui`, `rules.test`.
- `npm run test:theme-switch` and `npm run test:theme-undo` run the two theme suites locally.
- `deny-rules.mjs` runs inside the English sweep's second pass, where theme writes are denied.

When you add a suite, put it in `tests/`, wire it into the workflow as its own step, and say in
its first comment which build it needs and how to run it by hand. A suite that only runs when
someone remembers is not a guard.
