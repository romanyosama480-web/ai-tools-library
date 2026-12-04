# AI Tools Library | مكتبة أدوات الذكاء الاصطناعي

Free standalone mirror of the EAI World library: 1,181 AI tools in 35 categories, Arabic (Egyptian) content, English tool names. Static site on GitHub Pages, nightly link check on GitHub Actions. No server, no database, no cost.

مرآة مجانية مستقلة لمكتبة EAI World: 1181 أداة ذكاء اصطناعي في 35 قسم. موقع ثابت على GitHub Pages، وفحص ليلي للروابط على GitHub Actions. بدون خادم وبدون قاعدة بيانات وبدون تكلفة.

- Live site: `https://<username>.github.io/ai-tools-library/`
- Full documentation for a new maintainer (human or AI): [HANDOVER.md](HANDOVER.md)
- Data export (all fields, doc levels): [data/library-export.json](data/library-export.json)
- Quality rules: official links only, unknown stays unknown, auto-collected entries labeled as drafts.

```bash
npm install
VITE_AUTH_PROVIDER=local VITE_DATA_PROVIDER=local VITE_ACCOUNTS=0 npm run build   # static build into dist/
python3 scripts/validate.py       # data checks
python3 scripts/check_links.py    # link check (writes public/link_report.json)
```

---

# Original app notes (Arabic)

# EAI World — التطبيق المستقل (Standalone app)

نسخة قابلة للنشر على استضافة مجانية دائمة، بنفس بيانات مكتبة EAI World (1181 أداة، 35 قسم)، وفيها الحسابات والأدوار اللي اتجرّبت على الـemulator.

الـFile القديم فضل زي ما هو: https://files.instinct.com/if1a3jhct0j3-ai-library — التطبيق ده بديل/إضافة لما نحتاج حسابات حقيقية، لأن الـiframe بتاع الـFile بيمنع سكربتات Firebase.

## التشغيل السريع

```bash
cd /downloads/eai-app
python3 scripts/gen_data.py     # يبني public/tools.json و public/categories.json من مشروع الـFile
npm install
npm run build                   # نسخة ثابتة بدون حسابات (لو مفيش مشروع Firebase متظبط)
npx vite preview                # أو أي سيرفر ثابت على dist/
```

## وضعان للنشر (نفس الكود، متغيرات بيئة)

| الوضع | البناء | إيه اللي بيشتغل | محتاج إيه |
| --- | --- | --- | --- |
| ثابت (static) | `npm run build` | المكتبة والبحث والإعدادات واللغة | مفيش، ولا حساب ولا مشروع |
| بحسابات (accounts) | `VITE_FB_API_KEY=... VITE_FB_AUTH_DOMAIN=... VITE_FB_PROJECT_ID=... VITE_FB_APP_ID=... npm run build` | كل حاجة + تسجيل دخول بالإيميل وجوجل + الأدوار + الإدارة | مشروع Firebase مجاني (Spark) |

الافتراضي: لو مفيش متغيرات Firebase، التطبيق بيشتغل ثابت وما بيعرضش رابط دخول، فمافيش أخطاء للمستخدم.

## الصفحات

كل صفحات الـFile اتنقلت زي ما هي (الرئيسية، استكشاف، بيشتغل فين، الشركات، الهيكل، مقارنة، قائمتي، بحث، الموديلات، الدليل، جديد، المصادر، عن EAI World، الإعدادات + صفحات الأدوات والأقسام والشركات). تفاصيل النقل والـshim في [docs/03_PARITY_PORT.md](docs/03_PARITY_PORT.md).

## الاختبارات (كلها محلية، بدون نشر وبدون حسابات حقيقية)

```bash
npm run build:emulator                                    # نسخة بتتكلم مع الـemulator
node tests/parity.mjs          # زحفة كل الراوتس: AR/EN × ديسكتوب/موبايل
node tests/flows.mjs           # قائمة، بحث، عرض محفوظ، مقارنة، وسوم، تراجع، نسخة احتياطية
node tests/static.mjs          # النسخة الثابتة (بدون حسابات)
npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/rules.test.mjs"
npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/e2e.mjs"
npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/e2e2.mjs"
```

آخر نتيجة (4 ديسمبر 2026):

- `rules.test.mjs`: 24 اختبار، 24 نجاح (فيهم اختبار إن حساب الإيميل غير الموثّق مرفوض). قواعد الأدوار، حماية آخر مالك كامل، دخول الإيميل ورفض الباسورد الغلط.
- `e2e.mjs`: المكتبة بترندر (1181 أداة)، البحث، تبديل اللغة (rtl↔ltr)، صفحة أداة، إنشاء حساب بإيميل المالك، الظهور كـ"مالك كامل"، الإدارة، زر إزالة آخر مالك معمول له تعطيل، الخروج. صفر أخطاء JS.
- `e2e2.mjs`: مالك كامل + مستخدم عادي + ترقية لمالك جزئي. المالك الجزئي بيدخل الإدارة لكن ما بيشوفش أزرار إزالة الملاك. صفر أخطاء JS.
- `static.mjs`: نسخة بدون حسابات بترندر 1181 أداة، مفيش روابط دخول، اتجاه rtl.

الصور في `shots/`.

## الملفات المهمة

- `src/config/appConfig.ts`: كل الافتراضات في مكان واحد (إيميل المالك، اللغة الافتراضية، المزوّدين، الاستضافة، الميزات).
- `firestore.rules`: نموذج الأدوار على السيرفر. **إيميل المالك مكتوب جوه القواعد**؛ لو اتغير لازم يتغير في الملفين.
- `src/auth/index.ts`: adapter للدخول (firebase / local / supabase-stub).
- `src/data/roles.ts`: adapter لبيانات الأدوار (firestore / local).
- `scripts/gen_data.py`: بيولّد الكتالوج من `/downloads/ailib/src/data`.
- `tests/`: الاختبارات ومكتبة المتصفح المشتركة.

## الحسابات والملكية (المهم لأي حد بيعدّل)

- الأدوار: مالك كامل (سجل `meta/owners`) / مالك جزئي / مستخدم عادي.
- **حساب إيميل/باسورد غير موثّق ما يقدرش يطالب بالملكية.** القاعدة في `firestore.rules` بتشترط `email_verified == true` مع إنشاء سجل الملاك. الحساب بيفضل شغال كـ"مستخدم عادي"، وصفحة الحساب بتوضح السبب وبتديك زرار "ابعت إيميل التحقق".
- رفض المطالبة بيظهر في الواجهة بكود الخطأ (`permission-denied`) ونصه، مش رسالة صامتة.
- الإصلاح اليدوي في الكونسول (مرة واحدة): Firestore ← `meta` ← مستند `owners` ← `owners` = `["<uid>"]`.
- التفاصيل الكاملة في [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#حسابات-الإيميلالباسورد-غير-الموثّقة).

## الحدود المعروفة

- Google sign-in متظبط في الكود ومش متختبر (محتاج مشروع Firebase حقيقي وOAuth client).
- Supabase adapter موجود كواجهة فقط وبيطلع خطأ واضح لو اتبدّل، لأن التبديل نصف تلقائي (الباسوردات ما بتنتقلش بين المزوّدين).
- مكتبة الأدوات بتتحمّل كملف ثابت (صفر قراءات من القاعدة). تحرير الأدوات من الواجهة لسه مش مبني؛ القواعد جاهزة ليه (`tools/{id}` للمالك الكامل والجزئي).
- مفيش اختبار على Safari/WebKit.
