import React from 'react';
import { Group, Link } from '../../ui/instinct';
import { tools, type Tool } from '../data/tools';
import { models } from '../data/content';
import { cos, type Guide } from '../data/platform';
import { A, P, catAr, coOfTool, guideById, profById, relOf, slugOf, toolById } from '../lib/lookup';
import { T } from '../lib/T';
import { Actions, Chips, LinkBtn } from '../components/parts';
import { useTx } from '../state/store';
import { Levels, SurfaceTable } from './surfaces';

// ---------- Tool guide page
export function SetupSteps({ g, t }: { g: Guide; t: Tool }) {
  const tx = useTx();
  const steps: string[] = [];
  const has = [g.android && 'Android', g.ios && 'iPhone', g.desktop && tx('كمبيوتر', 'Desktop')].filter(Boolean) as string[];
  steps.push(has.length ? tx(`اختار منصتك (${has.join('، ')} أو الويب) وافتح الرابط الرسمي من الأزرار فوق. ما تنزلش من مواقع تانية.`, `Pick your platform (${has.join(', ')} or the web) and open the official link from the buttons above. Never download from other sites.`) : tx('الأداة بتشتغل من الويب: افتح الرابط الرسمي من الأزرار فوق.', 'The tool runs on the web: open the official link from the buttons above.'));
  if (g.android) steps.push(tx('على Android: افتح صفحة Google Play، اتأكد إن اسم الشركة المطورة صح، واضغط Install.', 'On Android: open the Google Play page, verify the developer name is correct, and tap Install.'));
  if (g.ios) steps.push(tx('على iPhone: افتح صفحة App Store، اتأكد من اسم الشركة المطورة، واضغط Get.', 'On iPhone: open the App Store page, verify the developer name, and tap Get.'));
  if (g.desktop) steps.push(tx('على الكمبيوتر: نزّل المثبت من صفحة التحميل الرسمي وشغّله. ويندوز ممكن يسألك عن إذن، اقرا اسم الناشر.', 'On desktop: download the installer from the official download page and run it. Windows may ask for permission; read the publisher name.'));
  steps.push(tx(`إنشاء الحساب: ${g.needs}`, `Account creation: ${g.needs}`));
  steps.push(tx('فعّل التحقق بخطوتين من إعدادات الحساب لو متاح. وراجع الخطة المجانية وحدودها قبل ما تدفع.', 'Enable two-factor authentication in account settings when available. Review the free plan and its limits before paying.'));
  g.use.forEach((u) => steps.push(u));
  return <ol className="pf-steps">{steps.map((x, i) => <li key={i}><T s={x} /></li>)}</ol>;
}
export function Spider({ id }: { id: number }) {
  const tx = useTx();
  const rel = relOf(id).filter((r) => toolById[r]).slice(0, 8);
  if (!rel.length) return null;
  const W = 340, H = 300, cx = W / 2, cy = H / 2, R = 108;
  return (
    <svg className="pf-spider" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tx('خريطة الأدوات المرتبطة', 'Related tools map')}>
      {rel.map((r, i) => {
        const a = (i / rel.length) * Math.PI * 2 - Math.PI / 2;
        const x = cx + R * Math.cos(a) * 1.25, y = cy + R * Math.sin(a);
        return (
          <g key={r}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="currentColor" strokeOpacity="0.3" />
            <circle cx={x} cy={y} r="4" fill="currentColor" />
            <text x={x} y={y + (Math.sin(a) >= 0 ? 17 : -9)} textAnchor="middle" fontSize="11" fill="currentColor" direction="ltr">{toolById[r].n.slice(0, 18)}</text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="30" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" direction="ltr">{toolById[id].n.slice(0, 12)}</text>
    </svg>
  );
}
export function ToolPage({ id }: { id: number }) {
  const tx = useTx();
  const t = toolById[id];
  const g = guideById[id];
  const co = coOfTool[id];
  const rel = relOf(id);
  const sameCo = co ? co.tools.filter((x) => x !== id) : [];
  if (!g) return null;
  return (
    <>
      <Group label={g.kind} heading={t.n}>
        <p className="lib-desc"><T s={t.d} /></p>
        <p className="lib-meta">{tx('القسم:', 'Category:')} <Link to={`/c/${slugOf(t.c)}`}>{catAr[t.c] || t.c}</Link>{co ? <> · {tx('الشركة:', 'Company:')} <Link to={`/co/${co.id}`}>{co.n}</Link></> : null} · {tx('السعر:', 'Price:')} {P[t.p] || t.p} · {tx('العربي:', 'Arabic:')} {A[t.a] || t.a}</p>
        <Actions id={id} />
      </Group>
      <Group label={tx('روابط رسمية مباشرة', 'Direct official links')} heading={tx('حمّل وسجّل', 'Download and sign up')}>
        <div className="pf-links">
          {t.u && <LinkBtn href={t.u}>{tx('الموقع الرسمي', 'Official site')}</LinkBtn>}
          {g.signup && <LinkBtn href={g.signup} ok={g.signup_v}>{tx('إنشاء حساب / دخول', 'Sign up / sign in')}</LinkBtn>}
          {g.android && <LinkBtn href={g.android} ok="200">Google Play</LinkBtn>}
          {g.ios && <LinkBtn href={g.ios} ok="200">App Store</LinkBtn>}
          {g.desktop && <LinkBtn href={g.desktop} ok={g.desktop_v}>{tx('تحميل للكمبيوتر', 'Desktop download')}</LinkBtn>}
          {g.docs && <LinkBtn href={g.docs} ok={g.docs_v}>{tx('الدوكيومنتشن', 'Documentation')}</LinkBtn>}
          {g.pricing && <LinkBtn href={g.pricing} ok={g.pricing_v}>{tx('الأسعار', 'Pricing')}</LinkBtn>}
          {g.library && <LinkBtn href={g.library} ok="200">{tx('مكتبة الموديلات', 'Model library')}</LinkBtn>}
        </div>
        <p className="lib-meta">{tx('علامة ✓ يعني الرابط اتفتح وقت الفحص (4 ديسمبر 2026). الروابط من غير علامة بتمنع الفحص الآلي أو ما اتفحصتش، افتحها من متصفحك وتأكد من الدومين. مفيش ملفات APK مستضافة هنا: الرابط الرسمي بس.', 'A ✓ mark means the link opened at check time (December 4, 2026). Unmarked links block automated checks or were not checked; open them in your browser and verify the domain. No hosted APK files here: official links only.')}</p>
      </Group>
      <Group label={profById[id] ? tx('متوثق ومراجع', 'Verified and reviewed') : tx('مبدئي', 'Preliminary')} heading={tx('بيشتغل فين؟', 'Where does it run?')}>
        <SurfaceTable id={id} g={g} />
      </Group>
      <Levels id={id} />
      <Group label={tx('خطوة بخطوة', 'Step by step')} heading={tx('التثبيت والتسجيل وأول استخدام', 'Install, sign up and first use')}>
        <SetupSteps g={g} t={t} />
      </Group>
      {g.models.length > 0 && co && (
        <Group label={tx('الشركة ← الموديل ← التطبيق', 'Company, model, app')} heading={tx('الموديلات اللي وراه', 'The models behind it')}>
          <ul className="pf-tree">
            <li><Link to={`/co/${co.id}`}>{co.n}</Link><ul><li>{t.n}<ul>{g.models.map((m) => <li key={m}><T s={m} /></li>)}</ul></li></ul></li>
          </ul>
        </Group>
      )}
      <Group label={tx('تقييم', 'Assessment')} heading={tx('مميزات وعيوب', 'Pros and cons')}>
        <p className="lib-pro"><T s={t.pro} /></p>
        <p className="lib-con"><T s={t.con} /></p>
        {t.who && <p className="lib-meta">{tx('مناسب لـ:', 'Good for:')} <T s={t.who} /></p>}
        {t.pd && <p className="lib-meta">{tx('السعر (أمريكي تقريبي):', 'Price (approximate US):')} <T s={t.pd} /></p>}
        {t.note && <p className="lib-meta">{tx('ملاحظة:', 'Note:')} <T s={t.note} /></p>}
      </Group>
      {rel.length > 0 && (
        <Group label={tx('الشبكة', 'Network')} heading={tx('أدوات مرتبطة وبدائل', 'Related tools and alternatives')}>
          <Spider id={id} />
          <Chips ids={rel} />
        </Group>
      )}
      {sameCo.length > 0 && co && (
        <Group label={co.n} heading={tx('باقي منتجات نفس الشركة', 'More from this company')}><Chips ids={sameCo.slice(0, 16)} /></Group>
      )}
    </>
  );
}
