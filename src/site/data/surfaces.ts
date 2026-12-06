import { liveProfiles, lazyMap, dataLang, surfKey, surfStatus } from '../lib/l10n';

export type SKey = 'web' | 'android' | 'ios' | 'desktop' | 'browser' | 'office' | 'wa' | 'msgr' | 'ig' | 'tg' | 'sms' | 'x' | 'phone' | 'wear' | 'api';
export type St = 'yes' | 'limited' | 'ended' | 'no';
export type Surf = { k: SKey; s: St; note: string; src?: string };
export type Levels = { b: string[]; m: string[]; p: string[] };
export type Prof = { id: number; checked: string; surfaces: Surf[]; levels: Levels };

const SKAr: Record<SKey, string> = {
  web: 'موقع (متصفح)', android: 'تطبيق Android', ios: 'تطبيق iPhone', desktop: 'تطبيق كمبيوتر', browser: 'إضافة متصفح / متصفح خاص',
  office: 'داخل Office/Workspace', wa: 'WhatsApp', msgr: 'Messenger', ig: 'Instagram', tg: 'Telegram', sms: 'رسايل SMS/RCS/iMessage',
  x: 'داخل X', phone: 'مكالمة تليفون', wear: 'نظارات/أجهزة', api: 'API للمطورين',
};
const STLAr: Record<St, string> = { yes: 'موجود', limited: 'بشروط', ended: 'اتوقف', no: 'مفيش (رسمي)' };
export const STI: Record<St, string> = { yes: '✅', limited: '⚠️', ended: '⛔', no: '➖' };
export const SK: Record<SKey, string> = lazyMap(() => (dataLang() === 'ar' ? SKAr : Object.fromEntries(Object.keys(SKAr).map((k) => [k, surfKey(k)]))) as Record<SKey, string>);
export const STL: Record<St, string> = lazyMap(() => (dataLang() === 'ar' ? STLAr : Object.fromEntries(Object.keys(STLAr).map((k) => [k, surfStatus(k)]))) as Record<St, string>);

