import React from 'react';
import { Group, Link } from '../../ui/instinct';
import { tools } from '../data/tools';
import { models } from '../data/content';
import { cos, type Co } from '../data/platform';
import { coOfTool, toolById, toolPath } from '../lib/lookup';
import { T } from '../lib/T';
import { LinkBtn, ToolCard } from '../components/parts';
import { useTx } from '../state/store';

// ---------- Companies
export function CompaniesPage() {
  const tx = useTx();
  return (
    <Group nav label={tx(`${cos.length} شركة`, `${cos.length} companies`)} heading={tx('الشركات', 'Companies')}>
      <p className="lib-desc">{tx('كل شركة وتحتها الموديلات وبعدها التطبيقات. دي الشركات اللي اتأكدنا من منتجاتها، وباقي الأدوات بتظهر في أقسامها.', 'Every company, then its models, then its apps. These are the companies whose products we verified; other tools appear in their categories.')}</p>
      <ul className="lib-cats">
        {cos.map((c) => (
          <li key={c.id}>
            <Link className="lib-cat" to={`/co/${c.id}`}>
              <span className="lib-cat-name"><bdi>{c.n}</bdi></span>
              <span className="lib-cat-n">{c.tools.length} {tx('منتج', 'products')}</span>
              <span className="lib-cat-d">{c.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Group>
  );
}
export function CompanyPage({ co }: { co: Co }) {
  const tx = useTx();
  const ms = models.find((m) => m.co === co.mk)?.items || [];
  return (
    <>
      <Group nav label={tx('شركة', 'Company')} heading={co.n}>
        <p className="lib-desc">{co.note}</p>
        <div className="pf-links"><LinkBtn href={co.site}>{tx('الموقع الرسمي', 'Official site')}</LinkBtn></div>
      </Group>
      {ms.length > 0 && (
        <Group label={tx('المستوى الثاني', 'Level two')} heading={tx('الموديلات', 'Models')}>
          <ul className="lib-list">
            {ms.map((m) => (
              <li key={m.n} className="lib-item">
                <div className="lib-top"><span className="lib-name"><bdi>{m.n}</bdi></span><span className="lib-badge">{m.d}</span></div>
                <div className="lib-desc"><T s={m.note} /></div>
                {m.src && <div className="lib-meta"><a href={m.src} target="_blank" rel="noopener noreferrer">{tx('المصدر الرسمي', 'Official source')}</a></div>}
              </li>
            ))}
          </ul>
        </Group>
      )}
      <Group label={tx('المستوى الثالث', 'Level three')} heading={tx('التطبيقات والمنتجات', 'Apps and products')}>
        <ol className="lib-list">{co.tools.map((i) => toolById[i] && <ToolCard key={i} t={toolById[i]} />)}</ol>
      </Group>
    </>
  );
}

// ---------- hierarchy tree
export function TreePage() {
  const tx = useTx();
  const unmapped = tools.filter((t) => !coOfTool[t.id]).length;
  return (
    <Group label={tx('الهيكل الكامل', 'Full tree')} heading={tx('شركة ← موديل ← تطبيق', 'Company, model, app')}>
      <p className="lib-desc">{tx(`افتح أي شركة تشوف موديلاتها وتطبيقاتها. الشركات اللي ما اتأكدناش من ملكيتها لمنتجاتها ما اتحطتش هنا (${unmapped} أداة بتظهر في أقسامها).`, `Open any company to see its models and apps. Companies whose product ownership we could not verify are not listed here (${unmapped} tools appear in their categories).`)}</p>
      {cos.map((c) => {
        const ms = models.find((m) => m.co === c.mk)?.items || [];
        return (
          <details key={c.id} className="pf-det">
            <summary><bdi>{c.n}</bdi> · {c.tools.length} {tx('منتج', 'products')}{ms.length ? tx(` · ${ms.length} موديل`, ` · ${ms.length} models`) : ''}</summary>
            <ul className="pf-tree">
              {ms.length > 0 && <li>{tx('الموديلات', 'Models')}<ul>{ms.map((m) => <li key={m.n}><T s={m.n} /></li>)}</ul></li>}
              <li>{tx('التطبيقات', 'Apps')}<ul>{c.tools.map((i) => toolById[i] && <li key={i}><Link to={toolPath(i)}><bdi>{toolById[i].n}</bdi></Link></li>)}</ul></li>
            </ul>
            <Link to={`/co/${c.id}`}>{tx('صفحة الشركة', 'Company page')}</Link>
          </details>
        );
      })}
    </Group>
  );
}
