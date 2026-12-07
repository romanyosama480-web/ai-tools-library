import React from 'react';
import { Callout, Group, Heading, Paragraph, Row, Rows, Table } from '../../ui/instinct';
import { useContent } from '../data/contentEn';
import { v3cats } from '../lib/deep';
import { V3Card } from '../components/deepcards';
import { useTx } from '../state/store';

// ---------- Models page
export function ModelsPage() {
  const mod = v3cats.find((c) => c.id === 'models');
  const tx = useTx();
  const { hwPicks, licences, models } = useContent();
  return (
    <>
      <Group nav label={tx('الفرق المهم', 'The important difference')} heading={tx('الموديل غير المنتج', 'A model is not a product')}>
        <Paragraph>{tx('ChatGPT منتج، وGPT-6.2 موديل جواه. Claude منتج، وClaude Fable 5.2 موديل. الشركة بتغير الموديل في المنتج من غير ما الاسم يتغير، فتعلم المنتجات أنفع من حفظ أسماء الموديلات. وأحيانًا الاسم في الإعلان بيختلف عن اللي بيظهر عندك حسب خطتك وبلدك.', 'ChatGPT is a product, and GPT-6.2 is a model inside it. Claude is a product, and Claude Fable 5.2 is a model. The company swaps the model inside the product without changing the name, so learning products pays off more than memorizing model names. Sometimes the name in an announcement differs from what you see, depending on your plan and country.')}</Paragraph>
        <Callout title={tx('مصادر التواريخ', 'Date sources')} tone="note">{tx('التواريخ من سجل newaimodelstracker.com (22 نوفمبر 2026) ومن ToolChase وRecaply وAI Hypedia، كلها مقالات طرف تالت. موديلات GPT-6.2 وClaude Fable/Mythos 5.2 وGemini 4 Neon ليها رابط مصدر رسمي تحتها (اتفتح وراجعته 3 ديسمبر 2026). الباقي لسه من مقالات طرف تالت.', 'Dates come from the newaimodelstracker.com log (November 22, 2026) and from ToolChase, Recaply and AI Hypedia, all third-party articles. GPT-6.2, Claude Fable/Mythos 5.2 and Gemini 4 Neon each have an official source link below (opened and checked December 3, 2026). The rest still come from third-party articles.')}</Callout>
      </Group>
      <Group label={tx(`${models.length} شركة`, `${models.length} companies`)} heading={tx('آخر إصدارات كل شركة', 'Latest releases from each company')}>
        {models.map((m) => (
          <div className="lib-co" key={m.co}>
            <Heading sub={tx(`${m.items.length} إصدار`, `${m.items.length} releases`)}><bdi>{m.co}</bdi></Heading>
            <Rows>
              {m.items.map((x) => <Row key={x.n} name={x.n} detail={`${x.note}`} value={x.d} />)}
            </Rows>
            {m.items.filter((x: any) => x.src).map((x: any) => <p className="lib-src" key={x.n}>{tx('مصدر رسمي: ', 'Official source: ')}<a href={x.src} target="_blank" rel="noopener noreferrer"><bdi>{x.n}</bdi></a></p>)}
          </div>
        ))}
      </Group>
      <Group label={tx('للي هيشغل موديل بنفسه', 'For anyone running a model themselves')} heading={tx('الموديلات المفتوحة وتراخيصها', 'Open models and their licences')}>
        <Paragraph>{tx('"مفتوح الأوزان" مش معناه إنك تعمل أي حاجة. الجدول بيلخص التراخيص من مقالة SecondTalent. اقرا الترخيص الأصلي قبل الاستخدام التجاري.', '"Open weights" does not mean you can do anything. The table summarizes licences from a SecondTalent article. Read the original licence before commercial use.')}</Paragraph>
        <Table
          caption={tx('الترخيص والاستخدام التجاري', 'Licence and commercial use')}
          options={licences.map((l, i) => ({ number: i + 1, name: l[0] }))}
          rows={[
            { label: tx('الترخيص', 'Licence'), values: licences.map((l) => l[1]) },
            { label: tx('استخدام تجاري', 'Commercial use'), values: licences.map((l) => l[2]) },
            { label: tx('النسبة والإشعار', 'Attribution and notice'), values: licences.map((l) => l[3]) },
            { label: tx('حدود وشروط', 'Limits and conditions'), values: licences.map((l) => l[4]) },
          ]}
        />
        <Heading>{tx('اختار حسب جهازك', 'Choose for your machine')}</Heading>
        <Rows>{hwPicks.map((h, i) => <Row key={h[0]} number={i + 1} name={h[1]} detail={`${h[0]}. ${h[2]}`} />)}</Rows>
      </Group>
      {mod && (
        <Group label={tx('من خريطة ديسمبر 2026', 'From the December 2026 map')} heading={tx('شرح الموديلات الكبيرة', 'The big models explained')}>
          {mod.tools.map((t) => <V3Card key={t.name} t={t} />)}
        </Group>
      )}
    </>
  );
}

