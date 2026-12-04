import React, { useCallback, useEffect, useState } from 'react';
import { roles, type Member } from '../data/roles';
import { useStore } from '../app/store';
import { grantableRoles, roleLabels, type Role } from '../roles';
import { Badge, Btn, Notice, Select, Spinner } from '../ui/kit';

export function AdminPage() {
  const { t, lang, isFullOwner, session, role } = useStore();
  const [owners, setOwners] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const reload = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const [o, m] = await Promise.all([roles.getOwners(), roles.listMembers()]);
      setOwners(o);
      setMembers(m);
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
                <select
                  value={m.role}
                  onChange={(e) => act(() => roles.setRole(m.uid, e.target.value as Role), '')}
                >
                  {grantableRoles.map((r) => (
                    <option key={r} value={r}>
                      {roleLabels[r][lang]}
                    </option>
                  ))}
                </select>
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
