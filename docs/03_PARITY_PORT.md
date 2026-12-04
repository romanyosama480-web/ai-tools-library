# 03 — نقل صفحات الـFile للتطبيق المستقل (parity port)

الهدف: التطبيق المستقل يوصل لنفس محتوى وصفحات الـFile بالكامل، ويضيف عليه طبقة الحسابات والأدوار اللي الـiframe بتاع الـFile ما بيسمحش بيها.

## إيه اللي اتنقل

كل صفحات المكتبة الـ14 + الصفحات العميقة، ونفس المكونات والـstate:

| من الـFile | في التطبيق |
| --- | --- |
| `src/App.tsx` (الشِل والراوتس) | `src/site/App.tsx` |
| `src/pages/*` (home, explore, surfaces, companies, tree, compare, mylist, search, models, guide, news, sources, about, settings, toolpage, category) | `src/site/pages/*` |
| `src/components/*` (browse, parts) | `src/site/components/*` |
| `src/state/store.tsx` (favs, cmp, ord, tags, notes, views, undo, prefs) | `src/site/state/store.tsx` |
| `src/data/*` (1181 أداة، 35 قسم، الأدلة، الموديلات، الأخبار) | `src/site/data/*` |
| `src/lib/*` | `src/site/lib/*` |
| `src/style.css` | `src/site/style.css` |

اللي زاد في التطبيق: `src/pages/account.tsx` (دخول/إنشاء حساب)، `src/pages/admin.tsx` (الأدوار)، `src/app/store.tsx` (session + role + اللغة)، `src/config/appConfig.ts` (كل التخمينات في مكان واحد)، `src/auth/*` (firebase / local adapters)، `src/data/roles.ts` (repo للأدوار).

## الـshim: `src/ui/instinct.tsx`

كود الصفحات كان بيستورد primitives من الـFile runtime (`@instinct/files`). الشيم بيعيد نفس الـexports بنفس أسماء الـclasses وشكل الـDOM:

- Router: `FileRouter` + `Link` + `NavLink` + `Route` + `Routes` على **hash routing** (`#/explore`)، و`window.scrollTo(0,0)` مع كل تنقّل. السبب: أي استضافة ثابتة (Cloudflare Pages / GitHub Pages) بتشتغل من غير rewrites.
- `useLocalState(key, initial)` → `localStorage` بنفس الشكل `[value, set, { ready, message }]`، فالـstore انتقل زي ما هو.
- Layout: `FileCard`, `Header`, `Group`, `Paragraph`, `Heading`, `KeySentence`, `Rows`, `Row`, `Bullets`, `NumberedList`, `Callout`, `Facts`, `Table`, `Closing`, `FileButton`, `TextField`, `ChoiceRow`.

## `src/site/platform.css`

الـFile runtime كان بيحقن design system كامل (`.file-card`, `.file-table`, `.file-callout`, … وتوكنز `--ds-*`). استخرجنا الـCSS الفعلي من الصفحة المنشورة (CDP → `document.styleSheets`) ووفرناه محليًا، مع تعديلات:

1. شيلنا قواعد الشِل اللي بتثبّت الصفحة (`position: fixed` على `body` و`#root`) عشان التطبيق يستخدم سكرول الصفحة الطبيعي.
2. أصلحنا صياغة الـat-rules اللي الـdump بيفقدها: `@media (...)` و`@container (...)`.
3. شيلنا 27 بلوك `@keyframes` فاضي (الـdump بيفقد محتواهم) — أي `animation` بقت لا أثر لها، والتصميم ما بيعتمدش عليها.
4. زوّدنا آخر الملف قواعد البدائل البسيطة (`.file-para`, `.file-heading h3`) اللي كانت بتتولد inline.

## الخطوط

الـFile بيستخدم Aime (display) وMelange Grotesk (text)، ودي خطوط مرخّصة للـFile runtime مش للتطبيق. التطبيق بيستخدم fallback من النظام (serif للعناوين، sans للنص) — لو المالك جاب ترخيص الخطين، بيتضافوا في `@font-face` وسطرين في `:root` وخلاص.

## البيانات

البيانات بقت modules في `src/site/data/*` بدل `public/tools.json` (الـloader القديم `src/data/library.ts` بقى غير مستخدم). الحجم النهائي للـbundle حوالي 1.29MB (356KB gzip) وده مقبول على الاستضافات المجانية.

## اللغة

مصدر واحد للغة: `prefs.lang` في `src/site/state/store.tsx`. الشِل بيقرأ منها، و`src/app/store.tsx` بيتزامن معاها (بيفتح الصفحة على لغة الزائر الافتراضية اللي المالك بيحددها). صفحة الإعدادات فيها جروب "الحساب" بيظهر بس لما الحسابات متفعّلة.

## تحديث النقل لما الـFile يتغيّر

```bash
# 1. انسخ الملفات زي ما هي
cp -r /downloads/ailib/src/{pages,components,lib,state,data,assets} /downloads/eai-app/src/site/
cp /downloads/ailib/src/{App.tsx,style.css} /downloads/eai-app/src/site/
# 2. أعد كتابة الاستيراد
python3 - <<'PY'
import pathlib
root = pathlib.Path('/downloads/eai-app/src')
for p in list((root/'site').rglob('*.tsx')) + list((root/'site').rglob('*.ts')):
    depth = len(p.relative_to(root/'site').parts) - 1
    rel = '../' * (depth + 1) + 'ui/instinct'
    s = p.read_text()
    if "'@instinct/files'" in s:
        p.write_text(s.replace("'@instinct/files'", f"'{rel}'"))
PY
# 3. لو الـdesign system اتغيّر: أعد استخراج platform.css (tests/dumpcss يدويًا) أو عدّل الملف
npm run build
```

## اللي اتجرّب على النسخة دي

| الاختبار | النتيجة |
| --- | --- |
| `tests/parity.mjs` — 69 زحفة راوت (15 صفحة + 3 راوتس عميقة × مقاسين × لغتين) | 0 خطأ JS، 0 overflow أفقي |
| `tests/flows.mjs` — قائمة/بحث/عرض محفوظ/قائمتي/مقارنة/وسوم/تراجع/نسخة احتياطية واسترجاع/إعدادات/لغة | كل الخطوات OK |
| `tests/static.mjs` — النسخة الثابتة بدون حسابات | 40 كارت، مفيش رابط دخول ولا إدارة، RTL |
| `tests/rules.test.mjs` — قواعد Firestore | 23/23 |
| `tests/e2e.mjs` — مسار المالك (تسجيل → إدارة → خروج) | نجح، 0 أخطاء console |
| `tests/e2e2.mjs` — مالك + مستخدم عادي + ترقية لمالك جزئي | نجح، 0 أخطاء console |

**ما اتجرّبش:** Safari/WebKit (مفيش محرك متاح)، مشروع Firebase حقيقي (كل الاختبارات على الـemulator)، والنشر الفعلي.
