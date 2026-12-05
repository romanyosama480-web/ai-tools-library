import React, { useCallback, useEffect, useState } from 'react';
import { roles, rosterCounts, type Counts, type Invite, type InviteRole, type Member } from '../data/roles';
import { useStore } from '../app/store';
import { grantableRoles, roleLabels, type Role } from '../roles';
import { Badge, Btn, Notice, Pick, Select, Spinner } from '../ui/kit';
import { RequestsPanel, SchemaBuilder } from './personalize';
import { ThemeEditor } from './theme-editor';
import { CustomCats, CustomTools, HiddenTools } from '../site/pages/settings';

export function AdminPage() {
  const { t, lang, isFullOwner, session, role, defaultLang, setDefaultLang } = useStore();
  const [owners, setOwners] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState<InviteRole>('full_owner');
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [counts, setCounts] = useState<Counts | null>(null);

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
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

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
      setErr(String(e?.message || e));
    }
  };

  return (
    <section>
      <h1>{t('admin')}</h1>
      {ok && <Notice tone="plain">{ok}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}

      {counts && (
        <div className="panel counts" data-testid="user-counts">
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

      {isFullOwner && (
        <div className="panel" data-testid="site-defaults">
          <h2>{lang === 'ar' ? 'إعدادات الموقع (بتأثر على كل الزوار)' : 'Site settings (affect every visitor)'}</h2>
          <Select
            label={t('defaultLanguage')}
            value={defaultLang}
            onChange={(v) => act(() => setDefaultLang(v as 'ar' | 'en'), '')}
            options={[{ value: 'ar', label: 'العربية (مصري)' }, { value: 'en', label: 'English' }]}
          />
        </div>
      )}

      {isFullOwner && <ThemeEditor />}

      <RequestsPanel onChanged={reload} />
      <SchemaBuilder />

      {isFullOwner && (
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

      <h2>{t('fullOwners')}</h2>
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
      {isFullOwner && (
        <div className="row">
          <Select
            label={t('addFullOwner')}
            value=""
            onChange={(uid) => uid && act(() => roles.addFullOwner(uid), '')}
            options={[
              { value: '', label: '—' },
              ...members.filter((m) => !owners.includes(m.uid)).map((m) => ({ value: m.uid, label: m.email || m.uid })),
            ]}
          />
        </div>
      )}

      <h2>{lang === 'ar' ? 'إضافة أداة للمكتبة' : 'Add a tool to the library'}</h2>
      <CustomTools />

      {/* These two used to sit in Settings. The owner asked for them in Admin, once, not twice. */}
      <HiddenTools />
      <CustomCats />

      <h2>{t('members')}</h2>
      <ul className="list">
        {members.map((m) => {
          // A full owner is shown by that role, not by their member row (which stays 'user').
          const isOwner = owners.includes(m.uid);
          return (
            <li key={m.uid}>
              <bdi>{m.email || m.uid}</bdi>
              <Badge tone={isOwner ? 'accent' : 'plain'}>{roleLabels[isOwner ? 'full_owner' : m.role][lang]}</Badge>
              {isFullOwner && !isOwner && (
                <Pick
                  compact
                  ariaLabel={m.email || m.uid}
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
      </ul>
    </section>
  );
}
