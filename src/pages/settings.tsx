import React, { useState } from 'react';
import { useStore } from '../app/store';
import { appConfig, type Lang } from '../config/appConfig';
import { Btn, Notice, Select } from '../ui/kit';

export function SettingsPage() {
  const { t, lang, setLang, defaultLang, setDefaultLang, isFullOwner } = useStore();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const langOptions = [
    { value: 'ar', label: lang === 'ar' ? 'العربية (مصري)' : 'Arabic (Egyptian)' },
    { value: 'en', label: 'English' },
  ];

  return (
    <section>
      <h1>{t('settings')}</h1>

      <h2>{t('language')}</h2>
      <div className="row">
        <Select label={t('language')} value={lang} onChange={(v) => setLang(v as Lang)} options={langOptions} />
      </div>

      {appConfig.ownerCanChangeDefaultLang && (
        <div className="row">
          <Select
            label={t('defaultLanguage')}
            value={defaultLang}
            onChange={async (v) => {
              setErr('');
              setMsg('');
              try {
                await setDefaultLang(v as Lang);
                setMsg(t('savedOnDevice'));
              } catch (e: any) {
                setErr(String(e?.message || e));
              }
            }}
            options={langOptions}
          />
          {!isFullOwner && <span className="hint">{t('providerNote')}</span>}
        </div>
      )}
      {msg && <Notice tone="plain">{msg}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}

      <h2>{t('providers')}</h2>
      <ul className="list">
        <li>
          Auth: <strong>{appConfig.providers.auth}</strong> (alternative: {appConfig.providers.authAlternatives.join(', ') || '—'})
        </li>
        <li>
          Data: <strong>{appConfig.providers.data}</strong>
        </li>
        <li>
          Hosting: <strong>{appConfig.hosting.primary}</strong> (mirror: {appConfig.hosting.mirror})
        </li>
      </ul>
      <p className="hint">{t('providerNote')}</p>
      <p className="hint">
        {t('ownerBootstrap')} <bdi>{appConfig.ownerEmail}</bdi>
      </p>
    </section>
  );
}