const WAP = 'https://techcrunch.com/2025/11/25/microsofts-ai-chatbot-copilot-leaves-whatsapp-on-january-15/';
const profilesAr: Prof[] = [
{ id: 1, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'chatgpt.com' },
  { k: 'android', s: 'yes', note: 'تطبيق ChatGPT' },
  { k: 'ios', s: 'yes', note: 'تطبيق ChatGPT' },
  { k: 'desktop', s: 'yes', note: 'تطبيق للكمبيوتر من صفحة التحميل الرسمية', src: 'https://chatgpt.com/call' },
  { k: 'wa', s: 'limited', note: 'متاح حاليًا للأرقام في المنطقة الاقتصادية الأوروبية وسويسرا بس حسب صفحة OpenAI. خدمة 1-800-ChatGPT على واتساب اتوقفت خارج البرازيل وإيطاليا من 15 يناير 2026. يعني رقم مصري مش هيلاقيه.', src: 'https://chatgpt.com/features/chatgpt-in-whatsapp/' },
  { k: 'phone', s: 'limited', note: 'مكالمة على 1-800-CHATGPT من أرقام أمريكية أو كندية بدون حساب (تجريبي). رسوم المكالمة حسب شركتك.', src: 'https://chatgpt.com/call' },
  { k: 'api', s: 'yes', note: 'OpenAI API بتسجيل منفصل' },
 ], levels: {
  b: ['ChatGPT محادثة: بتكتب سؤالك بالعربي زي ما بتكلم صاحبك، وبيرد عليك.', 'ابدأ من الموقع chatgpt.com أو تطبيق الموبايل. سجّل ببريدك الإلكتروني أو بحساب جوجل أو آبل.', 'جرّب: "اشرحلي التضخم كأني عندي 12 سنة"، وبعدها "لخّصهالي في 3 نقط".', 'ما تكتبش في المحادثة كلمة مرورات ولا أرقام كروت ولا بيانات حساسة.', 'لو رد غريب أو معلومة مش مظبوطة، اطلب منه المصدر أو اسأل مرة تانية. هو بيغلط أحيانًا.'],
  m: ['اضبط Custom Instructions من الإعدادات: لغتك وأسلوبك ومستواك، عشان ما تعيدش الشرح كل مرة.', 'ارفع ملفات وصور واطلب تحليل أو تلخيص أو استخراج جدول.', 'استخدم Deep Research للأبحاث الطويلة وImages للصور (الأسماء ممكن تتغير حسب الخطة).', 'قسّم المهمة الكبيرة لخطوات: خطة الأول، بعدين مسودة، بعدين مراجعة.', 'قارن الإجابة بمصدر تاني قبل أي قرار مهم (فلوس، صحة، قانون).'],
  p: ['اعرف الفرق بين المنتج والموديل: ChatGPT هو المنتج، والموديل جواه (GPT-6.2 Astra وSol حسب صفحة الموديلات).', 'للأتمتة والتطبيقات استخدم OpenAI API بمفتاح خاص، وراجع الأسعار بالتوكن في صفحة المطورين.', 'وكلاء مثل Codex وChatGPT Agent بيشتغلوا على مهام كاملة: راجع الصلاحيات قبل ما تربط أي حساب.', 'راجع سياسات البيانات وإعدادات التدريب في Data Controls لو بتشتغل على بيانات عملاء.', 'للمؤسسات: خطط Business وEnterprise فيها ضوابط إدارة وخصوصية مختلفة، راجع شروطها الرسمية.'] } },
{ id: 3, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'claude.ai', src: 'https://support.claude.com/en/articles/8114491-get-started-with-claude' },
  { k: 'desktop', s: 'yes', note: 'Claude Desktop لماك وويندوز', src: 'https://support.claude.com/en/articles/8114491-get-started-with-claude' },
  { k: 'ios', s: 'yes', note: 'تطبيق Claude by Anthropic', src: 'https://support.claude.com/en/articles/8114491-get-started-with-claude' },
  { k: 'android', s: 'yes', note: 'تطبيق Claude by Anthropic', src: 'https://support.claude.com/en/articles/8114491-get-started-with-claude' },
  { k: 'browser', s: 'limited', note: 'Claude in Chrome: إضافة بتخلي Claude يقرا ويضغط ويتنقل في المواقع. متاحة على كل الخطط المدفوعة.', src: 'https://claude.com/resources/articles/claude-in-chrome-generally-available' },
  { k: 'wa', s: 'no', note: 'مفيش روبوت رسمي من Anthropic على واتساب في مصادرنا. أي رقم أو روبوت بيقول إنه Claude على واتساب أو تيليجرام غالبًا من طرف تالت: ما تدخلش بياناتك فيه من غير ما تتأكد.' },
  { k: 'api', s: 'yes', note: 'Anthropic API وClaude Code للمطورين' },
 ], levels: {
  b: ['Claude مساعد محادثة من شركة Anthropic، قوي في قراية النصوص الطويلة والكتابة.', 'افتح claude.ai أو نزّل التطبيق وسجّل. لازم تكون في بلد مدعوم، والعمر 18 سنة أو أكتر حسب الشروط الرسمية.', 'جرّب ترفع PDF وتقول "لخّصلي أهم 5 نقط وفي آخرها أسئلة أراجع بيها".', 'النسخة المجانية ليها حد استخدام بيتجدد كل 5 ساعات حسب صفحة المساعدة.'],
  m: ['استخدم Projects لتجميع ملفات ومعلومات مشروع واحد في مكان.', 'اختار الموديل ومستوى الجهد من منتقي الموديل تحت خانة الكتابة.', 'اطلب منه يسأل قبل ما يكتب لو التعليمات مش واضحة.', 'استورد الذاكرة من مساعد تاني لو بتنقل: ميزة memory import متاحة حسب صفحة المساعدة.'],
  p: ['Claude in Chrome بيشتغل كوكيل في المتصفح: ابدأ بمهام قراءة قبل مهام تعديل، وراجع كل خطوة بتغيّر حاجة.', 'الموصلات (connectors) نوعين: ويب بعيدة، أو إضافات سطح المكتب، والأغلب ويب حسب صفحة المساعدة.', 'للشيفرة: Claude Code من الترمنال، وAPI بمفتاح خاص.', 'راجع إعدادات الخصوصية قبل ما ترفع بيانات حساسة.'] } },
{ id: 2, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'gemini.google.com' },
  { k: 'android', s: 'yes', note: 'تطبيق Gemini، وعلى أغلب أجهزة أندرويد 14 فأعلى ممكن يبقى هو المساعد الصوتي بدل Google Assistant لو فعّلته' },
  { k: 'ios', s: 'yes', note: 'تطبيق Google Gemini' },
  { k: 'office', s: 'yes', note: 'لوحة جانبية في Gmail وDocs وSheets وSlides وDrive وMeet وCalendar حسب الخطة', src: 'https://www.androidpolice.com/gemini-buttons-graded/' },
  { k: 'browser', s: 'yes', note: 'Gemini in Chrome' },
  { k: 'sms', s: 'limited', note: 'Text with Gemini عبر Google Messages وiMessage وEmail with Gemini على gemini@google.com. بدأت في أمريكا الأول، وبتحتاج رقم متحقق منه. غير مشفرة end-to-end وممكن شركة الاتصالات تشوفها.', src: 'https://9to5google.com/2026/11/17/email-text-with-gemini/' },
  { k: 'wa', s: 'no', note: 'مفيش روبوت Gemini رسمي على واتساب. اللي موجود: تطلب من تطبيق Gemini على أندرويد يبعت رسالة أو يتصل عبر واتساب باسمك.', src: 'https://support.google.com/gemini/answer/15574928?hl=en' },
  { k: 'api', s: 'yes', note: 'Gemini API وGoogle AI Studio' },
 ], levels: {
  b: ['Gemini هو مساعد جوجل. لو عندك حساب جوجل تقدر تبدأ فورًا من gemini.google.com.', 'على أندرويد افتح تطبيق Gemini أو اضغط مطولًا على زر الهوم لو مفعّل.', 'جرّب: "لخّصلي رسائل بريد إلكترونيي"، بعد ما تربطه بـGmail من الإعدادات وتوافق بنفسك.', 'ما توافقش على ربط حسابات حساسة إلا لو فاهم هو هيشوف إيه.'],
  m: ['استخدم اللوحة الجانبية داخل Docs وGmail عشان يشتغل على المحتوى اللي قدامك.', 'جرّب Gems (مساعدين مخصصين) وDeep Research.', 'قارن بين Neon وHydrogen وCarbon حسب خطتك (صفحة الموديلات).', 'اطلب منه يضيف مواعيد للتقويم من صورة أو بريد إلكتروني وراجع قبل التأكيد.'],
  p: ['قنوات Text وEmail with Gemini للمهام: افتح gemini.google.com/channels (متاحة أولًا في أمريكا حسب التغطية).', 'للمطورين: Gemini API وAI Studio، وGemini CLI وCode Assist للشيفرة.', 'راجع إعدادات النشاط والخصوصية، خصوصًا لو في Workspace شركة.'] } },
{ id: 6, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'wa', s: 'yes', note: 'أيقونة Meta AI أو تبويب في المحادثة، وبحث في شريط البحث، و@Meta AI داخل أي محادثة أو جروب. إطلاقه في مصر اتأعلن فبراير 2025 لكن ظهوره عندك بيختلف حسب الحساب والإصدار.', src: 'https://meta.ai/learn/ai-basics/how-to-use-meta-ai-on-whatsapp/' },
  { k: 'msgr', s: 'yes', note: 'مدمج في Messenger', src: 'https://meta.ai/learn/ai-basics/ways-people-use-meta-ai-prompt-examples-to-get-started/' },
  { k: 'ig', s: 'yes', note: 'مدمج في Instagram', src: 'https://meta.ai/learn/ai-basics/ways-people-use-meta-ai-prompt-examples-to-get-started/' },
  { k: 'web', s: 'yes', note: 'meta.ai' },
  { k: 'android', s: 'yes', note: 'تطبيق Meta AI المستقل' },
  { k: 'ios', s: 'yes', note: 'تطبيق Meta AI المستقل' },
  { k: 'wear', s: 'yes', note: 'نظارات Meta AI حسب Internet Matters', src: 'https://www.internetmatters.org/advice/apps-and-platforms/entertainment/meta-ai/' },
  { k: 'api', s: 'limited', note: 'Meta Model API لموديلات Muse حسب صفحة الموديلات' },
 ], levels: {
  b: ['Meta AI جاهز جوه واتساب: مفيش تطبيق تنزله ولا حساب جديد.', 'افتح واتساب وابحث عن أيقونة الدايرة (7 أشكال ورقية) أسفل يمين الشاشة أو تبويب Meta AI.', 'اكتب بالمصري عادي: "اكتبلي رد مؤدب إني هتأخر 10 دقايق".', 'في أي جروب اكتب @Meta AI وسؤالك ويرد في نفس المحادثة.', 'ما تبعتلوش أرقام كروت ولا كلمة مرورات ولا أسرار.'],
  m: ['اطلب صور من نفس المحادثة، أو صورة ملف شخصي وStatus.', 'استخدم تطبيق meta.ai أو التطبيق المستقل لو عايز تاريخ محادثات أوضح وأوضاع Instant وThinking.', 'لو الأيقونة مش ظاهرة عندك: الميزة بتنزل تدريجيًا حسب البلد والإصدار، حدّث التطبيق.'],
  p: ['Meta AI هو المساعد الوحيد العام اللي لسه جوه واتساب في أغلب الدول بعد سياسة 15 يناير 2026. ده من تغطية TechCrunch لمغادرة Copilot وتحليلات ثانوية.', 'للمطورين: موديلات Muse عبر Meta Model API ومنصات سحابية حسب الصفحة، وأوزان Muse Spark Open بترخيص Muse فيه شروط نسبة.', 'راجع إعدادات خصوصية Meta AI قبل ما تستخدمه في محادثات حساسة.'] } },
{ id: 4, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'copilot.microsoft.com' },
  { k: 'android', s: 'yes', note: 'تطبيق Microsoft Copilot' },
  { k: 'ios', s: 'yes', note: 'تطبيق Microsoft Copilot' },
  { k: 'desktop', s: 'yes', note: 'تطبيق Windows وmacOS', src: 'https://uk.pcmag.com/ai/153363/microsoft-copilot' },
  { k: 'browser', s: 'yes', note: 'جوه متصفح Edge على الكمبيوتر والموبايل', src: 'https://blogs.windows.com/msedgedev/2026/05/13/new-updates-to-edge-across-desktop-and-mobile/' },
  { k: 'wa', s: 'ended', note: 'Copilot على واتساب انتهى في 15 يناير 2026. محادثاتك القديمة ما اتنقلتش.', src: WAP },
  { k: 'tg', s: 'ended', note: 'Microsoft أعلنت إيقافه على واتساب والمنصات التانية للمراسلة بنفس التاريخ حسب Wikipedia عن إعلان نوفمبر 2025. اتأكد من صفحة Microsoft الرسمية.', src: 'https://en.wikipedia.org/wiki/Microsoft_Copilot' },
 ], levels: {
  b: ['Copilot مساعد مايكروسوفت. الأسهل تفتحه من copilot.microsoft.com بحساب مايكروسوفت.', 'ما تدورش عليه في واتساب: خلاص اتوقف هناك من 15 يناير 2026.', 'على ويندوز بيظهر كتطبيق، وفي Edge كزر جانبي.'],
  m: ['استخدمه جوه Edge يلخص الصفحة اللي قدامك.', 'اربطه بتطبيقات Microsoft 365 لو عندك اشتراك (صفحة منفصلة للمنتج).'],
  p: ['فرّق بين Microsoft Copilot (المساعد العام) وMicrosoft 365 Copilot (جوه Office بترخيص مؤسسات) وCopilot Studio لبناء وكلاء.', 'غياب المصادقة هو السبب إن محادثات واتساب ما اتنقلتش: الحساب الموثق أحسن لحفظ التاريخ.'] } },
{ id: 5, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'grok.com', src: 'https://grok.com/news/grok-4-5-everywhere' },
  { k: 'android', s: 'yes', note: 'تطبيق Grok', src: 'https://grok.com/news/grok-4-5-everywhere' },
  { k: 'ios', s: 'yes', note: 'تطبيق Grok', src: 'https://grok.com/news/grok-4-5-everywhere' },
  { k: 'x', s: 'yes', note: 'مدمج جوه منصة X', src: 'https://grok.com/news/grok-4-5-everywhere' },
  { k: 'office', s: 'yes', note: 'إضافات لـWord وExcel وPowerPoint وOutlook', src: 'https://grok.com/news/grok-4-5-everywhere' },
  { k: 'tg', s: 'limited', note: 'روبوت @GrokAI على تيليجرام لمشتركي Telegram Premium حسب صفحته. صفحة الروبوت بتذكر Grok 3 فممكن تكون أقدم من الإصدار الحالي.', src: 'https://t.me/GrokAI' },
  { k: 'wa', s: 'no', note: 'xAI ما بتقدمش Grok على واتساب أو iMessage حسب دليل SPIRITT (مصدر ثانوي، 24 نوفمبر 2026).', src: 'https://spiritt.ai/resources/guides/grok-bot-on-whatsapp' },
  { k: 'api', s: 'yes', note: 'xAI API' },
 ], levels: {
  b: ['Grok مساعد شركة xAI. أسهل طريقة: grok.com أو تطبيق Grok.', 'لو بتستخدم X فيه Grok جواه.', 'مفيش Grok على واتساب.'],
  m: ['جرّب Grok في Word وExcel عبر الإضافات الرسمية لو عندك Microsoft 365.', 'Grok Voice للمحادثة الصوتية.'],
  p: ['روبوت تيليجرام لمشتركي Premium قد يكون إصدار أقدم: اتأكد من الموديل قبل ما تعتمد عليه.', 'أي روبوت "Grok" على واتساب غير رسمي.'] } },
{ id: 9, checked: '3 ديسمبر 2026', surfaces: [
  { k: 'web', s: 'yes', note: 'perplexity.ai' },
  { k: 'android', s: 'yes', note: 'تطبيق Perplexity' },
  { k: 'ios', s: 'yes', note: 'تطبيق Perplexity' },
  { k: 'browser', s: 'yes', note: 'متصفح Comet من Perplexity' },
  { k: 'wa', s: 'ended', note: 'روبوت واتساب بدأ في 2025 واتوقف في أغلب الدول من 15 يناير 2026 حسب مصادر ثانوية. الصفحة الرسمية social.perplexity.ai لسه بتعرض زرار "Try on WhatsApp" فيه تعارض: جرّب الزرار وما تعتمدش عليه.', src: 'https://www.social.perplexity.ai/' },
  { k: 'api', s: 'yes', note: 'Perplexity API' },
 ], levels: {
  b: ['Perplexity بيجاوبك ويحط لك مصادر مرقمة تفتحها بنفسك.', 'افتح الموقع أو التطبيق واسأل سؤال عن أي حاجة محتاجة معلومة حديثة.', 'افتح المصدر قبل ما تصدق المعلومة.'],
  m: ['استخدم Deep Research للأبحاث الأطول، وComet لو عايز متصفح فيه بحث مدمج.'],
  p: ['حالة روبوت واتساب متضاربة بين الصفحة الرسمية والمصادر الثانوية: ما تبنيش workflow عليه، واستخدم التطبيق أو API.'] } },
];

export const profiles: Prof[] = liveProfiles(profilesAr) as Prof[];
