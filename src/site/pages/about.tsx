import React from 'react';
import { Bullets, Callout, Group, Heading, KeySentence, Paragraph } from '../../ui/instinct';
import { useTx } from '../state/store';

// ---------- About / brand / name-review page
export function AboutPage() {
  const tx = useTx();
  return (
    <>
      <Group nav label={tx('حكاية الاسم', 'The story of the name')} heading="EAI World">
        <KeySentence>{tx('اسم واحد، فكرة واحدة: كل ذكاء اصطناعي في عالم واحد.', 'One name, one idea: every AI in one world.')}</KeySentence>
        <Paragraph>{tx('كل يوم بتظهر أداة ذكاء اصطناعي جديدة، وموديل جديد، وشركة جديدة. اللي بيدخل المجال بيحس إنه واقف في زحمة من الأسماء من غير خريطة. من هنا جت الفكرة: مكان واحد منظم يلم كل ده، وليه اسم يقول الحكاية من أول نظرة.', 'Every day a new AI tool, a new model and a new company appear. Anyone entering the field feels lost in a crowd of names with no map. That is where the idea came from: one organized place that gathers all of it, with a name that tells the story at first glance.')}</Paragraph>
        <Heading>{tx('الحروف الثلاثة: EAI', 'The three letters: EAI')}</Heading>
        <Paragraph>{tx('EAI اختصار Enhanced Artificial Intelligence، يعني ذكاء اصطناعي مُعزَّز. كلمة Enhanced هي قلب الحكاية: المنصة مش بتقدم ذكاء اصطناعي خام وخلاص، بتقدمه مترتب ومشروح ومتقيّم، فتطلع منه بأحسن ما فيه. يعني الذكاء الاصطناعي بعد ما يتعزز بالتنظيم والتوثيق والشرح بلغتك.', 'EAI stands for Enhanced Artificial Intelligence. The word Enhanced is the heart of the story: the platform does not just hand you raw AI, it hands it to you organized, explained and assessed, so you get the best out of it. AI, enhanced by structure, verification and explanation in your own language.')}</Paragraph>
        <Heading>{tx('الكلمة الرابعة: World', 'The fourth word: World')}</Heading>
        <Paragraph>{tx('World يعني عالم كامل مش قايمة. في العالم فيه قارات (الأقسام)، وبلاد (الشركات)، وسكان (الأدوات والموديلات)، وطرق بينهم (المقارنات والبدائل). كل أداة ليها مكانها وجيرانها، وتقدر تتمشى من واحدة للتانية من غير ما تتوه. وكلمة Every في الشعار معناها إن الهدف هو الشمول: كل ذكاء اصطناعي، مش المشهور بس.', 'World means a whole world, not a list. A world has continents (categories), countries (companies), inhabitants (tools and models) and roads between them (comparisons and alternatives). Every tool has its place and its neighbors, and you can walk from one to the next without getting lost. The word Every in the tagline sets the goal: completeness, every AI, not only the famous ones.')}</Paragraph>
        <Heading>{tx('الشعار: Every AI. One world.', 'The tagline: Every AI. One world.')}</Heading>
        <Paragraph>{tx('جملتين قصيرين بيلخصوا الوعد: Every AI هي الاتساع، وOne world هي الوحدة. اتساع من غير ترتيب فوضى، وترتيب من غير اتساع مكتبة ناقصة. المنصة بتحاول تجمع الاتنين.', 'Two short sentences that carry the promise: Every AI is breadth, One world is unity. Breadth without order is chaos, and order without breadth is an incomplete library. The platform tries to hold both.')}</Paragraph>
        <Heading>{tx('إزاي تنطقه', 'How to say it')}</Heading>
        <Paragraph>{tx('بتتنطق حروف (إي إيه آي وورلد) أو ككلمة واحدة زي ما هي مكتوبة، والاتنين صح. أسماء الأدوات بتفضل بالإنجليزي زي ما هي، والشرح بالمصري.', 'Say it letter by letter (E-A-I World) or as a single word as written; both are fine. Tool names stay in English as they are, and explanations are in Egyptian Arabic.')}</Paragraph>
      </Group>
      <Group label={tx('قيم الهوية', 'Identity values')} heading={tx('إزاي المنصة بتتصرف', 'How the platform behaves')}>
        <Bullets items={[
          tx('الدقة قبل العدد: أي معلومة مش موثقة من مصدر رسمي بتتكتب "غير موثق"، وما بنكتبش تخمين كحقيقة.', 'Accuracy before quantity: anything not confirmed by an official source is marked "unverified", and no guess is written as fact.'),
          tx('الأدوات الجديدة بتدخل كمسودة تلقائية معلّمة بوضوح لحد ما تتراجع.', 'New tools enter as an automatic draft, clearly flagged, until they are reviewed.'),
          tx('ألوان الهوية: أسود وأبيض ورمادي وبني، وإضافات صغيرة من الأحمر والأزرق والأخضر والأصفر لكل لون معنى ثابت.', 'Brand colors: black, white, gray and brown, with small additions of red, blue, green and yellow, each with a fixed meaning.'),
        ]} />
      </Group>
      <Group label={tx('مراجعة الاسم', 'Name review')} heading={tx('هل الاسم مستخدم قبل كده؟', 'Has the name been used before?')}>
        <Callout title={tx('ده بحث سريع مش استشارة قانونية', 'This is a quick search, not legal advice')} tone="warning">
          {tx('بحثنا على الويب في 4 ديسمبر 2026 لقينا إن الحروف EAI مزدحمة جدًا: اختصار قديم في عالم دمج التطبيقات (Enterprise Application Integration)، ومشاريع على GitHub ومحاكيات روبوتات بنفس الحروف، ومؤتمر Enterprise AI World. وفي سجلات علامات تجارية أمريكية لشركة Ethicraft AI, LLC للحروف EAI. ما لقيناش منصة بنفس الاسم الكامل EAI World بنفس الفكرة، لكن ده مش دليل إن الاسم متاح. قبل ما تستخدم الاسم تجاريًا أو تسجّل دومين أو علامة، لازم بحث رسمي من محامٍ مختص في العلامات التجارية.', 'We searched the web on December 4, 2026 and found the letters EAI are very crowded: an old abbreviation in app integration (Enterprise Application Integration), GitHub projects and robot simulators with the same letters, and an Enterprise AI World conference. US trademark records also show the letters EAI for Ethicraft AI, LLC. We did not find a platform with the full name EAI World and the same idea, but that is not proof the name is available. Before using the name commercially or registering a domain or trademark, get a formal search from a trademark lawyer.')}
        </Callout>
        <ul className="lib-srclist">
          <li><a href="https://markinton.com/trademark/eai-99585030" target="_blank" rel="noopener noreferrer">{tx('سجل علامة EAI (Ethicraft AI, LLC)', 'EAI trademark record (Ethicraft AI, LLC)')}</a></li>
          <li><a href="https://wikitrademarks.com/brand/eai" target="_blank" rel="noopener noreferrer">WikiTrademarks: EAI</a></li>
          <li><a href="https://github.com/anlorla/EAI-World" target="_blank" rel="noopener noreferrer">{tx('مشروع GitHub بنفس الاسم', 'GitHub project with the same name')}</a></li>
          <li><a href="https://www.enterpriseaiworld.com/" target="_blank" rel="noopener noreferrer">Enterprise AI World</a></li>
        </ul>
        <p className="lib-meta">{tx('المصادر دي نتايج بحث مش مراجعة قانونية، وما بنادّعيش إنها كاملة.', 'These sources are search results, not a legal review, and we do not claim they are complete.')}</p>
      </Group>
    </>
  );
}

