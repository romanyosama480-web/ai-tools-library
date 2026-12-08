# Device matrix: known baseline

Recorded 2026-12-08 on the perf-split branch, viewport 390x844, Arabic, light theme,
all 16 routes. This is a **known list, not a pass mark**. The suite exits non-zero on these items until they
are either fixed or explicitly accepted; a run that adds nothing to this list is a good run.

Why the list exists: until today the matrix waited a fixed 500ms after navigation and measured pages before
their content had arrived, so it reported green on pages that were not finished rendering. It now waits for
the main region's height to settle. Measured that way, the same defects are present on the build that is live
today (a36a3d27), so they predate the perf split. The split removes the wordmark item and two 44px items on
/ and /search and adds nothing.

Nothing in this list may be resized on the agent's own initiative: every item is a size the owner designed.
Fixing them is a decision for him, with this list in hand.

## Open items

== tap-target (16)
  /explore @390 ar light  2: بحث في الأدوات 183x40; INPUT 364x40
  /search @390 ar light  2: بحث في الأدوات 183x40; INPUT 168x36
  / @390 ar light  2: بحث في الأدوات 183x40; INPUT 168x36
  /surfaces @390 ar light  48: بحث في الأدوات 183x40; ChatGPT 48x18; Claude 38x18; Gemini 39x18; Meta AI 43x18; Microsoft Copilot 92x18; Grok 26x18; Perplexity 55x18
  /companies @390 ar light  1: بحث في الأدوات 183x40
  /tree @390 ar light  166: بحث في الأدوات 183x40; ChatGPT Images 111x22; ChatGPT Atlas 95x22; ChatGPT Agent 100x22; ChatGPT Deep Research 161x22; ChatGPT Work 96x22; OpenAI Codex 96x22; Sora 30x22
  /compare @390 ar light  1: بحث في الأدوات 183x40
  /mine @390 ar light  1: بحث في الأدوات 183x40
  /models @390 ar light  1: بحث في الأدوات 183x40
  /guide @390 ar light  1: بحث في الأدوات 183x40
  /news @390 ar light  6: بحث في الأدوات 183x40; صفحة الانتقال الرسمية 121x22; الأسئلة الشائعة (الويب لـCan 172x22; صفحة الـAPI (لـLeonardo.Ai) 164x22; مصدر Google Flow الرسمي 155x22; مصدر OpenAI الرسمي عن الصوت 188x22
  /sources @390 ar light  1: بحث في الأدوات 183x40
  /about @390 ar light  5: بحث في الأدوات 183x40; سجل علامة EAI (Ethicraft AI, 202x22; WikiTrademarks: EAI 132x22; مشروع GitHub بنفس الاسم 154x22; Enterprise AI World 124x22
  /settings @390 ar light  1: بحث في الأدوات 183x40
  /account @390 ar light  1: بحث في الأدوات 183x40
  /admin @390 ar light  1: بحث في الأدوات 183x40
== clipped (2)
  /search @390 ar light  span.cat-sr (11>1); span.cat-sr (7>1); span.cat-sr (14>1)
  / @390 ar light  span.cat-sr (11>1); span.cat-sr (7>1); span.cat-sr (14>1)

## Notes

- `span.cat-sr` hits are the clipped check firing on screen-reader-only spans, which are meant to be 1px.
  That check needs an sr-only exclusion before its count means anything.
- The wordmark link (`.appbar-brand`) was 91x38 and now carries `min-height: 44px` with the logo centered in
  the same 56px bar, so nothing moves on screen.

## Perf split, production measurement

Deploy `71c3d48b` (commit `63d524b`), 390x844, 150ms RTT, 1.6 Mbps down, 4x CPU throttle, cache disabled,
three runs. Baseline is deploy `a36a3d27` on the same profile.

| measure | baseline a36a3d27 | split 71c3d48b |
| --- | --- | --- |
| first paint | 868ms | 888 / 908 / 896ms |
| gate usable | 4220ms | 4039 / 4261 / 4344ms |
| JS over the wire | 486 KB | 412 KB |
| worst long task | 216ms | 232 / 233 / 278ms |
| heap | 9 MB | 7 MB |

Verdict: 74 KB less JavaScript and 2 MB less heap, gate time unchanged inside noise. The gate is still
waiting on a large first download, and the catalog chunk is still fetched for signed-out visitors in an idle
callback, where it competes with the gate's own chunk. Deferring the catalog until the gate comes down is
the next fix; a first attempt at it timed out one route in the emulator, so it was reverted and not deployed.
