// The settings schema: which personal settings exist and what each one offers.
// Owners (full and partial) edit it from Admin; everyone sets their own values in Settings.
// Stored as settingsSchema/{key}; values live in users/{uid}.prefs. When the schema collection is
// empty the built-in defaults below are shown, so a new install is never blank.
export type SettingType = 'toggle' | 'choice' | 'number';
export type Opt = { value: string; ar: string; en: string };
export type SettingDef = {
  key: string;
  type: SettingType;
  ar: string;
  en: string;
  hintAr?: string;
  hintEn?: string;
  group: 'appearance' | 'reading' | 'browsing' | 'accessibility' | 'other';
  order: number;
  def: string | number | boolean;
  options?: Opt[];
  min?: number;
  max?: number;
  enabled: boolean;
  lib?: string; // maps to a library preference that already exists (theme, font, ...)
};

export const GROUPS: { id: SettingDef['group']; ar: string; en: string }[] = [
  { id: 'appearance', ar: 'المظهر', en: 'Appearance' },
  { id: 'reading', ar: 'القراءة', en: 'Reading' },
  { id: 'browsing', ar: 'التصفح', en: 'Browsing' },
  { id: 'accessibility', ar: 'سهولة الاستخدام', en: 'Accessibility' },
  { id: 'other', ar: 'أخرى', en: 'Other' },
];

const o = (value: string, ar: string, en: string): Opt => ({ value, ar, en });

export const BUILTIN: SettingDef[] = [
  { key: 'theme', type: 'choice', ar: 'الثيم', en: 'Theme', group: 'appearance', order: 10, def: 'auto', enabled: true, lib: 'theme', options: [o('auto', 'حسب الجهاز', 'Follow device'), o('light', 'فاتح', 'Light'), o('dark', 'غامق', 'Dark')] },
  { key: 'tone', type: 'choice', ar: 'درجة اللون', en: 'Color tone', group: 'appearance', order: 20, def: 'umber', enabled: true, lib: 'tone', options: [o('umber', 'بني كلاسيك', 'Classic brown'), o('coffee', 'بني غامق', 'Dark brown'), o('sand', 'بني فاتح', 'Light brown'), o('slate', 'رمادي دافي', 'Warm gray')] },
  { key: 'density', type: 'choice', ar: 'كثافة العرض', en: 'Density', group: 'appearance', order: 30, def: 'comfortable', enabled: true, options: [o('comfortable', 'مريحة', 'Comfortable'), o('compact', 'مضغوطة', 'Compact')] },
  { key: 'font', type: 'choice', ar: 'حجم الخط', en: 'Font size', group: 'reading', order: 10, def: 'n', enabled: true, lib: 'font', options: [o('n', 'عادي', 'Normal'), o('b', 'كبير', 'Large'), o('xl', 'أكبر', 'Largest')] },
  { key: 'leading', type: 'choice', ar: 'المسافة بين السطور', en: 'Line spacing', group: 'reading', order: 20, def: 'normal', enabled: true, options: [o('normal', 'عادية', 'Normal'), o('relaxed', 'مريحة', 'Relaxed'), o('loose', 'واسعة', 'Wide')] },
  { key: 'width', type: 'choice', ar: 'عرض المحتوى', en: 'Content width', group: 'reading', order: 30, def: 'normal', enabled: true, options: [o('normal', 'عادي', 'Normal'), o('wide', 'عريض', 'Wide')] },
  { key: 'view', type: 'choice', ar: 'تفاصيل الأدوات', en: 'Tool cards', group: 'browsing', order: 10, def: 'cards', enabled: true, lib: 'view', options: [o('cards', 'مفصلة', 'Detailed'), o('compact', 'مضغوطة', 'Compact')] },
  { key: 'cats', type: 'choice', ar: 'الأقسام في الرئيسية', en: 'Home categories', group: 'browsing', order: 20, def: 'grid', enabled: true, lib: 'cats', options: [o('grid', 'شبكة', 'Grid'), o('list', 'قائمة', 'List')] },
  { key: 'sort', type: 'choice', ar: 'الترتيب الافتراضي', en: 'Default sort', group: 'browsing', order: 30, def: 'id', enabled: true, lib: 'sort', options: [o('id', 'حسب الرقم', 'By number'), o('name', 'أبجدي', 'By name'), o('guide', 'أصحاب الأدلة أولًا', 'Guided first')] },
  { key: 'motion', type: 'toggle', ar: 'تقليل الحركة', en: 'Reduce motion', hintAr: 'يوقف الانتقالات والحركات.', hintEn: 'Turns off transitions and animations.', group: 'accessibility', order: 10, def: false, enabled: true },
  { key: 'links', type: 'toggle', ar: 'تسطير الروابط', en: 'Underline links', group: 'accessibility', order: 20, def: false, enabled: true },
  { key: 'contrast', type: 'toggle', ar: 'تباين عالي', en: 'High contrast', group: 'accessibility', order: 30, def: false, enabled: true },
];

export const sortDefs = (a: SettingDef[]) => [...a].sort((x, y) => x.order - y.order || x.key.localeCompare(y.key));

export const validKey = (k: string) => /^[a-z][a-z0-9_]{1,39}$/.test(k);

// Firestore refuses undefined; the rules also fix the allowed field names.
export function toDoc(d: SettingDef): Record<string, unknown> {
  const { key: _k, ...rest } = d;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) out[k] = v;
  return out;
}

export function coerce(def: SettingDef, v: unknown): string | number | boolean {
  if (def.type === 'toggle') return typeof v === 'boolean' ? v : Boolean(def.def);
  if (def.type === 'number') {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return Number(def.def);
    return Math.min(def.max ?? n, Math.max(def.min ?? n, n));
  }
  const ok = (def.options || []).some((x) => x.value === v);
  return ok ? String(v) : String(def.def);
}
