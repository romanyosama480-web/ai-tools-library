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
      <div className="dash" data-testid="dash">
        <ul className="dash-stats">
          <li><b>{tools.length}</b><span>{tx('أداة','tools')}</span></li>
          <li><b>{catMeta.length}</b><span>{tx('قسم','categories')}</span></li>
          <li><b>{guides.length}</b><span>{tx('دليل كامل','full guides')}</span></li>
          <li><b>{cos.length}</b><span>{tx('شركة','companies')}</span></li>
          <li><b>{deepTotal}</b><span>{tx('تحليل معمّق','deep dives')}</span></li>
        </ul>
        <div className="dash-actions">
          <Link className="dash-action is-main" to="/explore">
            <b>{tx('استكشاف متقدم','Advanced explore')}</b>
            <span>{tx('فلتر بالقسم والسعر والعربي والمنصة، وعرض مضغوط أو مفصل.','Filter by category, price, Arabic support and platform, compact or detailed.')}</span>
          </Link>
          <Link className="dash-action" to="/search">
            <b>{tx('دوّر على أداة','Find a tool')}</b>
            <span>{tx('بالاسم أو بالاستخدام، في كل الأدوات.','By name or by what you need, across every tool.')}</span>
          </Link>
          <Link className="dash-action" to="/mine">
            <b>{tx('قائمتي','My list')}</b>
            <span>{tx('الأدوات اللي اخترتها، ومحفوظة على جهازك.','The tools you picked, saved on your device.')}</span>
          </Link>
          <Link className="dash-action" to="/compare">
            <b>{tx('قارن','Compare')}</b>
            <span>{tx('قارن لحد 4 أدوات جنب بعض.','Put up to 4 tools side by side.')}</span>
          </Link>
          <Link className="dash-action" to="/guide">
            <b>{tx('الدليل','Guide')}</b>
            <span>{tx('لو تايه: موديل ولا منتج ولا وكيل، وخطة من 3 أدوات.','If you are lost: model vs product vs agent, and a 3-tool plan.')}</span>
          </Link>
          <Link className="dash-action" to="/surfaces">
            <b>{tx('بيشتغل فين؟','Where does it run?')}</b>
            <span>{tx('Android وiOS وكمبيوتر وويب.','Android, iOS, desktop and web.')}</span>
          </Link>
        </div>
      </div>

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

