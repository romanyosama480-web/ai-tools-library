# Perf notes: what the entry chunk is made of

Measured 2026-12-08 with an esbuild metafile over `src/main.tsx` (bundle, splitting, minified). This is a
composition map, not the shipping bundle: Vite's own chunking differs and merges more into the entry.

Chunk sizes esbuild produces when it is allowed to split:

| chunk | size | what is in it |
| --- | --- | --- |
| catalog | 736 KB | `src/site/data/tools.ts` 379 KB, `src/site/data/auto.ts` 357 KB |
| firebase | 494 KB | firestore 182, auth 91, webchannel 40, util 14, bloom 11, app 9, `src/app/net.tsx` 8, `src/data/roles.ts` 5 |
| deep data | 346 KB | deepD 108, deepC 73, v3 62, deepA 60, deepB 43 |
| English JSON | 273 KB | en/tools 92, en/deep 85, en/profiles 37, en/v3 23, en/platform 17, en/meta 13 |
| entry | 260 KB | react-dom 127, theme-editor 45, `theme/engine.ts` 19, signin 15, admin 13, App 11, account-panel 8, boot 5 |

Vite ships a 1,517 KB entry, so it is folding the firebase chunk and more into the entry. The catalog is
already out of the entry (verified: two catalog names in a 1.6 MB unminified entry, not hundreds).

The lever this points at: firebase is separable (esbuild proves it), and the gate needs it only when the form
is submitted, not when the form paints. Loading it on demand should take the entry from 408 KB gzip toward
something near a quarter of that. Design cost: the submit button needs an honest "preparing" state for the
moment before the SDK lands, and the session check has to tolerate arriving after first paint.
