import React from 'react';
import { Callout, Facts, Group } from '../../ui/instinct';
import { tools } from '../data/tools';
import { catMeta } from '../data/meta';
import { useContent } from '../data/contentEn';
import { deepTotal } from '../lib/deep';
import { T } from '../lib/T';
import { useTx } from '../state/store';

// ---------- Sources / transparency page
export function SourcesPage() {
  const tx = useTx();
  const { sources } = useContent();
  const bySec: Record<string, [string, string][]> = {};
  sources.forEach(([s, t, u]) => (bySec[s] = bySec[s] || []).push([t, u]));
  return (
    <>
      <Group nav label={tx('الشفافية', 'Transparency')} heading={tx('إزاي اتبنت الموسوعة', 'How the library was built')}>
        <Facts items={[
          { label: tx('الأدوات', 'Tools'), value: `${tools.length}` },
          { label: tx('الأقسام', 'Categories'), value: `${catMeta.length}` },
          { label: tx('تحليل معمّق', 'Deep analysis'), value: tx(`${deepTotal} مدخل`, `${deepTotal} entries`) },
          { label: tx('إضافات ديسمبر 2026', 'December 2026 additions'), value: tx(`${tools.filter((t) => t.fresh).length} أداة`, `${tools.filter((t) => t.fresh).length} tools`) },
          { label: tx('آخر تحديث', 'Last update'), value: tx('3 ديسمبر 2026', 'December 3, 2026') },
        ]} />
        <Callout title={tx('إيه اللي اتأكد منه وإيه لأ', 'What is confirmed and what is not')} tone="warning">
          {tx('الـ485 أداة الأصلية: روابطها اتجربت في 28 نوفمبر 2026 وبعض المواقع منعت الفحص الآلي. الإضافات الجديدة: اخترتها من المقالات اللي تحت، وفحصت إن الرابط بيفتح، لكن مقدرتش أتأكد من كل موقع بنفسي، وشلت الروابط اللي معرفتش أتأكد منها. الأسعار والتقييمات أرقام طرف تالت، وكتير من المقالات مكتوبة من شركات بتبيع منتجات في نفس القسم، وعلّمت دول "موقع تابع". أسماء الموديلات الجديدة (GPT-6.2 وClaude Fable 5.2 وGemini 4 وغيرها) من مصادر ثانوية ومتحققتش من صفحات الشركات.', 'The original 485 tools: their links were tested on November 28, 2026 and some sites blocked automated checks. New additions: chosen from the articles below, and I checked that the link opens, but I could not confirm every site myself, and I removed links I could not confirm. Prices and ratings are third-party numbers, and many articles are written by companies selling products in the same category; those are flagged "affiliate site". Names of new models (GPT-6.2, Claude Fable 5.2, Gemini 4 and others) come from secondary sources and were not confirmed on company pages.')}
        </Callout>
        <Callout title={tx('إيه اللي ناقص', 'What is missing')} tone="note">
          {tx('مش كل أداة في العالم. أقسام زي الصحة والقانون والعقارات للسوق الأمريكي غالبًا. الأدوات المحلية في كل بلد (ومنها مصر) تغطيتها ضعيفة. التحليل المعمّق أعمق في الأقسام الأولى من الأقسام الأخيرة، والأدوات الجديدة ليها وصف مختصر بس.', 'Not every tool in the world. Categories like health, law and real estate are mostly the US market. Local tools in each country (Egypt included) are thinly covered. Deep analysis is deeper in the first categories than the last, and new tools only have a short description.')}
        </Callout>
      </Group>
      {Object.entries(bySec).map(([s, arr]) => (
        <Group key={s} label={tx(`${arr.length} مصدر`, `${arr.length} sources`)} heading={s}>
          <ul className="lib-src">
            {arr.map(([t, u]) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer"><T s={t} /></a></li>)}
          </ul>
        </Group>
      ))}
    </>
  );
}
