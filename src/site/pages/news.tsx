import React from 'react';
import { Callout, Group, NumberedList, Paragraph, Row, Rows } from '../../ui/instinct';
import { useContent } from '../data/contentEn';
import { useTx } from '../state/store';

// ---------- News / sunsets page
export function NewsPage() {
  const tx = useTx();
  const { news, sunsets } = useContent();
  return (
    <>
      <Group nav label={tx('حتى 1 ديسمبر 2026', 'Up to December 1, 2026')} heading={tx('إيه اللي جد في نوفمبر 2026؟', 'What happened in November 2026?')}>
        <Paragraph>{tx('خلاصة الإعلانات من ToolChase وRecaply وAI Hypedia وسجل النماذج. التواريخ زي ما الشركات كتبتها حسب المقالات، وأنا مفتحتش صفحات الشركات.', 'A summary of announcements from ToolChase, Recaply, AI Hypedia and the models log. Dates are as the companies wrote them according to those articles; I did not open the companies\' own pages.')}</Paragraph>
        <Rows>{news.map((n, i) => <Row key={n.t} number={i + 1} name={n.t} detail={n.n} value={n.d} />)}</Rows>
      </Group>
      <Group label={tx('مواعيد إيقاف', 'Shutdown dates')} heading={tx('حاجات هتتقفل في ديسمبر 2026', 'Things closing in December 2026')}>
        <Callout title={tx('لو بتستخدم واحدة منهم', 'If you use one of them')} tone="warning">{tx('المواعيد الأربعة الأولى اتأكدت من صفحات المصدر الرسمي (روابطها في القايمة تحت) يوم 3 ديسمبر 2026. موعد Arc من ToolChase بس. المواعيد بتتغير. حمّل بياناتك وحفظ التعليمات قبل الموعد.', 'The first four dates were confirmed on the official source pages (linked below) on December 3, 2026. The Arc date is from ToolChase only. Dates change. Download your data and save your instructions before the date.')}</Callout>
        <Rows>{sunsets.map((n, i) => <Row key={n.t} number={i + 1} name={n.t} detail={n.n} value={n.d} />)}</Rows>
        <ul className="lib-srclist">{sunsets.filter((n) => n.srcs).map((n) => <li key={n.t}><bdi>{n.t}</bdi>: {n.srcs!.map(([l, u], i) => <span key={u}>{i ? ' · ' : ''}<a href={u} target="_blank" rel="noopener noreferrer">{l}</a></span>)}</li>)}</ul>
      </Group>
      <Group label={tx('اللي ظهر كاتجاه', 'What showed up as a trend')} heading={tx('تلات اتجاهات واضحة', 'Three clear trends')}>
        <NumberedList items={[
          tx('الوكلاء بياخدوا أجهزة خاصة بيهم وقواعد وموافقات بشرية: boxes.dev وIslo وChatGPT Work.', 'Agents are getting their own machines, rules and human approvals: boxes.dev, Islo and ChatGPT Work.'),
          tx('الوكلاء بيتشاركوا الملفات والسياق عبر MCP: FlashDrive وOpenCrawl وCanva MCP وAWS Quick.', 'Agents share files and context through MCP: FlashDrive, OpenCrawl, Canva MCP and AWS Quick.'),
          tx('نماذج مفتوحة قريبة من المغلقة في مهام كتير، وبتراخيص مختلفة: Kimi وQwen وDeepSeek وAmazon Ergo.', 'Open models are close to closed ones on many tasks, with different licences: Kimi, Qwen, DeepSeek and Amazon Ergo.'),
        ]} />
      </Group>
    </>
  );
}

