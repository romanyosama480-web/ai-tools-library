import React, { useCallback, useEffect, useState } from 'react';
import { roles, rosterCounts, type Counts, type Invite, type InviteRole, type Member } from '../data/roles';
import { useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { grantableRoles, roleLabels, type Role } from '../roles';
import { Badge, Btn, ChoiceField, Notice, Pick, Spinner } from '../ui/kit';
import { RequestsPanel, SchemaBuilder } from './personalize';
import { ThemeEditor } from './theme-editor';
import { CustomCats, CustomTools, HiddenTools } from '../site/pages/settings';

type AdminTab = 'overview' | 'look' | 'content' | 'team';

const TABS: { id: AdminTab; ar: string; en: string }[] = [
  { id: 'overview', ar: 'نظرة عامة', en: 'Overview' },
  { id: 'look', ar: 'الشكل والألوان', en: 'Look and colours' },
  { id: 'content', ar: 'المحتوى', en: 'Content' },
  { id: 'team', ar: 'الفريق', en: 'Team' },
];

// The order the owner sees first. He can move any tab with the two arrows in the tab-order
// strip; the order he picks is saved on his own user document, so it is the same on every
// device and survives a reload. A tab that is missing from the saved order is appended, and
// an unknown id in it is dropped, so a future tab can never disappear for him.
const DEFAULT_TAB_ORDER: AdminTab[] = TABS.map((x) => x.id);

export function AdminPage() {
  const { t, lang, isFullOwner, session, role, defaultLang, setDefaultLang } = useStore();
  const [owners, setOwners] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState<InviteRole>('full_owner');
  const [busy, setBusy] = useState(true);
  const [tabOrder, setTabOrder] = useState<AdminTab[]>(DEFAULT_TAB_ORDER);
  const [orderOpen, setOrderOpen] = useState(false);
  const [err, setErr] = useState('');
  const [errDetail, setErrDetail] = useState('');
  // What the owner reads is a sentence he can act on; the server's own wording is kept
  // behind a disclosure so it can be copied for a report without being the message.
  const humanError = (e: any) => {
    setErrDetail((String(e?.code || '') + ' ' + String(e?.message || e)).trim());
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline) {
      return lang === 'ar'
        ? 'مفيش اتصال بالإنترنت، فبيانات الإدارة مش محمّلة. أول ما الشبكة ترجع اضغط تحديث.'
        : 'There is no connection, so the admin data is not loaded. Refresh once the network is back.';
    }
    return lang === 'ar'
      ? 'حصلت مشكلة وإحنا بنجيب بيانات الإدارة. جرّب تحدّث الصفحة، ولو فضلت ابعت التفاصيل.'
      : 'Something went wrong while loading the admin data. Try refreshing, and if it keeps failing send the details.';
  };
  const [ok, setOk] = useState('');
  const [counts, setCounts] = useState<Counts | null>(null);

  // Admin is four jobs, not one long scroll. The tab bar is the page's spine: overview for
  // the state of the site, look for everything visual, content for what is in the library,
  // team for who gets in. The last tab is remembered so returning here lands where you left.
  const [tab, setTab] = useState<AdminTab>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('eai.admin.tab') : null;
    return saved === 'look' || saved === 'content' || saved === 'team' ? saved : 'overview';
  });
  useEffect(() => { try { localStorage.setItem('eai.admin.tab', tab); } catch { /* private mode */ } }, [tab]);

  // Live totals: recomputed whenever the members or owners records change.
  useEffect(() => {
    if (!session || (!isFullOwner && role !== 'partial_owner')) return;
    return roles.watchRoster((r) => setCounts(rosterCounts(r.owners, r.members)), () => undefined);
  }, [session, isFullOwner, role]);

  const reload = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const [o, m, inv] = await Promise.all([roles.getOwners(), roles.listMembers(), roles.listInvites().catch(() => [])]);
      setOwners(o);
      setMembers(m);
      setInvites(inv);
    } catch (e: any) {
      setErr(humanError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const uid = session?.uid || '';
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    roles
      .getPrefs(uid)
      .then((prefs) => {
        if (!alive) return;
        const raw = prefs && prefs.adminTabs;
        if (typeof raw !== 'string' || !raw) return;
        const saved = raw.split(',').filter((id) => (DEFAULT_TAB_ORDER as string[]).includes(id)) as AdminTab[];
        const full = [...saved, ...DEFAULT_TAB_ORDER.filter((id) => !saved.includes(id))];
        if (full.length === DEFAULT_TAB_ORDER.length) setTabOrder(full);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [uid]);

  const moveTab = (id: AdminTab, dir: -1 | 1) => {
    const i = tabOrder.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= tabOrder.length) return;
    const next = [...tabOrder];
    next.splice(j, 0, next.splice(i, 1)[0]);
    setTabOrder(next);
    if (uid) roles.setPref(uid, 'adminTabs', next.join(',')).catch(() => undefined);
  };
  const orderedTabs = tabOrder.map((id) => TABS.find((x) => x.id === id)!).filter(Boolean);

  // A copy built without accounts (the public mirror) has no management at all. Say that
  // plainly instead of showing a sign-in gate, which would read as a login problem.
  if (!appConfig.features.accounts) {
    return (
      <Notice tone="plain">
        {lang === 'ar'
          ? 'الإدارة مش مفعّلة على النسخة دي من الموقع. النسخة العامة بتفتح المكتبة والأدلة بس، ومفيها حسابات ولا إدارة ولا تعديل. لو عايز تغيّر الشكل أو المحتوى، افتح نسخة الموقع الأساسية.'
          : 'Management is not enabled on this copy of the site. The public copy opens the library and the guides only: no accounts, no admin, no editing. To change the look or the content, open the main site.'}
      </Notice>
    );
  }
  if (!session) return <Notice tone="warn">{t('needAccount')}</Notice>;
  if (!isFullOwner && role !== 'partial_owner') return <Notice tone="warn">{t('needAccount')}</Notice>;
  if (busy) return <Spinner label={t('loading')} />;

  const emailOf = (uid: string) => members.find((m) => m.uid === uid)?.email || uid.slice(0, 8) + '…';

  const act = async (fn: () => Promise<void>, okMsg: string) => {
    setErr('');
    setOk('');
    try {
      await fn();
      setOk(okMsg);
      await reload();
    } catch (e: any) {
      // Rules refusals land here; the last-full-owner case is the important one.
      setErr(humanError(e));
    }
  };

  return (
    <section className="admin-page">
      <div className="admin-head">
        <h1>{t('admin')}</h1>
        <div className="admin-tabs" role="tablist" data-testid="admin-tabs">
          {orderedTabs.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={tab === x.id}
              className={tab === x.id ? 'is-on' : ''}
              onClick={() => setTab(x.id)}
              data-testid={`admin-tab-${x.id}`}
            >
              {lang === 'ar' ? x.ar : x.en}
            </button>
          ))}
        </div>
        {isFullOwner && (
          <div className="admin-taborder" data-testid="admin-taborder">
            <button
              type="button"
              className="admin-taborder-toggle"
              aria-expanded={orderOpen}
              aria-controls="admin-taborder-list"
              onClick={() => setOrderOpen((v) => !v)}
              data-testid="admin-taborder-toggle"
            >
              {lang === 'ar' ? 'ترتيب التبويبات' : 'Tab order'}
            </button>
            {orderOpen && (
              <ul id="admin-taborder-list" className="admin-taborder-list" data-testid="admin-taborder-list">
                {orderedTabs.map((x, i) => (
                  <li key={x.id}>
                    <bdi>{lang === 'ar' ? x.ar : x.en}</bdi>
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={lang === 'ar' ? `حرّك ${x.ar} لقدام` : `Move ${x.en} earlier`}
                      onClick={() => moveTab(x.id, -1)}
                      data-testid={`admin-tab-up-${x.id}`}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      disabled={i === orderedTabs.length - 1}
                      aria-label={lang === 'ar' ? `حرّك ${x.ar} لورا` : `Move ${x.en} later`}
                      onClick={() => moveTab(x.id, 1)}
                      data-testid={`admin-tab-down-${x.id}`}
                    >
                      ›
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {ok && <Notice tone="plain">{ok}</Notice>}
      {err && <span data-testid="admin-error"><Notice tone="error">{err}</Notice></span>}
      {err && errDetail ? (
        <details className="theme-err-detail" data-testid="admin-error-detail">
          <summary>{lang === 'ar' ? 'تفاصيل تقنية' : 'Technical details'}</summary>
          <p dir="ltr">{errDetail}</p>
        </details>
      ) : null}

      {tab === 'overview' && (
        <div className="admin-blocks" data-testid="admin-blocks">
      {tab === 'overview' && counts && (
        <div className="panel counts" data-testid="user-counts" data-block="counts">
          <h2>{lang === 'ar' ? 'ملخص الحسابات' : 'Accounts summary'}</h2>
          <div className="count-grid">
            <div><strong data-testid="count-total">{counts.total}</strong><span>{lang === 'ar' ? 'إجمالي المسجلين' : 'Total registered'}</span></div>
            <div><strong data-testid="count-users">{counts.users}</strong><span>{lang === 'ar' ? 'المستخدمين' : 'Users'}</span></div>
            <div><strong data-testid="count-owners">{counts.owners}</strong><span>{lang === 'ar' ? 'الملاك (كاملين وجزئيين)' : 'Owners (full and partial)'}</span></div>
            <div><strong data-testid="count-full">{counts.fullOwners}</strong><span>{lang === 'ar' ? 'الملاك الكاملين' : 'Full owners'}</span></div>
            <div><strong data-testid="count-partial">{counts.partialOwners}</strong><span>{lang === 'ar' ? 'الملاك الجزئيين' : 'Partial owners'}</span></div>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="admin-quick" data-testid="admin-quick" data-block="doors">
          {([
            { id: 'look' as AdminTab, ar: 'الشكل والألوان', en: 'Look and colours',
              arNote: 'ألوان الموقع والشعار والخطوط والمقاسات، وكل حاجة الزوار بيشوفوها.',
              enNote: 'The site palette, the mark, the type and the spacing, everything visitors see.' },
            { id: 'content' as AdminTab, ar: 'المحتوى', en: 'Content',
              arNote: 'ضيف أدوات جديدة، وحدد اللي يظهر واللي يتخبى، وشوف اقتراحات الزوار.',
              enNote: 'Add tools, choose what shows and what stays hidden, and read what visitors suggested.' },
            { id: 'team' as AdminTab, ar: 'الفريق', en: 'Team',
              arNote: 'مين مالك، مين عضو، والدعوات اللي لسه مفتوحة.',
              enNote: 'Who is an owner, who is a member, and which invitations are still open.' },
          ]).map((c) => (
            <button key={c.id} type="button" className="admin-quick-card" onClick={() => setTab(c.id)} data-testid={`admin-quick-${c.id}`}>
              <b>{lang === 'ar' ? c.ar : c.en}</b>
              <span>{lang === 'ar' ? c.arNote : c.enNote}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'overview' && isFullOwner && (
        <div className="panel" data-testid="site-defaults" data-block="defaults">
          <h2>{lang === 'ar' ? 'إعدادات الموقع (بتأثر على كل الزوار)' : 'Site settings (affect every visitor)'}</h2>
          <ChoiceField
            label={t('defaultLanguage')}
            value={defaultLang}
            onChange={(v) => act(() => setDefaultLang(v as 'ar' | 'en'), '')}
            options={[{ value: 'ar', label: lang === 'ar' ? 'العربية (مصري)' : 'Arabic (Egyptian)' }, { value: 'en', label: 'English' }]}
          />
        </div>
      )}

        </div>
      )}

      {/* Mounted once and kept alive: switching tabs used to throw away unsaved theme edits. */}
      {isFullOwner && (
        <div className="look-pane" data-active={tab === 'look' ? 'yes' : 'no'} data-testid="look-pane">
          <ThemeEditor />
        </div>
      )}

      {tab === 'content' && (
        <>
          <RequestsPanel onChanged={reload} />
          <SchemaBuilder />
        </>
      )}

      {tab === 'team' && isFullOwner && (
        <div className="panel invite-box">
          <h2>{t('inviteTitle')}</h2>
          <p className="hint">{t('inviteHelp')}</p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const mail = invEmail.trim().toLowerCase();
              if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
                setErr(t('inviteBadEmail'));
                return;
              }
              act(async () => {
                await roles.createInvite(mail, invRole, session.uid);
                setInvEmail('');
              }, t('inviteSaved'));
            }}
          >
            <label className="field">
              <span>{t('inviteEmail')}</span>
              <input type="email" dir="ltr" required value={invEmail} onChange={(e) => setInvEmail(e.target.value)} />
            </label>
            <Pick
              label={t('inviteRole')}
              value={invRole}
              onChange={(v) => setInvRole(v as InviteRole)}
              options={(['full_owner', 'partial_owner', 'user'] as InviteRole[]).map((r) => ({
                value: r,
                label: roleLabels[r][lang],
              }))}
            />
            <Btn type="submit">{t('inviteSend')}</Btn>
          </form>
          <h3>{t('invitePending')}</h3>
          {invites.length === 0 ? (
            <p className="hint">{t('inviteNone')}</p>
          ) : (
            <ul className="list">
              {invites.map((i) => (
                <li key={i.email}>
                  <bdi>{i.email}</bdi> <Badge>{roleLabels[i.role][lang]}</Badge>
                  <Btn kind="danger" onClick={() => act(() => roles.revokeInvite(i.email), '')}>{t('inviteRevoke')}</Btn>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'team' && (<> <h2>{t('fullOwners')}</h2>
      <p className="hint">{t('lastOwnerWarning')}</p>
      <ul className="list">
        {owners.map((uid) => (
          <li key={uid}>
            <bdi>{emailOf(uid)}</bdi> <Badge tone="accent">{roleLabels.full_owner[lang]}</Badge>
            {isFullOwner && (
              <Btn
                kind="danger"
                disabled={owners.length <= 1}
                onClick={() => act(() => roles.removeFullOwner(uid), '')}
              >
                {t('remove')}
              </Btn>
            )}
          </li>
        ))}
      </ul>

      </>)}

      {tab === 'content' && (
        <>
          <h2>{lang === 'ar' ? 'إضافة أداة للمكتبة' : 'Add a tool to the library'}</h2>
          <CustomTools />
          {/* These two used to sit in Settings. The owner asked for them in Admin, once, not twice. */}
          <HiddenTools />
          <CustomCats />
        </>
      )}

      {tab === 'team' && (<> <h2>{t('members')}</h2>
      <ul className="list">
        {members.map((m) => {
          // A full owner is shown by that role, not by their member row (which stays 'user').
          const isOwner = owners.includes(m.uid);
          // A member without an address is shown by what the server confirmed instead of a raw uid.
          const who = m.email || m.phone || (m.telegramId ? `Telegram ${m.telegramId}` : m.uid);
          return (
            <li key={m.uid}>
              <bdi>{who}</bdi>
              <Badge tone={isOwner ? 'accent' : 'plain'}>{roleLabels[isOwner ? 'full_owner' : m.role][lang]}</Badge>
              {isFullOwner && !isOwner && (
                <Pick
                  compact
                  ariaLabel={m.email || m.phone || m.uid}
                  value={m.role}
                  onChange={(v) => {
                    act(() => (v === 'full_owner' ? roles.addFullOwner(m.uid) : roles.setRole(m.uid, v as Role)), '');
                  }}
                  options={(['full_owner', 'partial_owner', 'user'] as Role[]).map((r) => ({
                    value: r,
                    label: roleLabels[r][lang],
                  }))}
                />
              )}
              {isFullOwner && !isOwner && (
                <Btn kind="ghost" onClick={() => act(() => roles.removeMember(m.uid), '')}>
                  {t('remove')}
                </Btn>
              )}
            </li>
          );
        })}
      </ul> </>)}
    </section>
  );
}
