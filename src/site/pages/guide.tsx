import React from 'react';
import { Bullets, Group, KeySentence, NumberedList, Paragraph, Row, Rows } from '../../ui/instinct';
import { useContent } from '../data/contentEn';
import { T } from '../lib/T';
import { useTx } from '../state/store';

// ---------- Beginner guide page
export function GuidePage() {
  const tx = useTx();
  const { glossary, picks } = useContent();
  return (
    <>
      <Group nav label={tx('الجزء الأول', 'Part one')} heading={tx('ليه الواحد بيحس بالتوهة؟', 'Why does it feel overwhelming?')}>
        <Paragraph>{tx('أغلب التوهة سببها إن أربع حاجات مختلفة بتتسمى كلها "ذكاء اصطناعي". لما تفرق بينهم، نص الزحمة بيختفي.', 'Most of the confusion comes from four different things all being called "AI". Once you can tell them apart, half the clutter disappears.')}</Paragraph>
        <Rows>
          <Row number={1} name={tx('الموديل (Model)', 'The model')} detail={tx('العقل نفسه. بيتغير كل شهور.', 'The brain itself. It changes every few months.')} />
          <Row number={2} name={tx('المنتج (App)', 'The product (app)')} detail={tx('الواجهة اللي بتتكلم بيها. بيفضل ويغير الموديل جواه.', 'The interface you talk to. It stays while it swaps the model inside.')} />
          <Row number={3} name={tx('الوكيل (Agent)', 'The agent')} detail={tx('منتج بيتصرف: يفتح مواقع ويكتب ملفات ويكمل مهمة.', 'A product that acts: opens sites, writes files, finishes a task.')} />
          <Row number={4} name={tx('الأداة المتخصصة', 'The specialized tool')} detail={tx('صورة أو فيديو أو صوت أو أكواد برمجية. لكل مجال سوقه.', 'Image, video, audio or code. Each field has its own market.')} />
        </Rows>
        <KeySentence>{tx('المنتج بيفضل، والموديل بيتغير. تعلم المهارات والمنتجات أنفع من حفظ أسماء الموديلات.', 'Products stay, models change. Learning skills and products pays off more than memorizing model names.')}</KeySentence>
      </Group>

      <Group label={tx('الجزء الثاني', 'Part two')} heading={tx('خطة بسيطة بدل ما تجرب كل حاجة', 'A simple plan instead of trying everything')}>
        <Paragraph>{tx('ده رأي مني مبني على اللي قريته، مش حقيقة مثبتة. الفكرة إن كل ما تعرف أكتر بتشوف حجم اللي مش عارفه، وده طبيعي. اللي بيخفف التوهة إنك تحدد هدف، مش إنك تغطي كل حاجة.', 'This is my opinion based on what I read, not a proven fact. The more you know, the more you see how much you do not know, and that is normal. What eases the overwhelm is setting one goal, not covering everything.')}</Paragraph>
        <NumberedList items={[
          tx('حدد هدف واحد لـ4 أسابيع، مثلًا: أذاكر مادة، أو أبني مشروع، أو أكتب بحث.', 'Set one goal for 4 weeks, for example: study a subject, build a project, or write a paper.'),
          tx('اختار 3 أدوات بس: مساعد عام (ChatGPT أو Claude أو Gemini)، وNotebookLM للمذاكرة من مصادرك، وPerplexity للبحث بمصادر.', 'Pick only 3 tools: a general assistant (ChatGPT, Claude or Gemini), NotebookLM for studying from your sources, and Perplexity for sourced search.'),
          tx('جرّب كل أداة على نفس المهمة الحقيقية، وسجل في سطر واحد: إيه اللي نفع وإيه اللي لأ.', 'Try each tool on the same real task, and note in one line: what worked and what did not.'),
          tx('أي أداة تانية تدخلها فقط لما يكون عندك مهمة محتاجاها، مش لأنها جديدة.', 'Add any other tool only when you have a task that needs it, not because it is new.'),
          tx('مرة كل شهر افتح صفحة "جديد" في الموسوعة وشوف لو في حاجة تهمك فعلًا. مش محتاج تتابع الأخبار يوميًا.', 'Once a month, open the library\'s "New" page and see if anything actually matters to you. You do not need to follow the news daily.'),
        ]} />
      </Group>

      <Group label={tx('الجزء الثالث', 'Part three')} heading={tx('قواعد أمان وجودة تنفع مع أي أداة', 'Safety and quality rules that work with any tool')}>
        <Bullets items={[
          tx('الإجابة المكتوبة بثقة مش دليل. اطلب المصادر وافتحها، خصوصًا في الأرقام والطب والقانون والمال.', 'A confidently written answer is not proof. Ask for sources and open them, especially for numbers, medicine, law and money.'),
          tx('ما تحطش في أي أداة بيانات حساسة (كلمات مرور، أرقام بطاقات، مستندات هوية) إلا لو فهمت سياسة الخصوصية.', 'Never put sensitive data (passwords, card numbers, ID documents) into any tool unless you understand its privacy policy.'),
          tx('الوكلاء اللي بيتصرفوا بدالك (يدفعوا أو يبعتوا رسايل) خلي ليهم موافقة منك قبل أي خطوة.', 'Agents that act on your behalf (pay or send messages) should need your approval before any step.'),
          tx('الاشتراكات: أغلب الأدوات بتبدأ مجانية بحدود وبتغلي. اقرا الأسعار الحقيقية بالجنيه وطرق الدفع المتاحة في مصر.', 'Subscriptions: most tools start free with limits and get expensive. Read the real prices in Egyptian pounds and the payment methods available in Egypt.'),
          tx('استنساخ صوت أو وش حد بدون موافقته غير أخلاقي وغالبًا غير قانوني.', 'Cloning someone\'s voice or face without their consent is unethical and usually illegal.'),
          tx('في الدراسة، اعرف قواعد جامعتك قبل ما تستخدم الذكاء الاصطناعي في واجب أو بحث.', 'For study, know your university\'s rules before using AI in an assignment or paper.'),
        ]} />
      </Group>

      <Group label={tx('الجزء الرابع', 'Part four')} heading={tx('مصطلحات لازم تعرفها', 'Terms you need to know')}>
        <dl className="lib-glossary">
          {glossary.map(([k, v]) => (
            <div key={k}><dt><T s={k} /></dt><dd><T s={v} /></dd></div>
          ))}
        </dl>
      </Group>

      <Group label={tx('الجزء الخامس', 'Part five')} heading={tx('لو عايز X، ابدأ بـ Y', 'If you want X, start with Y')}>
        <Rows>{picks.map((p, i) => <Row key={p.need} number={i + 1} name={p.tool} detail={`${p.need}. ${p.why}`} />)}</Rows>
      </Group>
    </>
  );
}

