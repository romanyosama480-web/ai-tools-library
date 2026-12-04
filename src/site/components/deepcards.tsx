import React from 'react';
import { type Deep } from '../data/deepA';
import { cats as v3cats } from '../data/v3';
import { toolById } from '../lib/lookup';
import { useTx } from '../state/store';
import { T } from '../lib/T';

// ---------- Deep-analysis card + December-2026 map card
export function DeepCard({ d }: { d: Deep }) {
  const tx = useTx();
  const t = toolById[d.id];
  return (
    <div className="lib-deep">
      <div className="lib-head">
        <span className="lib-num">{d.id}</span>
        {t?.u ? <a className="lib-name lib-big" href={t.u} target="_blank" rel="noopener noreferrer"><bdi>{d.n}</bdi></a> : <span className="lib-name lib-big"><bdi>{d.n}</bdi></span>}
      </div>
      <p className="lib-tag"><T s={d.tag} /></p>
      <dl className="lib-facts">
        {d.best ? <div><dt>{tx('الأفضل لـ', 'Best for')}</dt><dd><T s={d.best} /></dd></div> : null}
        {d.who ? <div><dt>{tx('مين يناسبه', 'Who it suits')}</dt><dd><T s={d.who} /></dd></div> : null}
        <div><dt>{tx('التسعير', 'Pricing')}</dt><dd><T s={d.price} /></dd></div>
        <div><dt>{tx('العربي', 'Arabic')}</dt><dd><T s={d.ar} /></dd></div>
        <div><dt>{tx('مصر', 'Egypt')}</dt><dd><T s={d.eg} /></dd></div>
      </dl>
      <div className="lib-pcgrid">
        <div><h4 className="lib-lab">{tx('مميزات', 'Pros')}</h4><ul>{d.pros.map((x) => <li key={x}><T s={x} /></li>)}</ul></div>
        <div><h4 className="lib-lab">{tx('عيوب', 'Cons')}</h4><ul>{d.cons.map((x) => <li key={x}><T s={x} /></li>)}</ul></div>
      </div>
      {d.benefit ? <p className="lib-line"><b>{tx('الفوائد: ', 'Benefits: ')}</b><T s={d.benefit} /></p> : null}
      <p className="lib-line"><b>{tx('الأضرار: ', 'Harms: ')}</b><T s={d.harm} /></p>
      <div className="lib-alts">
        <h4 className="lib-lab">{tx('البدائل', 'Alternatives')}</h4>
        {d.alts.map((a) => (
          <p className="lib-line" key={a.n}><bdi className="lib-alt">{a.n}</bdi>{a.d ? <>: <T s={a.d} /></> : null}{a.pros ? <>. {tx('مميزات:', 'Pros:')} <T s={a.pros} /></> : null}{a.cons ? <>. {tx('عيوب:', 'Cons:')} <T s={a.cons} /></> : null}.</p>
        ))}
      </div>
      <p className="lib-verdict"><b>{tx('الترشيح: ', 'Verdict: ')}</b><T s={d.verdict} /></p>
    </div>
  );
}


export function V3Card({ t }: { t: (typeof v3cats)[number]['tools'][number] }) {
  const tx = useTx();
  return (
    <div className="lib-deep">
      <div className="lib-head"><span className="lib-name lib-big"><bdi>{t.name}</bdi></span><span className="lib-meta"><T s={t.maker} /></span></div>
      <p className="lib-tag"><T s={t.what} /></p>
      <dl className="lib-facts">
        <div><dt>{tx('الميزة', 'Strength')}</dt><dd><T s={t.good} /></dd></div>
        <div><dt>{tx('العيب', 'Weakness')}</dt><dd><T s={t.bad} /></dd></div>
        <div><dt>{tx('السعر', 'Price')}</dt><dd><T s={t.price} /></dd></div>
        <div><dt>{tx('بدائل', 'Alternatives')}</dt><dd><T s={t.alt} /></dd></div>
      </dl>
    </div>
  );
}

