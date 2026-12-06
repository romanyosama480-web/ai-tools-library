import React, { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { appConfig } from '../config/appConfig';
import { LibraryPage, ToolPage } from '../pages/library';
import { AccountPage, SignInPage } from '../pages/account';
import { AdminPage } from '../pages/admin';
import { SettingsPage } from '../pages/settings';

function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function Shell() {
  const { t, lang, setLang, session, canEdit } = useStore();
  const hash = useHash();

  let page: React.ReactNode;
  const toolMatch = hash.match(/^#\/t\/(\d+)/);
  if (toolMatch) page = <ToolPage id={Number(toolMatch[1])} />;
  else if (hash.startsWith('#/signin')) page = <SignInPage />;
  else if (hash.startsWith('#/account')) page = <AccountPage />;
  else if (hash.startsWith('#/admin')) page = <AdminPage />;
  else if (hash.startsWith('#/settings')) page = <SettingsPage />;
  else page = <LibraryPage />;

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="brand-name">{appConfig.appName}</span>
          <span className="brand-tag">{appConfig.tagline}</span>
        </a>
        <nav className="nav">
          <a href="#/">{t('library')}</a>
          {appConfig.features.accounts && canEdit && <a href="#/admin">{t('admin')}</a>}
          <a href="#/settings">{t('settings')}</a>
          {appConfig.features.accounts &&
            (session ? <a href="#/account">{t('account')}</a> : <a href="#/signin">{t('signIn')}</a>)}
          <button className="lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
            {lang === 'ar' ? 'EN' : 'Arabic'}
          </button>
        </nav>
      </header>
      <main>{page}</main>
      <footer className="foot">
        <span>{appConfig.appName}</span> · <span>{appConfig.tagline}</span>
      </footer>
    </div>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
