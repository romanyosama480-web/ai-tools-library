# Debt audit — first pass (measured, 7 December 2026)

Counted from the source, not estimated. This is a starting inventory; nothing here has been
changed yet.

## Size

| area | files | lines |
| --- | --- | --- |
| `src/site` (the app that is actually mounted) | 41 | 4,597 |
| `src/pages` (admin, account, library, settings, personalize, theme editor) | 6 | 2,507 |
| `src/app` (store, net, queue, errors, boot, and a second App shell) | 6 | 1,023 |
| `src/ui` (kit, auth icons, instinct router) | 3 | 577 |
| `src/theme` (engine) | 1 | 388 |

Largest single files: `src/pages/account.tsx` 974 lines, `src/pages/theme-editor.tsx` 654,
`src/site/data/deepC.ts` 422, `src/pages/personalize.tsx` 397, `src/theme/engine.ts` 388.

## Findings

1. **Two app shells.** `src/app/App.tsx` and `src/site/App.tsx` both exist and both export
   `App`. `src/main.tsx` mounts only `./site/App`. Nothing imports `src/app/App.tsx`, so the
   file is dead, and with it the only place that imports `src/pages/*` directly as a route
   table. Confirm before deleting: `src/app/App.tsx` is the only importer of
   `../pages/library` and `../pages/settings`.
2. **Duplicated page names across the two trees.** `SettingsPage`, `ToolPage` and `App` are
   each exported twice. Any import that says `SettingsPage` without a path prefix is a coin
   flip for the reader, which is how a fix lands in the copy nobody renders.
3. **`src/pages/admin.tsx` imports a `Select` from the kit** even though the native-control
   sweep found no `<select>` in the app. Either the kit's `Select` is the site's own control
   (then the name is misleading) or it is unused in this file. Worth one look.
4. **No `TODO`, `FIXME` or `HACK` comments** anywhere in `src`. Debt here is structural, not
   annotated.
5. **Route table lives in one place** (`src/site/App.tsx`), which is good: 20 routes plus
   generated guide, company and category routes. Any per-page feature has to reach both the
   route table and the theme engine's page ids; those two lists are maintained separately
   today and can drift.

## Next steps, in order

- Prove finding 1 with a build that drops `src/app/App.tsx` and still passes both admin
  suites, then delete it and the imports it orphans.
- Give the two trees distinct names before anything else touches them, so a reader cannot
  pick the wrong one.
- Check the kit's `Select` and either rename it or remove the import.
