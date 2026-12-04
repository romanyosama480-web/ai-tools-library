import React from 'react';
import { Callout, Group, Link, Row, Rows } from '../../ui/instinct';
import { tools } from '../data/tools';
import { catMeta, groups } from '../data/meta';
import { cos, guides } from '../data/platform';
import { picks } from '../data/content';
import { countBy, slugOf } from '../lib/lookup';
import { deepTotal } from '../lib/deep';
import { useStore, useTx } from '../state/store';

// ---------- Home page
export function Home() {
  const store = useStore();
  const tx = useTx();
  return (
    <>
      <Group label={tx('المنصة (المرحلة الأولى)', 'The platform (stage one)')} heading={tx('ابدأ من هنا', 'Start here')}>
        <Rows>
          <Row number={1} name={tx('استكشاف متقدم', 'Advanced explore')} detail={tx('فلتر بالقسم والسعر والعربي والمنصة (Android وiOS وكمبيوتر)، وعرض مضغوط أو مفصل.', 'Filter by category, price, Arabic support and platform (Android, iOS, desktop), with compact or detailed view.')} />
          <Row number={2} name={tx(`${guides.length} دليل كامل`, `${guides.length} full guides`)} detail={tx('روابط رسمية للتحميل والتسجيل، وخطوات التثبيت وإنشاء الحساب وأول استخدام.', 'Official download and signup links, with install, account creation and first-use steps.')} />
          <Row number={3} name={tx(`${cos.length} شركة`, `${cos.length} companies`)} detail={tx('شركة ← موديل ← تطبيق، وخريطة علاقات لكل أداة.', 'Company, model, app, and a relationship map for every tool.')} />
          <Row number={4} name={tx('قائمتي والمقارنة', 'My list and compare')} detail={tx('اختار أدواتك وقارن لحد 4 أدوات، وبيتحفظوا على جهازك.', 'Pick your tools and compare up to 4; they are saved on your device.')} />
        </Rows>
        <div className="lib-cta">
          <Link className="file-button is-compact" to="/explore">{tx('استكشف', 'Explore')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/surfaces">{tx('بيشتغل فين؟', 'Where does it run?')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/companies">{tx('الشركات', 'Companies')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/tree">{tx('الهيكل', 'Tree')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/compare">{tx('قارن', 'Compare')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/mine">{tx('قائمتي', 'My list')}</Link>
        </div>
      </Group>

      <Group label={tx('الأقدم', 'The classics')} heading={tx('تحب تبدأ منين؟', 'Where would you like to start?')}>
        <Rows>
          <Row number={1} name={tx('تايه ومش عارف تبدأ بإيه', 'Lost and not sure where to start')} detail={tx('اقرا الدليل: الفرق بين الموديل والمنتج والوكيل، وخطة بسيطة من 3 أدوات.', 'Read the guide: the difference between model, product and agent, plus a simple 3-tool plan.')} />
          <Row number={2} name={tx('عندي مهمة محددة', 'I have a specific task')} detail={tx("جدول 'لو عايز X ابدأ بـ Y' تحت، وكل صف بيودي على قسمه.", "The 'If you want X, start with Y' table below; each row leads to its category.")} />
          <Row number={3} name={tx('عايز أدور على أداة بالاسم أو الاستخدام', 'I want to find a tool by name or use')} detail={tx('صفحة البحث بتدور في كل الـ786 أداة بفلاتر السعر والعربي.', 'The search page covers every tool with price and Arabic filters.')} />
          <Row number={4} name={tx('مهتم بالموديلات نفسها', 'I care about the models themselves')} detail={tx('صفحة الموديلات: كل شركة وآخر إصداراتها وتراخيص الموديلات المفتوحة.', 'The models page: every company, its latest releases, and open-model licenses.')} />
        </Rows>
        <div className="lib-cta">
          <Link className="file-button is-compact" data-variant="secondary" to="/guide">{tx('الدليل', 'Guide')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/search">{tx('البحث', 'Search')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/models">{tx('الموديلات', 'Models')}</Link>
          <Link className="file-button is-compact" data-variant="secondary" to="/news">{tx('جديد نوفمبر 2026', 'New in November 2026')}</Link>
        </div>
      </Group>

      <Callout title={tx('قد إيه الموسوعة دي شاملة؟', 'How complete is this library?')} tone="warning">
        {tx(`فيها ${tools.length} أداة في ${catMeta.length} قسم، وتحليل معمّق (مميزات وعيوب وبدائل وترشيح) لـ${deepTotal} مدخل. مش كل أداة في العالم: بتظهر أدوات جديدة كل يوم، ومفيش مصدر واحد بيحصرها. ${tools.filter((t) => t.fresh).length} أداة اتضافت في ديسمبر 2026 من مقالات مقارنة وفهارس، ووصفها مختصر ومعلّم بعلامة "إضافة ديسمبر 2026". الأسعار أمريكية من مصادر خارجية وبتتغير، فراجع الموقع الرسمي قبل الدفع.`, `It holds ${tools.length} tools in ${catMeta.length} categories, with deep dives (pros, cons, alternatives and a verdict) for ${deepTotal} entries. Not every tool in the world: new tools appear daily and no single source counts them all. ${tools.filter((t) => t.fresh).length} tools were added in December 2026 from comparison articles and indexes, with short descriptions flagged "Added December 2026". Prices are US prices from external sources and change, so check the official site before paying.`)}
      </Callout>

      {groups.map((g) => (
        <Group key={g.id} label={g.note} heading={g.ar}>
          <ul className={store.prefs.cats === 'list' ? 'lib-cats is-list' : 'lib-cats'}>
            {catMeta.filter((c) => c.g === g.id && !store.hcats.includes(c.key)).map((c) => (
              <li key={c.key}>
                <Link className="lib-cat" to={`/c/${slugOf(c.key)}`}>
                  <span className="lib-cat-name">{c.ar}</span>
                  <span className="lib-cat-n">{countBy[c.key] || 0} {tx('أداة', 'tools')}</span>
                  <span className="lib-cat-d">{c.intro.split('. ')[0]}.</span>
                </Link>
              </li>
            ))}
          </ul>
        </Group>
      ))}

      {store.ccats.length > 0 && (
        <Group label={tx('أقسامك', 'Yours')} heading={tx('الأقسام المخصصة', 'Custom categories')}>
          <ul className={store.prefs.cats === 'list' ? 'lib-cats is-list' : 'lib-cats'}>
            {store.ccats.map((c) => (
              <li key={c.key}>
                <Link className="lib-cat" to={`/c/${slugOf(c.key)}`}>
                  <span className="lib-cat-name">{c.ar}</span>
                  <span className="lib-cat-n">{store.merged.filter((t) => t.c === c.key).length} {tx('أداة', 'tools')}</span>
                  <span className="lib-cat-d">{tx('قسم مخصص أضفته من الإعدادات.', 'A custom category you added in Settings.')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Group>
      )}

      <Group label={tx('لو مستعجل', 'In a hurry')} heading={tx('لو عايز X، ابدأ بـ Y', 'If you want X, start with Y')}>
        <Rows>
          {picks.map((p, i) => <Row key={p.need} number={i + 1} name={p.tool} detail={`${p.need}. ${p.why}`} />)}
        </Rows>
        <Caption2 />
      </Group>
    </>
  );
}
export function Caption2() {
  const tx = useTx();
  return <p className="lib-count">{tx('كل ترشيح في الجدول رأي مبني على المصادر والتحليلات اللي في الموسوعة، مش اختبار شخصي مني.', 'Every pick in this table is an opinion built on the sources and analysis in this library, not personal testing.')}</p>;
}

