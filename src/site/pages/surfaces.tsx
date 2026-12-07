import React, { useState } from 'react';
import { ChoiceRow, Group, Link } from '../../ui/instinct';
import { type Guide } from '../data/platform';
import { SK, STL, type SKey } from '../data/surfaces';
import { profById, profiles, toolById, toolPath } from '../lib/lookup';
import { T } from '../lib/T';
import { useTx } from '../state/store';

// ---------- Surfaces and levels
export function SurfaceTable({ id, g }: { id: number; g: Guide }) {
  const tx = useTx();
  const pr = profById[id];
  if (pr) {
    return (
      <div className="pf-scroll">
        <table className="pf-table pf-surf">
          <thead><tr><th>{tx('المكان', 'Place')}</th><th>{tx('الحالة', 'Status')}</th><th>{tx('تفاصيل', 'Details')}</th></tr></thead>
          <tbody>
            {pr.surfaces.map((x) => (
              <tr key={x.k}>
                <th>{SK[x.k]}</th>
                <td><span className={`pf-dot pf-${x.s}`}>●</span> {STL[x.s]}</td>
                <td><T s={x.note} />{x.src ? <> <a href={x.src} target="_blank" rel="noopener noreferrer">{tx('المصدر', 'Source')}</a></> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="lib-meta">{tx(`اتراجع في ${pr.checked}. الحالة بتتغير بسرعة خصوصًا على واتساب، و"مفيش (رسمي)" معناها ما لقيناش مصدر رسمي يثبته.`, `Reviewed on ${pr.checked}. Status changes fast, especially on WhatsApp, and "none (official)" means we found no official source proving it.`)}</p>
      </div>
    );
  }
  const rows: [SKey, boolean][] = [['web', true], ['android', !!g.android], ['ios', !!g.ios], ['desktop', !!g.desktop]];
  return (
    <div>
      <ul className="pf-tree">{rows.map(([k, ok]) => <li key={k}>{SK[k]}: {ok ? <><span className="pf-dot pf-yes">●</span> {tx('موجود (رابط رسمي فوق)', 'available (official link above)')}</> : <><span className="pf-dot pf-no">●</span> {tx('مش موثق', 'not verified')}</>}</li>)}</ul>
      <p className="lib-meta">{tx('البوتات جوه واتساب وMessenger وTelegram وإضافات المتصفح والأجهزة لسه ما اتوثقتش لأداة دي. بتتضاف في الدفعات الجاية.', 'Bots inside WhatsApp, Messenger and Telegram, browser extensions and devices are not verified for this tool yet. They are added in upcoming batches.')}</p>
    </div>
  );
}
export function Levels({ id }: { id: number }) {
  const tx = useTx();
  const pr = profById[id];
  const [lv, setLv] = useState<'b' | 'm' | 'p'>('b');
  if (!pr) return null;
  const items = pr.levels[lv];
  return (
    <Group label={tx('3 مستويات', '3 levels')} heading={tx('اشرحلي حسب مستواي', 'Explain by my level')}>
      <ChoiceRow label={tx('مستواك', 'Your level')} value={lv} onChange={(v: string) => setLv(v as 'b' | 'm' | 'p')} options={[{ value: 'b', label: tx('مبتدئ من الصفر', 'Beginner from zero') }, { value: 'm', label: tx('متوسط', 'Intermediate') }, { value: 'p', label: tx('محترف', 'Pro') }]} />
      <ol className="pf-steps">{items.map((x, i) => <li key={i}><T s={x} /></li>)}</ol>
    </Group>
  );
}
export function SurfacesPage() {
  const tx = useTx();
  const keys: SKey[] = ['web', 'android', 'ios', 'desktop', 'browser', 'office', 'wa', 'msgr', 'ig', 'tg', 'sms', 'x'];
  return (
    <>
      <Group nav label={tx('دفعة 1 من 4', 'Batch 1 of 4')} heading={tx('بيشتغل فين؟', 'Where does it run?')}>
        <p className="lib-desc">{tx('لكل أداة: موقع، تطبيق موبايل، تطبيق كمبيوتر، إضافة متصفح، وبوتات جوه تطبيقات المراسلة. الجدول ده للأدوات اللي اتوثقت (7 دلوقتي)، وباقي الأدوات بتتضاف على دفعات.', 'For each tool: website, mobile app, desktop app, browser extension, and bots inside messaging apps. This table covers verified tools (7 so far); the rest are added in batches.')}</p>
        <div className="pf-scroll">
          <table className="pf-table pf-matrix">
            <thead><tr><th>{tx('الأداة', 'Tool')}</th>{keys.map((k) => <th key={k}>{SK[k]}</th>)}</tr></thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id}>
                  <th><Link to={toolPath(p.id)}><bdi>{toolById[p.id].n}</bdi></Link></th>
                  {keys.map((k) => { const x = p.surfaces.find((y) => y.k === k); return <td key={k}>{x ? <span className={`pf-dot pf-${x.s}`} title={STL[x.s]}>●</span> : <span className="pf-none">·</span>}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lib-meta"><span className="pf-dot pf-yes">●</span> {tx('موجود', 'available')} · <span className="pf-dot pf-limited">●</span> {tx('بشروط (بلد أو خطة)', 'conditional (country or plan)')} · <span className="pf-dot pf-ended">●</span> {tx('اتوقف', 'ended')} · <span className="pf-dot pf-no">●</span> {tx('مفيش رسمي', 'no official')} · {tx('نقطة صغيرة = مش متوثق. افتح صفحة الأداة للتفاصيل والمصادر.', 'small dot = unverified. Open the tool page for details and sources.')}</p>
      </Group>
      <Group label={tx('مهم تعرفه', 'Good to know')} heading={tx('ليه بوتات واتساب اختفت؟', 'Why did WhatsApp bots disappear?')}>
        <ol className="pf-steps">
          {tx('ar', 'en') === 'ar' ? (<>
          <li>في 15 يناير 2026 بدأ تطبيق شروط واتساب Business اللي بتمنع مساعدات الذكاء الاصطناعي العامة (مش بوتات خدمة العملاء). ده سبب خروج Copilot، وChatGPT خارج البرازيل وإيطاليا. المصادر: <a href="https://techcrunch.com/2025/11/25/microsofts-ai-chatbot-copilot-leaves-whatsapp-on-january-15/" target="_blank" rel="noopener noreferrer">TechCrunch</a> و<a href="https://chatgpt.com/call" target="_blank" rel="noopener noreferrer">صفحة OpenAI</a>.</li>
          <li>بعد كده قرار أوروبي مؤقت في يونيو 2026 رجّع ChatGPT للأرقام الأوروبية. المصدر ثانوي (مدونة Perisclaw، 3 نوفمبر 2026)، وصفحة OpenAI الرسمية بتقول "EEA وسويسرا".</li>
          <li>Meta AI هو الوحيد المدمج في واتساب في مصر وأغلب الدول. أي بوت تاني بيقول إنه "ChatGPT على واتساب" برقم مش رسمي: احذر، لأنك بتبعتله محادثاتك.</li>
          </>) : (<>
          <li>On 15 January 2026 the WhatsApp Business terms took effect, which ban general-purpose AI assistants (not customer-service bots). That is why Copilot left, and ChatGPT outside Brazil and Italy. Sources: <a href="https://techcrunch.com/2025/11/25/microsofts-ai-chatbot-copilot-leaves-whatsapp-on-january-15/" target="_blank" rel="noopener noreferrer">TechCrunch</a> and <a href="https://chatgpt.com/call" target="_blank" rel="noopener noreferrer">OpenAI's page</a>.</li>
          <li>After that, a temporary European decision in June 2026 brought ChatGPT back for European numbers. The source is secondary (the Perisclaw blog, 3 November 2026), and OpenAI's official page says "EEA and Switzerland".</li>
          <li>Meta AI is the only one built into WhatsApp in Egypt and most countries. Any other bot that says it is "ChatGPT on WhatsApp" is on an unofficial number: be careful, because you are sending it your chats.</li>
          </>)}
        </ol>
      </Group>
    </>
  );
}
