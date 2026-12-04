import React, { useEffect, useMemo, useState } from 'react';
import { filterTools, loadLibrary, type Library, type Tool } from '../data/library';
import { useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { Badge, Btn, Field, Spinner } from '../ui/kit';

function useLibrary() {
  const [lib, setLib] = useState<Library | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    loadLibrary()
      .then(setLib)
      .catch((e) => setErr(String(e.message || e)));
  }, []);
  return { lib, err };
}

export function LibraryPage() {
  const { t, lang } = useStore();
  const { lib, err } = useLibrary();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('');
  const [limit, setLimit] = useState(appConfig.pageSize);

  const list = useMemo(() => (lib ? filterTools(lib.tools, q, cat || null) : []), [lib, q, cat]);
  const shown = list.slice(0, limit);

  if (err) return <p className="notice notice-error">{err}</p>;
  if (!lib) return <Spinner label={t('loading')} />;

  return (
    <section>
      <div className="toolbar">
        <Field label={t('search')} value={q} onChange={setQ} placeholder={t('searchPlaceholder')} />
        <label className="field">
          <span>{t('category')}</span>
          <select value={cat} onChange={(e) => { setCat(e.target.value); setLimit(appConfig.pageSize); }}>
            <option value="">{t('all')}</option>
            {lib.cats.map((c) => (
              <option key={c.key} value={c.key}>
                {lang === 'en' ? c.en || c.ar : c.ar}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="count">
        {list.length} {t('tools')} · {lib.cats.length} {t('catUnit')}
      </p>

      <div className="grid">
        {shown.map((tool) => (
          <a className="card" key={tool.id} href={`#/t/${tool.id}`}>
            <div className="card-head">
              <bdi className="card-name">{tool.n}</bdi>
              <Badge>{tool.p}</Badge>
            </div>
            <p className="card-desc">{tool.d}</p>
            <span className="card-cat">{lang === 'en' ? lib.cats.find((c) => c.key === tool.c)?.en || tool.c : lib.cats.find((c) => c.key === tool.c)?.ar || tool.c}</span>
          </a>
        ))}
      </div>

      {shown.length === 0 && <p className="notice">{t('noResults')}</p>}
      {list.length > shown.length && (
        <div className="more">
          <Btn kind="ghost" onClick={() => setLimit(limit + appConfig.pageSize)}>
            +{Math.min(appConfig.pageSize, list.length - shown.length)}
          </Btn>
        </div>
      )}
    </section>
  );
}

export function ToolPage({ id }: { id: number }) {
  const { t, lang } = useStore();
  const { lib, err } = useLibrary();
  if (err) return <p className="notice notice-error">{err}</p>;
  if (!lib) return <Spinner label={t('loading')} />;
  const tool: Tool | undefined = lib.tools.find((x) => x.id === id);
  if (!tool) return <p className="notice">{t('noResults')}</p>;
  const cat = lib.cats.find((c) => c.key === tool.c);
  return (
    <article className="detail">
      <a className="back" href="#/">
        ← {t('back')}
      </a>
      <h1>
        <bdi>{tool.n}</bdi>
      </h1>
      <div className="pills">
        <Badge>{tool.p}</Badge>
        <Badge>{`${t('arabicSupport')}: ${tool.a}`}</Badge>
        <Badge>{lang === 'en' ? cat?.en || tool.c : cat?.ar || tool.c}</Badge>
      </div>
      <p className="detail-desc">{tool.d}</p>
      {tool.u && (
        <p>
          <a className="official" href={tool.u} target="_blank" rel="noopener noreferrer">
            {t('officialLink')} ↗
          </a>
        </p>
      )}
    </article>
  );
}
