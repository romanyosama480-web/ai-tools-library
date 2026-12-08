# HANDOVER - AI Tools Library (EAI World standalone mirror)

For any programmer or AI taking this over cold. English first, [Arabic summary](#الملخص-العربي) at the end.

## 1. What this repo is

A free, standalone, static mirror of the EAI World AI tools library (1,181 tools, 35 categories, Egyptian Arabic content, English tool names, RTL). It was exported on 2026-12-04 from the original platform, which is a private hosted File (see `docs/ORIGIN_PLATFORM_HANDOVER.md`). If that platform goes away, this repo keeps working on its own.

```
Browser --> GitHub Pages --> dist/ (React + Vite static build, base './')
GitHub Actions
  pages.yml          validate data -> npm build (static profile, no accounts) -> deploy Pages
  nightly-check.yml  validate -> check every link -> commit reports -> trigger pages.yml
```

| Path | What it is |
|---|---|
| `src/site/` | The full library UI (pages: home, explore, tool, companies, tree, compare, my list, search, models, guide, news, sources). Rich content lives in `src/site/data/*.ts`. |
| `src/data/library.ts`, `public/tools.json`, `public/categories.json` | Simple catalog loaded by fetch (short keys `id,n,c,u,p,a,d`). |
| `data/library-export.json` | Canonical flat export, all fields, doc levels. Input for the checks. |
| `data/link_state.json` | Per-tool failure streaks (generated). |
| `public/link_report.json` | Last nightly link-check summary (generated, served by the site). |
| `scripts/validate.py` | Data rules, stdlib only. |
| `scripts/check_links.py` | Link health, stdlib only. |
| `scripts/gen_data.py` | Origin-only: regenerates `public/*.json` from the origin platform's source. Not usable in this repo alone. |
| `src/auth`, `src/firebase.ts`, `firestore.rules`, `firebase.json` | Optional accounts/roles via Firebase. DISABLED in this mirror (static profile). |
| `tests/` | Local browser/emulator tests (need Firebase emulator + headless Chrome). See `tests/RESULTS-2026-12-04.md`. |
| `docs/ARCHITECTURE.md` | Original architecture and hosting notes (Arabic). |

Build locally: `npm install && VITE_AUTH_PROVIDER=local VITE_DATA_PROVIDER=local VITE_ACCOUNTS=0 npm run build`, then serve `dist/` with any static server.

Hosting: GitHub Pages, free, requires a PUBLIC repo. Settings > Pages > Source must be "GitHub Actions". `vite.config.ts` uses `base: './'` so the same build works at a domain root or a subfolder.

## 2. Keeping the data in sync

The mirror has three data copies: `src/site/data/*.ts` (rich site), `public/tools.json` (simple catalog) and `data/library-export.json` (flat export). They were all produced from the same origin snapshot (2026-12-04). The nightly job only checks links; it does not add tools. New tools or doc-level changes must be applied to all three, or re-imported from a fresh origin export. Gap to fix when possible: generate the other two from one source.

## 2. Data schema (every field)

One file: `data/library-export.json` (exported from the originating AI Library platform, 2026-12-04; the origin's own handover is in `docs/ORIGIN_PLATFORM_HANDOVER.md`). Top level: `schema` (field notes), `generated` (date), `total`, `doc_level_counts`, `categories` (35 allowed category keys), `tools` (array).

Each tool (enforced by `scripts/validate.py`):

| Field | Type | Meaning |
|---|---|---|
| `id` | int | Unique, stable across updates. Never reuse. |
| `name` | string | Tool name, English as officially written. |
| `category` | string | One of `categories`. |
| `url` | https URL or "" | Official website or official store page only. Empty if none (11 entries today). |
| `retired` | bool | Discontinued. `note` says why and gives official alternatives. |
| `price` | enum | `Free, Freemium, Paid, Usage-based, Open source, Enterprise, Unknown`. Unknown = not officially verified. |
| `arabic` | enum | `Yes, Works, Partial, No, Unknown`. Unknown = not officially stated (shown as غير موثق). |
| `description` | string | Egyptian Arabic description. |
| `pro`, `con` | string | One strength / one weakness, Egyptian Arabic. Empty = undocumented. |
| `price_detail` | string | Vendor-published price detail, empty otherwise. |
| `note` | string | Honesty note (draft provenance, retirement, press-only facts). Required for drafts. |
| `audience` | string | Who it suits, Egyptian Arabic. Empty = undocumented. |
| `fresh` | bool | Added in the December 2026 wave. |
| `source` | string | `manual`, `auto:itunes`, `auto:github`, or a source URL for a few press-sourced entries. |
| `doc_level` | enum | `full` (guide + company profile + deep dive), `partial` (any one), `basic` (catalog fields only), `draft` (auto-collected stub pending review, shown with dashed border and "auto draft" badge). |
| `docs` | object | `guide`, `deep_dive`, `company_profile` booleans: which documents exist in the origin platform. The deep documents themselves are NOT in this repo. |

Generated files (never hand-edit): `public/link_report.json` (checked_at, total_with_url, no_url, counts{ok,blocked,dead,unclear}, failing_first_time[], suspects[], duration_seconds) and `data/link_state.json` (per tool id: url, last_code, last_class, last_checked, fails = consecutive dead/unclear runs).

## 3. Update pipeline

Nightly, at 00:23 UTC (`.github/workflows/nightly-check.yml`):

1. Checkout the repo.
2. `python3 scripts/validate.py` - if this fails, the run stops and **no commit happens**. Last good data stays live.
3. `python3 scripts/check_links.py` - HEAD-then-GET each `url`, 15s timeout, 24 workers (about 30s for 1,170 links). Classes: ok (2xx/3xx), blocked (401/403/429/503/999: host alive, blocks bots), dead (404/410/DNS), unclear (timeout/SSL/connection). Writes `link_report.json` and `link_state.json`. It never edits or removes tools; a tool with `fails >= 2` appears in `suspects` for a human or agent to confirm against official sources.
4. If the two generated files changed, commit and push as `ai-tools-library-bot`, then trigger `pages.yml` so the site redeploys (a push made with the built-in token does not trigger other workflows by itself).

Manual run: Actions tab -> "nightly-link-check" -> "Run workflow".

## 4. Admission and quality rules

These are the project's promises. They come from the owner's explicit instructions:

1. **Accuracy first.** Facts come from official sources only. Press or third-party claims must be labeled as such in `note`. A guess is never published: unknown values stay `unknown` / `غير موثق`.
2. **Quality over quantity.** An entry is admitted only with: a real tool, an official link (vendor site, App Store, Google Play or GitHub repo; no affiliate links, no hosted APKs), a correct category, and a link check of `ok` or `blocked` (dead/unclear are not admitted). Auto-collected entries enter as `draft` with a provenance `note` and are never presented as fully documented. When quality and quantity conflict, quality wins.
3. **Both numbers grow.** The goal is thousands of entries AND a rising fully-verified count. Track both; never sacrifice one for the other.
4. **Honest labels.** Every card shows its documentation level. No entry pretends to be complete when it is not.
5. **No silent removals.** The pipeline flags; humans (or the owning agent) decide.

## 5. Running and debugging the nightly workflow

**Run it by hand:** GitHub -> Actions -> "nightly-link-check" -> Run workflow -> pick `main`.

**Read a run:** Actions -> click the run -> each step shows its log. The "Check links" step prints one line per failed link.

**Common failures:**

| Symptom | Likely cause | Fix |
|---|---|---|
| "Validate data" step red | A hand edit broke a rule | Read the ERROR lines; fix `data/library-export.json`; `python3 scripts/validate.py` locally to confirm. |
| Many links fail at once | Network issue on the runner, or a bot-block wave | Re-run the workflow. If the same sites fail for days, check one manually; some sites block HEAD/datacenter IPs - see `check_links.py` (it already falls back to GET). |
| "Commit results" red | Repo settings or branch protection changed | Actions -> General -> Workflow permissions must allow read/write. |
| Workflow not running at all | Scheduled runs pause after 60 days of repo inactivity | Make any commit, or run it manually once. GitHub emails before pausing. |

**Local debugging:** everything runs locally with Python 3.8+:

```bash
python3 scripts/validate.py
python3 scripts/check_links.py --dry-run   # prints results, writes nothing
```

## 6. How to add a tool

1. Confirm the tool exists and find its **official** site.
2. Add an entry to `data/library-export.json` with every required field. Facts you cannot confirm from an official source get `unknown` and a note in `notes`.
3. Choose `doc_level` honestly (new auto-collected tools are `draft` with a provenance note).
4. Run `python3 scripts/validate.py` and `python3 scripts/check_links.py`.
5. Commit and push. `pages.yml` redeploys. NOTE: the website reads its own catalog from `public/tools.json` (short keys) and its rich pages from `src/site/data/*.ts`; `data/library-export.json` is the canonical flat export used by the checks. Keep them in sync (see section 3 of this file).

Bulk imports: add as `draft` with `source` set (e.g. `auto:github`) and a `note` explaining the provenance. Promote to `basic`/`partial`/`full` only after verifying against official sources.


## 6b. Accounts, the owner register, and email verification

The mirror build has accounts off (`VITE_ACCOUNTS=0`). The live app on Cloudflare Pages builds the same source with the Firebase web config, so accounts and roles are on there.

Roles: **full owner** (listed in `meta/owners`), **partial owner** (`members/{uid}.role == 'partial_owner'`), **normal user**.

Two server-side rules in `firestore.rules`:

1. The owners register can never be emptied, and the document cannot be deleted (the last full owner is protected).
2. Only `owner@example.com` may create the first owners register, only with its own uid, only while the register is empty, and **only when the token says the email is verified** (`email_verified == true`).

What that means in practice:

- An email/password account starts unverified, so it **cannot claim ownership** even when the address is the owner's. This is the guard, not a bug. The account page shows the refusal with its real code and offers "send verification email" plus a refresh button that forces a fresh token.
- Google sign-in arrives verified, so it never hits this.
- If the claim is refused and nobody can fix it from the UI, write the register by hand in the Firebase console once: Firestore -> `meta` -> document `owners` -> `owners` = `["<uid>"]`. The register is checked when the document is created; after that, membership is what grants the role.
- The app's `src/config/appConfig.ts` `ownerEmail` (or `VITE_OWNER_EMAIL` at build time) and the address inside `firestore.rules` must match.

Tests (local, free, no real project):

```bash
npm run test:rules   # 24 rules cases against the emulator, including the unverified-claim refusal
npm run test:ui      # headless Chrome: refusal is visible in AR and EN, then verify + retry = full owner
```

## 7. Known limits

- The nightly job checks links only. It does not discover new tools or re-verify prices; that depends on the origin platform's maintainer agent (or a human). Without it, the mirror stays correct on links and structure but gets stale on content.
- About 6% of official sites block scripted checks; they are classed `blocked`, not dead.
- Accounts, roles and Google sign-in need a Firebase project and are off in this mirror.
- Stars, lists and tags are stored in the visitor's browser only.
- Safari/WebKit was never tested. The JS bundle is ~1.1 MB (312 KB gzip); code-splitting is a possible improvement.
- Scheduled workflows pause after 60 days without repo activity; the nightly commit counts as activity while there are changes, so run it manually once if it ever stops.
- GitHub Pages and Actions are free for public repos today. The same files deploy to Cloudflare Pages if that changes.

---

## الملخص العربي

**إيه ده:** نسخة مستقلة مجانية من مكتبة EAI World (1181 أداة، 35 قسم)، موقع ثابت على GitHub Pages مبني بـ React/Vite، بدون خادم. لو المنصة الأصلية اتوقفت النسخة دي تفضل شغالة لوحدها.

**المهمات الليلية:** `nightly-check.yml` بيتحقق من البيانات ويفحص كل الروابط الرسمية ويحفظ التقرير (`public/link_report.json`) ويعيد نشر الموقع. لو التحقق فشل ما بيتحفظ شيء وتفضل آخر نسخة سليمة. بيتشغل يدوياً من تبويب Actions. ما بيحذفش أي أداة تلقائياً: الأداة الميتة مرتين ورا بعض بس بتتحط في قايمة "مشتبه".

**البيانات:** `data/library-export.json` هو التصدير الكامل (الحقول موضحة في الجدول بالأعلى): `url` رسمي فقط، `doc_level` (full / partial / basic / draft) ظاهر بصراحة، `note` إلزامية للمسودات. المجهول يفضل "Unknown" / غير موثق، ولا يُنشر تخمين.

**الحد المهم:** الفحص الليلي للروابط فقط. إضافة أدوات جديدة وتوثيقها وتحديث الأسعار كانت بتتم من المنصة الأصلية. من غيرها النسخة تفضل شغالة لكن المحتوى هيقدم مع الوقت. النسخ التلاتة للبيانات (`src/site/data` و `public/tools.json` و `data/library-export.json`) لازم تتحدث مع بعض.

**تشغيل محلي:** `npm install` ثم `npm run build` بالمتغيرات الموضحة بالأعلى، وبعدها قدّم `dist/` بأي سيرفر ثابت.
NOTE: Firebase accounts are disabled in this mirror. If you enable them, set your own owner email in src/config/appConfig.ts AND firestore.rules.

## Tests

`tests/` = the 22 suites CI runs, `tests/archive/` = old one-off probes, never run. Details and the build each suite needs: [docs/TESTS.md](docs/TESTS.md).
