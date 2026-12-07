import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SectionsNavHere } from './navSlot';

/* Platform shim: the File runtime's router, local state and layout primitives,
   re-implemented with the same exports, class names and DOM shape so the ported
   pages render the same outside the File sandbox. Styles: site/platform.css. */

type RouterValue = { path: string; navigate: (to: string) => void };
const RouterCtx = createContext<RouterValue>({ path: '/', navigate: () => undefined });
const readHash = (): string => { const raw = window.location.hash.replace(/^#/, ''); return raw === '' ? '/' : raw; };
const normalize = (p: string): string => { const t = p.replace(/\/+$/, ''); return t === '' ? '/' : t; };

export function FileRouter({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState<string>(readHash);
  useEffect(() => {
    const onChange = () => setPath(readHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  const navigate = useCallback((to: string) => { window.location.hash = to; }, []);
  const value = useMemo<RouterValue>(() => ({ path, navigate }), [path, navigate]);
  return <RouterCtx.Provider value={value}>{children}</RouterCtx.Provider>;
}

export function useRoutePath(): string { return useContext(RouterCtx).path; }

type LinkProps = { to: string; className?: string; children?: React.ReactNode; [key: string]: unknown };

export function Link({ to, className, children, ...rest }: LinkProps) {
  return <a {...rest} className={className} href={'#' + to}>{children}</a>;
}

export function NavLink({ to, end, children }: { to: string; end?: boolean; children?: React.ReactNode }) {
  const path = normalize(useRoutePath());
  const target = normalize(to);
  const active = target === '/' ? path === '/' : end ? path === target : path === target || path.startsWith(target + '/');
  return <a href={'#' + to} aria-current={active ? 'page' : undefined}>{children}</a>;
}

export function Route(_props: { path: string; element: React.ReactNode }) { return null; }

export function Routes({ children }: { children: React.ReactNode }) {
  const path = normalize(useRoutePath());
  const items = React.Children.toArray(children) as React.ReactElement<{ path?: string; element?: React.ReactNode }>[];
  for (const item of items) {
    const p = item.props.path;
    if (p && normalize(p) === path) return <>{item.props.element}</>;
  }
  return null;
}

export type LocalStateMeta = { ready: boolean; message?: string };

export function useLocalState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch { return initial; }
  });
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      try { window.localStorage.setItem(key, JSON.stringify(resolved)); }
      catch { setMessage('local storage is unavailable, this change is not saved'); }
      return resolved;
    });
  }, [key]);
  const meta = useMemo<LocalStateMeta>(() => ({ ready, message }), [ready, message]);
  return [value, set, meta] as const;
}

export function FileCard({ lang, dir, children }: { lang?: string; dir?: 'rtl' | 'ltr'; children: React.ReactNode }) {
  return (
    <div className="file-ground" lang={lang} dir={dir}>
      <div className="file-card">{children}</div>
    </div>
  );
}

export function Header({ title, fact, intro, nav }: { title: React.ReactNode; fact?: React.ReactNode; intro?: React.ReactNode; nav?: boolean }) {
  return (
    <header className="file-header">
      <div>
        <h1 className="file-title">{title}</h1>
        {fact ? <p className="file-fact">{fact}</p> : null}
      </div>
      {intro ? <p className="file-intro">{intro}</p> : null}
      {nav ? <SectionsNavHere /> : null}
    </header>
  );
}

export function Group({ label, heading, sub, nav, children }: { label?: React.ReactNode; heading?: React.ReactNode; sub?: React.ReactNode; nav?: boolean; children?: React.ReactNode }) {
  return (
    <section className="file-group">
      {label || heading ? (
        <div className="file-group-head">
          {label ? <p className="file-group-label">{label}</p> : null}
          {heading ? <h2 className="file-group-heading">{heading}</h2> : null}
          {sub ? <div className="file-group-sub">{sub}</div> : null}
        </div>
      ) : null}
      {nav ? <SectionsNavHere /> : null}
      {children}
    </section>
  );
}

export function Paragraph({ children }: { children?: React.ReactNode }) { return <p className="file-para">{children}</p>; }

export function Heading({ sub, children }: { sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="file-heading">
      <h3>{children}</h3>
      {sub ? <p className="file-caption">{sub}</p> : null}
    </div>
  );
}

export function KeySentence({ children }: { children?: React.ReactNode }) { return <p className="file-key">{children}</p>; }

export function Rows({ children }: { children?: React.ReactNode }) { return <div className="file-rows">{children}</div>; }

export function Row({ number, name, detail, value, children }: { number?: React.ReactNode; name: React.ReactNode; detail?: React.ReactNode; value?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="file-row">
      {number === undefined || number === null ? null : <span className="file-row-slot is-number">{number}</span>}
      <div className="file-row-body">
        <div className="file-row-main">
          <span className="file-strong">{name}</span>
          {detail ? <span className="file-row-detail">{detail}</span> : null}
        </div>
        {value === undefined || value === null ? null : <span className="file-row-value">{value}</span>}
        {children}
      </div>
    </div>
  );
}

export function Bullets({ items }: { items: React.ReactNode[] }) {
  return <ul className="file-bullets">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
}

export function NumberedList({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="file-steps">
      {items.map((item, i) => (
        <li key={i}>
          <span className="file-step-n">{i + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

export function Callout({ title, tone = 'note', children }: { title?: React.ReactNode; tone?: 'note' | 'warning' | 'danger'; children?: React.ReactNode }) {
  return (
    <div className="file-callout" data-tone={tone}>
      {title ? <p className="file-strong">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}

export function Facts({ items }: { items: { label: React.ReactNode; value: React.ReactNode }[] }) {
  return (
    <dl className="file-facts">
      {items.map((item, i) => (
        <div key={i}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type TableRow = { label: React.ReactNode; values: React.ReactNode[] };
export type TableOption = { number: React.ReactNode; name: React.ReactNode };

export function Table({ caption, options, rows }: { caption?: React.ReactNode; options: TableOption[]; rows: TableRow[] }) {
  return (
    <>
      <div className="file-table-scroll">
        <table className="file-table is-options" style={{ ['--file-table-columns' as string]: String(options.length) }}>
          <thead>
            <tr>
              <th className="file-table-corner" scope="col" />
              {options.map((o, i) => <th key={i} scope="col"><span>{o.name}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <th scope="row">{row.label}</th>
                {row.values.map((v, j) => <td key={j}><bdi>{v}</bdi></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {caption ? <p className="file-caption">{caption}</p> : null}
    </>
  );
}

export function Closing({ children }: { children?: React.ReactNode }) { return <p className="file-closing">{children}</p>; }

export function FileButton({ variant, onClick, children, ...rest }: { variant?: 'primary' | 'secondary' | 'ghost'; onClick?: () => void; children?: React.ReactNode; [key: string]: unknown }) {
  return (
    <button type="button" {...rest} className="file-button is-compact" data-variant={variant} onClick={onClick}>
      {children}
    </button>
  );
}

export function TextField({ label, value, onChange, hint }: { label: React.ReactNode; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="file-control">
      <span className="file-control-label">{label}</span>
      <input className="file-field" type="text" value={value} placeholder={hint} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function ChoiceRow({ label, value, onChange, options }: { label: React.ReactNode; value: string; onChange: (v: string) => void; options: { value: string; label: React.ReactNode }[] }) {
  return (
    <div className="file-control" role="group" aria-label={typeof label === 'string' ? label : undefined}>
      <span className="file-control-label">{label}</span>
      <div className="file-choice-row">
        {options.map((o) => (
          <button key={o.value} type="button" className="file-button is-compact" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
