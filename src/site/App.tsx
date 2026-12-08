import React from 'react';
import { pageOf, setPage } from '../theme/engine';
import { Closing, FileCard, Link, NavLink, Route, Routes } from '../ui/instinct';
import { LogoB } from './assets/LogoB';
import { catMeta } from './data/meta';
import { cos, guides } from './data/platform';
// Kept here rather than imported: the lookup module carries the whole catalog, and the entry
// bundle must not.
const slugOf = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
import { Provider, useStore, useTx } from './state/store';















import { AccountPage, SignInPage, VerifyEmailWall } from '../pages/account';
const ExplorePage = React.lazy(() => import('./pages/explore').then((m) => ({ default: m.ExplorePage })));
const SurfacesPage = React.lazy(() => import('./pages/surfaces').then((m) => ({ default: m.SurfacesPage })));
const ToolPage = React.lazy(() => import('./pages/toolpage').then((m) => ({ default: m.ToolPage })));
const CompaniesPage = React.lazy(() => import('./pages/companies').then((m) => ({ default: m.CompaniesPage })));
const CompanyPage = React.lazy(() => import('./pages/companies').then((m) => ({ default: m.CompanyPage })));
const TreePage = React.lazy(() => import('./pages/companies').then((m) => ({ default: m.TreePage })));
const ComparePage = React.lazy(() => import('./pages/compare').then((m) => ({ default: m.ComparePage })));
const MyListPage = React.lazy(() => import('./pages/mylist').then((m) => ({ default: m.MyListPage })));
const SettingsPage = React.lazy(() => import('./pages/settings').then((m) => ({ default: m.SettingsPage })));
const Home = React.lazy(() => import('./pages/home').then((m) => ({ default: m.Home })));
const CategoryPage = React.lazy(() => import('./pages/category').then((m) => ({ default: m.CategoryPage })));
const CustomCatPage = React.lazy(() => import('./pages/category').then((m) => ({ default: m.CustomCatPage })));
const SearchPage = React.lazy(() => import('./pages/search').then((m) => ({ default: m.SearchPage })));
const ModelsPage = React.lazy(() => import('./pages/models').then((m) => ({ default: m.ModelsPage })));
const GuidePage = React.lazy(() => import('./pages/guide').then((m) => ({ default: m.GuidePage })));
const NewsPage = React.lazy(() => import('./pages/news').then((m) => ({ default: m.NewsPage })));
const SourcesPage = React.lazy(() => import('./pages/sources').then((m) => ({ default: m.SourcesPage })));
const AboutPage = React.lazy(() => import('./pages/about').then((m) => ({ default: m.AboutPage })));
// Owner-only page, behind its own route: lazy so the admin desk, the settings pieces it borrows and the
// whole catalog they import stay out of the entry the gate downloads.
const AdminPage = React.lazy(() => import('../pages/admin').then((m) => ({ default: m.AdminPage })));
import { useStore as useSession } from '../app/store';
import { PrefsProvider } from '../pages/personalize';
import { appConfig } from '../config/appConfig';
import { NetBanner, netFetch, useNet } from '../app/net';
import { GlobalErrorToast } from '../app/errors';
import { BootScreen } from '../app/boot';
import { readSession } from '../auth/cache';
import { auth } from '../auth';
import { takeHandoffToken } from '../pages/tgHandoff';
import { setAppLang } from './state/lang';
import { setGateUp } from './state/gate';
import { NavSlotCtx, SectionsNavFallback } from '../ui/navSlot';

// App shell + routes only. Pages/components/state live in their own modules.
export function App() {
  return (
    <Provider>
    <PrefsProvider>
    <Shell />
    </PrefsProvider>
    </Provider>
  );
}

// Sticky top bar: the lockup, a real search field, the language switch.
function TopBar({ lang, onLang, query, setQuery, onSearch, minimal }: {
  lang: 'ar' | 'en';
  onLang: () => void;
  query: string;
  setQuery: (v: string) => void;
  onSearch: (v: string) => void;
  // Sign-in and create-account carry no search: the header is the logo and the language
  // toggle, centred.
  minimal?: boolean;
}) {
  const tx = useTx();
  return (
    <header className={minimal ? 'appbar is-auth' : 'appbar'} data-testid="appbar">
      <div className="appbar-inner">
        <Link className="appbar-brand" to="/" aria-label="EAI World"><LogoB /></Link>
        {minimal ? null : (
        <form className="appbar-search" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(query); }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('دوّر على أداة بالاسم أو الاستخدام…', 'Search tools by name or use…')}
            aria-label={tx('بحث في الأدوات', 'Search tools')}
            data-testid="top-search"
          />
          <button type="submit">{tx('بحث', 'Search')}</button>
        </form>
        )}
        <div className="appbar-actions">
          {/* The switch names the language it takes you to, written in that language: an English
              page offers "عربي", an Arabic page offers "English". The visible text is the
              accessible name, and the lang attribute tells a screen reader how to say it. */}
          <button
            type="button"
            className="lang"
            onClick={onLang}
            lang={lang === 'ar' ? 'en' : 'ar'}
            data-lang-switch={lang === 'ar' ? 'en' : 'ar'}
            data-testid="lang-switch"
          >
            {lang === 'ar' ? 'English' : 'عربي'}
          </button>
        </div>
      </div>
    </header>
  );
}

