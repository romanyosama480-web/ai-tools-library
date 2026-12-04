import type { Lang } from './config/appConfig';

// Chrome only. Library content (tool descriptions) stays in the language it was written in.
const dict = {
  library: { ar: 'المكتبة', en: 'Library' },
  search: { ar: 'بحث', en: 'Search' },
  searchPlaceholder: { ar: 'دوّر على أداة بالاسم أو الوصف', en: 'Search a tool by name or description' },
  categories: { ar: 'الأقسام', en: 'Categories' },
  catUnit: { ar: 'قسم', en: 'categories' },
  all: { ar: 'الكل', en: 'All' },
  tools: { ar: 'أداة', en: 'tools' },
  signIn: { ar: 'تسجيل الدخول', en: 'Sign in' },
  signOut: { ar: 'خروج', en: 'Sign out' },
  email: { ar: 'الإيميل', en: 'Email' },
  password: { ar: 'الباسورد', en: 'Password' },
  createAccount: { ar: 'إنشاء حساب', en: 'Create account' },
  continueWithGoogle: { ar: 'الدخول بجوجل', en: 'Continue with Google' },
  resetPassword: { ar: 'نسيت الباسورد؟', en: 'Forgot password?' },
  account: { ar: 'حسابي', en: 'My account' },
  admin: { ar: 'الإدارة', en: 'Admin' },
  settings: { ar: 'الإعدادات', en: 'Settings' },
  role: { ar: 'الدور', en: 'Role' },
  members: { ar: 'الأعضاء', en: 'Members' },
  fullOwners: { ar: 'الملاك الكاملون', en: 'Full owners' },
  makePartial: { ar: 'خليه مالك جزئي', en: 'Make partial owner' },
  makeUser: { ar: 'خليه مستخدم عادي', en: 'Make normal user' },
  remove: { ar: 'إزالة', en: 'Remove' },
  addFullOwner: { ar: 'أضف مالك كامل (بالإيميل)', en: 'Add a full owner (by email)' },
  lastOwnerWarning: {
    ar: 'مش مسموح تشيل آخر مالك كامل. النظام هيرفض العملية.',
    en: 'The last full owner cannot be removed. The server will refuse it.',
  },
  language: { ar: 'اللغة', en: 'Language' },
  defaultLanguage: { ar: 'اللغة الافتراضية للزوار', en: 'Default language for visitors' },
  providers: { ar: 'المزوّدون', en: 'Providers' },
  providerNote: {
    ar: 'التبديل من الإعدادات مسموح للمالك الكامل، وبيكتب في ملف الإعداد.',
    en: 'Switching providers is for the full owner and writes to the settings file.',
  },
  signedOutNote: { ar: 'انت مش داخل بحساب. المكتبة مفتوحة للقراءة.', en: 'You are not signed in. The library is open to read.' },
  needAccount: { ar: 'الحساب مطلوب للإدارة والحفظ.', en: 'An account is needed for admin work and saving.' },
  noResults: { ar: 'مفيش نتيجة.', en: 'No results.' },
  loading: { ar: 'بيحمّل…', en: 'Loading…' },
  error: { ar: 'حصل خطأ', en: 'Something went wrong' },
  officialLink: { ar: 'الموقع الرسمي', en: 'Official site' },
  price: { ar: 'السعر', en: 'Price' },
  arabicSupport: { ar: 'دعم العربي', en: 'Arabic support' },
  category: { ar: 'القسم', en: 'Category' },
  back: { ar: 'رجوع', en: 'Back' },
  signInToContinue: { ar: 'سجّل الدخول تكمل.', en: 'Sign in to continue.' },
  ownerBootstrap: {
    ar: 'أول دخول بإيميل المالك بينشئ سجل الملاك تلقائيًا.',
    en: 'The first sign-in with the owner email creates the owners register.',
  },
  savedOnDevice: { ar: 'محفوظ على جهازك', en: 'Saved on this device' },
};

export type TKey = keyof typeof dict;
export const makeT = (lang: Lang) => (key: TKey): string => dict[key][lang];
