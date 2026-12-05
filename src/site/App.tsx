import React from 'react';
import { Closing, FileCard, Header, NavLink, Route, Routes } from '../ui/instinct';
import { tools } from './data/tools';
import lockupRevUrl from './assets/eai-logo-lockup-reversed.svg';
import { catMeta } from './data/meta';
import { cos, guides } from './data/platform';
import { slugOf } from './lib/lookup';
import { Provider, useStore, useTx } from './state/store';
import { ExplorePage } from './pages/explore';
import { SurfacesPage } from './pages/surfaces';
import { ToolPage } from './pages/toolpage';
import { CompaniesPage, CompanyPage, TreePage } from './pages/companies';
import { ComparePage } from './pages/compare';
import { MyListPage } from './pages/mylist';
import { SettingsPage } from './pages/settings';
import { Home } from './pages/home';
import { CategoryPage, CustomCatPage } from './pages/category';
import { SearchPage } from './pages/search';
import { ModelsPage } from './pages/models';
import { GuidePage } from './pages/guide';
import { NewsPage } from './pages/news';
import { SourcesPage } from './pages/sources';
import { AboutPage } from './pages/about';
import { AccountPage, SignInPage, VerifyEmailWall } from '../pages/account';
import { AdminPage } from '../pages/admin';
import { useStore as useSession } from '../app/store';
import { PrefsProvider } from '../pages/personalize';
import { appConfig } from '../config/appConfig';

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

function Shell() {
  const store = useStore();
  const tx = useTx();
  const lang = store.prefs.lang || 'ar';
  const session = useSession();
  // One language for the whole app: the library preference drives the account layer too.
  React.useEffect(() => {
    if (!store.prefs.lang && session.lang) store.setPrefs({ ...store.prefs, lang: session.lang });
  }, []);
  React.useEffect(() => {
    if (store.prefs.lang && store.prefs.lang !== session.lang) session.setLang(store.prefs.lang);
  }, [store.prefs.lang]);
  const gated = appConfig.features.accounts && appConfig.features.requireLogin;
  const hero = (
    <div className="eai-hero">
      <img className="eai-lockup" src={lockupRevUrl} alt="EAI World" />
      <p className="eai-tag"><bdi dir="ltr">Every AI. One world.</bdi></p>
    </div>
  );
  if (gated && !session.authReady) {
    return <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>{hero}<p className="file-fact">{tx('بيحمّل…', 'Loading…')}</p></FileCard>;
  }
  // Signed in but the address is not confirmed yet: nothing else in the app renders until it is.
  // The rules refuse the same account's reads, so hiding the UI is not the only defence.
  if (gated && (!session.session || session.needsVerification)) {
    return (
      <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        {hero}
        <div className="gate" data-testid="login-gate">
          <p className="file-fact"><button className="lang" type="button" onClick={() => store.setPrefs({ ...store.prefs, lang: lang === 'ar' ? 'en' : 'ar' })}>{lang === 'ar' ? 'EN' : 'عربي'}</button></p>
          {session.session ? <VerifyEmailWall /> : <SignInPage />}
        </div>
      </FileCard>
    );
  }
  return (
    <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="eai-hero">
        <img className="eai-lockup" src={lockupRevUrl} alt="EAI World" />
        <p className="eai-tag"><bdi dir="ltr">Every AI. One world.</bdi></p>
      </div>
      <Header
        title="EAI World"
        fact={tx(`${tools.length} أداة في ${catMeta.length} قسم`, `${tools.length} tools in ${catMeta.length} categories`)}
        intro={tx('مكتبة مرتبة بالأقسام: كل أداة ولها وصف وسعر ودعم للعربي وميزة وعيب، وتحليل معمّق للأهم، وصفحة للموديلات وللجديد، ودليل للي تايه. أسماء الأدوات بالإنجليزي والشرح بالمصري.', 'A library organized by category: every tool with a description, price, Arabic support, a strength and a weakness, deep dives for the important ones, plus models and news pages and a guide for the lost. Tool names in English; explanations in Egyptian Arabic.')}
      />
      <div className="lib-shell">
      <nav className="file-nav" aria-label="صفحات الموسوعة">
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
      </nav>
      <main className="lib-main">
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
      </main>
      </div>
      <Closing>{tx('آخر تحديث 4 ديسمبر 2026. آخر فحص روابط 4 ديسمبر 2026: 717 سليم من 804 (81 محمي من البوتات، 6 غير واضح). اتأكد من الميتين: LegalOn اتحدث رابطه، وSkye شغال. راجع الموقع الرسمي قبل أي دفع، والأسعار الأمريكية مش بالضرورة هي أسعار مصر.', 'Last updated December 4, 2026. Last link check December 4, 2026: 717 OK out of 804 (81 bot-protected, 6 unclear). Both dead candidates resolved: LegalOn URL updated, Skye is live. Check the official site before paying; US prices are not necessarily Egypt prices.')}</Closing>
    </FileCard>
  );
}