function Shell() {
  const store = useStore();
  const tx = useTx();
  const session = useSession();
  const lang = (store.prefs.lang || session.lang || 'ar') as 'ar' | 'en';
  // Publish the settled language to the library layer (nav, chrome, every tx() string).
  React.useEffect(() => {
    setAppLang(lang);
  }, [lang]);
  // The bot's button can land on a visitor who is already signed in: that finishes an attach, not
  // a sign-in, so it happens here rather than on the gate. The token leaves the address either way.
  React.useEffect(() => {
    if (!session.ready || !session.session) return;
    const token = takeHandoffToken();
    if (!token) return;
    void (async () => {
      try {
        const idToken = await auth.idToken();
        await netFetch('/api/tg/link', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ token }),
        });
      } catch {
        /* the account card reads the attach state from the server when it opens */
      }
      window.location.hash = '#/account';
    })();
  }, [session.ready, session.session]);
  // The rail scrolls on short screens, and the page you are on can sit below its fold.
  // Bring it into view inside the rail itself, never by moving the page.
  const railRef = React.useRef<HTMLElement | null>(null);
  const [route, setRoute] = React.useState(typeof window !== 'undefined' ? window.location.hash : '');
  React.useEffect(() => {
    const on = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // A page may carry its own shape; the theme repaints the moment the route changes.
  React.useEffect(() => {
    setPage(pageOf(route));
  }, [route]);
  React.useEffect(() => {
    if (!route) return;
    const rail = railRef.current;
    const active = rail?.querySelector('a[aria-current="page"]') as HTMLElement | null;
    if (!rail || !active) return;
    const r = rail.getBoundingClientRect();
    const b = active.getBoundingClientRect();
    if (b.bottom > r.bottom || b.top < r.top) active.scrollIntoView({ block: 'nearest' });
  }, [route]);

  const { online } = useNet();
  const [query, setQuery] = React.useState('');
  const toggleLang = () => store.setPrefs({ ...store.prefs, lang: lang === 'ar' ? 'en' : 'ar' });
  const search = (v: string) => {
    try { sessionStorage.setItem('eai.q', v); } catch { /* ignore */ }
    window.location.hash = '#/search';
  };
  // One language for the whole app: a choice made here is written to the device and the account.
  // Nothing is written until the visitor actually chooses, so the owner's default can still apply.
  React.useEffect(() => {
    if (store.prefs.lang && store.prefs.lang !== session.lang) session.setLang(store.prefs.lang);
  }, [store.prefs.lang]);
  const gated = appConfig.features.accounts && appConfig.features.requireLogin;
  // Nothing on the sign-in gate is the visitor's own edit, so the undo toast stays away there:
  // a language switch on the gate is not a change, and there is nothing to undo before signing in.
  const atSignIn = !session.session && (route === '#/signin' || route === '#/signin/');
  const gateUp = Boolean((gated && (!session.session || session.needsVerification)) || atSignIn);
  React.useEffect(() => {
    setGateUp(gateUp);
  }, [gateUp]);
  const bar = <TopBar lang={lang} onLang={toggleLang} query={query} setQuery={setQuery} onSearch={search} />;
  // The same bar without the search, for the sign-in and create-account screens.
  const authBar = <TopBar lang={lang} onLang={toggleLang} query={query} setQuery={setQuery} onSearch={search} minimal />;
  // The visitor's first language comes from the owner's setting on the server. Waiting for that
  // one bounded read avoids painting Arabic and then switching under an English visitor.
  if (!session.ready) {
    return (
      <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        {authBar}
        <BootScreen lang={lang} offline={!online} hasCached={false} onRetry={() => undefined} onUseCache={() => undefined} />
      </FileCard>
    );
  }
  if (gated && !session.authReady) {
    // Never an endless spinner: the boot screen explains a slow or missing connection at six
    // seconds and offers the saved copy, then a way out at sixteen.
    return (
      <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        {authBar}
        <NetBanner lang={lang} />
        <BootScreen
          lang={lang}
          offline={!online}
          hasCached={Boolean(readSession())}
          onRetry={session.retryAuth}
          onUseCache={session.useSavedCopy}
        />
      </FileCard>
    );
  }
  // Signed in but the address is not confirmed yet: nothing else in the app renders until it is.
  // The rules refuse the same account's reads, so hiding the UI is not the only defence.
  if (gated && (!session.session || session.needsVerification)) {
    return (
      <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        {authBar}
        <NetBanner lang={lang} />
        <GlobalErrorToast lang={lang} />
        <div className="gate" data-testid="login-gate">
          {session.authPhase === 'degraded' ? (
            <p className="gate-offline" data-testid="gate-offline">
              {tx(
                'مش قادرين نتأكد من حسابك دلوقتي: خدمة الحساب ماردّتش. جرّب تاني بعد شوية، أو افتح النسخة المحفوظة من الزرار اللي فوق.',
                'We cannot confirm your account right now: the account service did not answer. Try again shortly, or open the saved copy from the button above.',
              )}
            </p>
          ) : null}
          {session.session ? <VerifyEmailWall /> : <SignInPage />}
        </div>
      </FileCard>
    );
  }
  const links = (
    <>
      <NavLink to="/" end>{tx('الرئيسية', 'Home')}</NavLink>
      <NavLink to="/explore">{tx('استكشاف', 'Explore')}</NavLink>
      <NavLink to="/surfaces">{tx('بيشتغل فين', 'Platforms')}</NavLink>
      <NavLink to="/companies">{tx('الشركات', 'Companies')}</NavLink>
      <NavLink to="/tree">{tx('الهيكل', 'Tree')}</NavLink>
      <NavLink to="/compare">{tx('مقارنة', 'Compare')}</NavLink>
      <NavLink to="/mine">{tx('قائمتي', 'My list')}</NavLink>
      <NavLink to="/search">{tx('بحث', 'Search')}</NavLink>
      <NavLink to="/models">{tx('الموديلات', 'Models')}</NavLink>
      <NavLink to="/guide">{tx('الدليل', 'Guide')}</NavLink>
      <NavLink to="/news">{tx('جديد', 'News')}</NavLink>
      <NavLink to="/sources">{tx('المصادر', 'Sources')}</NavLink>
      <NavLink to="/about">{tx('عن EAI World', 'About')}</NavLink>
      <NavLink to="/settings">{tx('الإعدادات', 'Settings')}</NavLink>
      {appConfig.features.accounts ? <NavLink to="/account">{tx('حسابي', 'Account')}</NavLink> : null}
      {session.role === 'full_owner' || session.role === 'partial_owner' ? <NavLink to="/admin">{tx('الإدارة', 'Admin')}</NavLink> : null}
    </>
  );
  const sectionsNav = (
    <details className="rail-sheet">
      <summary>{tx('الأقسام', 'Sections')}</summary>
      <nav className="rail-sheet-nav" aria-label={tx('صفحات الموسوعة', 'Library pages')}>{links}</nav>
    </details>
  );
  return (
    <NavSlotCtx.Provider value={sectionsNav}>
    <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {bar}
      <NetBanner lang={lang} />
      <GlobalErrorToast lang={lang} />
      <SectionsNavFallback />
      <div className="app-shell">
        <nav className="app-rail" ref={railRef} aria-label={tx('صفحات الموسوعة', 'Library pages')}>{links}</nav>
        <main className="app-main">
          <React.Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/surfaces" element={<SurfacesPage />} />
            <Route path="/companies" element={<CompaniesPage />} />
            <Route path="/tree" element={<TreePage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/mine" element={<MyListPage />} />
            {guides.map((g) => <Route key={g.id} path={`/t/${g.id}`} element={<ToolPage id={g.id} />} />)}
            {cos.map((c) => <Route key={c.id} path={`/co/${c.id}`} element={<CompanyPage co={c} />} />)}
            <Route path="/models" element={<ModelsPage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/sources" element={<SourcesPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/admin" element={<AdminPage />} />
            {catMeta.map((c, i) => <Route key={c.key} path={`/c/${slugOf(c.key)}`} element={<CategoryPage c={c} i={i} />} />)}
            {store.ccats.map((c) => <Route key={c.key} path={`/c/${slugOf(c.key)}`} element={<CustomCatPage c={c} />} />)}
          </Routes>
          </React.Suspense>
        </main>
      </div>
      {/* The public footer belongs to the library, not to the admin desk. */}
      {!route.startsWith('#/admin') && <Closing>{tx('آخر تحديث 4 ديسمبر 2026. آخر فحص للروابط 4 ديسمبر 2026: 717 سليم من 804 (81 محمي من البوتات، 6 غير واضح). الرابطان اللي كانوا واقفين اتظبطوا: رابط LegalOn اتحدّث، وSkye شغال. راجع الموقع الرسمي قبل أي دفع، والأسعار الأمريكية مش بالضرورة هي أسعار مصر.', 'Last updated December 4, 2026. Last link check December 4, 2026: 717 OK out of 804 (81 bot-protected, 6 unclear). Both dead candidates resolved: LegalOn URL updated, Skye is live. Check the official site before paying; US prices are not necessarily Egypt prices.')}</Closing>}
    </FileCard>
    </NavSlotCtx.Provider>
  );
}
