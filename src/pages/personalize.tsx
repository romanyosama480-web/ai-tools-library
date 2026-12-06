import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { roles, type RoleRequest } from '../data/roles';
import { useStore as useSession } from '../app/store';
import { useStore as useLib } from '../site/state/store';
import { ChoiceRow, Group } from '../ui/instinct';
import { Badge, Btn, Notice, Pick } from '../ui/kit';
import { BUILTIN, GROUPS, coerce, sortDefs, validKey, type Opt, type SettingDef } from '../data/settingsSchema';
import { guarded } from '../app/net';
import { queuePref } from '../app/queue';

const SENTINEL = 'schema_ready';
type Values = Record<string, string | number | boolean>;
type PCtx = { defs: SettingDef[]; values: Values; set: (d: SettingDef, v: string | number | boolean) => Promise<void>; seeded: boolean; reload: () => Promise<void> };
const Ctx = createContext<PCtx>({ defs: [], values: {}, set: async () => undefined, seeded: false, reload: async () => undefined });
export const usePersonal = () => useContext(Ctx);

// Loads the owner-managed schema and this person's saved values, applies them, and keeps them in sync.
// Library preferences that already exist (theme, font, ...) are mirrored into the account so they follow the person across devices.
export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const s = useSession();
  const lib = useLib();
  const uid = s.session?.uid || null;
  const [raw, setRaw] = useState<SettingDef[]>([]);
  const [seeded, setSeeded] = useState(false);
  const [saved, setSaved] = useState<Record<string, unknown>>({});
  const synced = useRef<string | null>(null);

  const reload = useCallback(async () => {
    if (!uid) return;
    const [schema, prefs] = await Promise.all([
      guarded(roles.listSchema(), 9000).catch(() => [] as SettingDef[]),
      guarded(roles.getPrefs(uid), 9000).catch(() => ({} as Record<string, unknown>)),
    ]);
    setSeeded(schema.length > 0);
    setRaw(schema.length > 0 ? schema.filter((d) => d.key !== SENTINEL) : BUILTIN);
    setSaved(prefs);
  }, [uid]);
  useEffect(() => {
    synced.current = null;
    setRaw([]);
    setSaved({});
    void reload();
  }, [uid, reload]);

  const defs = sortDefs(raw).filter((d) => d.enabled);
  const values: Values = {};
  for (const d of raw) {
    const libVal = d.lib ? (lib.prefs as Record<string, unknown>)[d.lib] : undefined;
    values[d.key] = coerce(d, d.lib ? (saved[d.key] ?? libVal) : saved[d.key]);
  }

  // account value wins over the device on first load of an account
  useEffect(() => {
    if (!uid || raw.length === 0 || synced.current === uid) return;
    synced.current = uid;
    const patch: Record<string, unknown> = {};
    for (const d of raw) if (d.lib && saved[d.key] !== undefined) patch[d.lib] = coerce(d, saved[d.key]);
    if (Object.keys(patch).length) lib.setPrefs({ ...lib.prefs, ...patch } as typeof lib.prefs);
  }, [uid, raw, saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // non-library settings reach the page as data-eai-<key> attributes that the stylesheet reacts to
  useEffect(() => {
    const el = document.documentElement;
    for (const a of Array.from(el.getAttributeNames())) if (a.startsWith('data-eai-')) el.removeAttribute(a);
    if (!uid) return;
    for (const d of raw) if (!d.lib && d.enabled) el.setAttribute('data-eai-' + d.key, String(values[d.key]));
  }, [uid, raw, JSON.stringify(values)]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback(
    async (d: SettingDef, v: string | number | boolean) => {
      const val = coerce(d, v);
      if (d.lib) lib.setPrefs({ ...lib.prefs, [d.lib]: val } as typeof lib.prefs);
      setSaved((p) => ({ ...p, [d.key]: val }));
      // The value is already applied on this device; if the account copy cannot be written
      // now, it waits in the queue and is replayed when the connection returns.
      if (uid) await guarded(roles.setPref(uid, d.key, val), 9000).catch(() => queuePref(uid, d.key, val));
    },
    [uid, lib],
  );

  return <Ctx.Provider value={{ defs, values, set, seeded, reload }}>{children}</Ctx.Provider>;
}

const lbl = (d: { ar: string; en: string }, lang: string) => (lang === 'ar' ? d.ar : d.en);

// ---- Settings page: every person sees the settings the owners chose, and sets their own values
export function PersonalSettings() {
  const { defs, values, set, reload } = usePersonal();
  const { lang, session } = useSession();
  useEffect(() => { void reload(); }, [reload]);
  const tx = (a: string, e: string) => (lang === 'ar' ? a : e);
  if (!session) return null;
  // One eyebrow for the whole block: it used to repeat above every group, three times in a row.
  const shown = GROUPS.map((g) => ({ g, items: defs.filter((d) => d.group === g.id) })).filter((x) => x.items.length > 0);
  return (
    <>
      {shown.map(({ g, items }, gi) => {
        return (
          <Group key={g.id} label={gi === 0 ? tx('إعداداتك', 'Your settings') : undefined} heading={lbl(g, lang)}>
            {items.map((d) => (
              <div key={d.key} data-setting={d.key}>
                {d.type === 'number' ? (
                  <label className="file-control">
                    <span className="file-control-label">{lbl(d, lang)}</span>
                    <input className="file-field" type="number" min={d.min} max={d.max} value={Number(values[d.key])} onChange={(e) => void set(d, Number(e.target.value))} />
                  </label>
                ) : (
                  <ChoiceRow
                    label={lbl(d, lang)}
                    value={String(values[d.key])}
                    onChange={(v) => void set(d, d.type === 'toggle' ? v === 'on' : v)}
                    options={
                      d.type === 'toggle'
                        ? [{ value: 'off', label: tx('إيقاف', 'Off') }, { value: 'on', label: tx('تشغيل', 'On') }]
                        : (d.options || []).map((o) => ({ value: o.value, label: lbl(o, lang) }))
                    }
                  />
                )}
                {(lang === 'ar' ? d.hintAr : d.hintEn) ? <p className="lib-meta">{lang === 'ar' ? d.hintAr : d.hintEn}</p> : null}
              </div>
            ))}
          </Group>
        );
      })}
      <p className="lib-meta">{tx('الإعدادات دي بتتحفظ في حسابك وبتتطبق على أي جهاز تدخل منه. الإدارة هي اللي بتحدد إيه الإعدادات المتاحة.', 'These settings are saved in your account and follow you on any device. The owners decide which settings exist.')}</p>
    </>
  );
}

const parseOptions = (txt: string): Opt[] =>
  txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [value, ar, en] = l.split('|').map((x) => x.trim());
    return { value, ar: ar || value, en: en || ar || value };
  });
const optionsText = (o?: Opt[]) => (o || []).map((x) => `${x.value}|${x.ar}|${x.en}`).join('\n');

// ---- Admin: the settings builder (full and partial owners)
export function SchemaBuilder() {
  const { lang } = useSession();
  const { seeded, reload } = usePersonal();
  const tx = (a: string, e: string) => (lang === 'ar' ? a : e);
  const [list, setList] = useState<SettingDef[]>([]);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const blank: SettingDef = { key: '', type: 'choice', ar: '', en: '', group: 'other', order: 100, def: '', options: [], enabled: true };
  const [f, setF] = useState<SettingDef>(blank);
  const [optTxt, setOptTxt] = useState('');
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const schema = await roles.listSchema().catch(() => []);
    setList(schema.length ? sortDefs(schema.filter((d) => d.key !== SENTINEL)) : sortDefs(BUILTIN));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<void>, msg: string) => {
    setErr(''); setOk('');
    try { await fn(); setOk(msg); await load(); await reload(); } catch (e: any) { setErr(String(e?.message || e).split('\n')[0]); }
  };
  const seed = async () => {
    for (const d of BUILTIN) await roles.saveSetting(d);
    await roles.saveSetting({ key: SENTINEL, type: 'toggle', ar: '-', en: '-', group: 'other', order: 0, def: false, enabled: false });
  };
  const ensure = async () => { if (!seeded) await seed(); };

  const save = () => {
    const d: SettingDef = { ...f, key: f.key.trim() };
    if (!validKey(d.key) || d.key === SENTINEL) return setErr(tx('المفتاح: حروف إنجليزي صغيرة وأرقام و _ (من 2 لـ 40) ويبدأ بحرف.', 'Key: lowercase letters, digits and _ (2 to 40), starting with a letter.'));
    if (!d.ar.trim() || !d.en.trim()) return setErr(tx('اكتب الاسم بالعربي والإنجليزي.', 'Enter the name in Arabic and English.'));
    if (d.type === 'choice') {
      d.options = parseOptions(optTxt);
      if (d.options.length < 2 || d.options.some((o) => !/^[A-Za-z0-9_-]+$/.test(o.value))) return setErr(tx('الاختيارات: سطر لكل اختيار بالشكل قيمة|عربي|English (اتنين على الأقل).', 'Options: one per line as value|Arabic|English (at least two).'));
      if (!d.options.some((o) => o.value === d.def)) d.def = d.options[0].value;
      delete d.min; delete d.max;
    } else if (d.type === 'number') {
      d.def = Number(d.def) || 0; delete d.options;
    } else {
      d.def = d.def === true || d.def === 'true'; delete d.options; delete d.min; delete d.max;
    }
    if (!editing && list.some((x) => x.key === d.key)) return setErr(tx('المفتاح ده موجود.', 'That key already exists.'));
    void run(async () => { await ensure(); await roles.saveSetting(d); setF(blank); setOptTxt(''); setEditing(false); }, tx('اتحفظ الإعداد.', 'Setting saved.'));
  };

  return (
    <div className="panel" data-testid="schema-builder">
      <h2>{tx('بناء الإعدادات', 'Settings builder')}</h2>
      <p className="hint">{tx('هنا بتحدد إيه الإعدادات اللي بتظهر للكل في صفحة الإعدادات، وكل اختيار فيها. أي تعديل بيظهر عند الكل فورًا.', 'Decide which settings everyone sees on the Settings page and what each one offers. Changes reach everyone right away.')}</p>
      {ok && <Notice tone="plain">{ok}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      {!seeded && <Notice tone="warn">{tx('لسه بتستخدم الإعدادات الافتراضية. أول تعديل بيحفظها كلها وتقدر تعدل فيها.', 'Still on the built-in defaults. Your first change saves them all so you can edit them.')}</Notice>}
      <ul className="list">
        {list.map((d) => (
          <li key={d.key} data-setting-row={d.key}>
            <bdi>{lbl(d, lang)}</bdi> <Badge>{d.type === 'choice' ? tx('اختيار', 'Choice') : d.type === 'toggle' ? tx('تشغيل/إيقاف', 'On/off') : tx('رقم', 'Number')}</Badge> <Badge>{lbl(GROUPS.find((g) => g.id === d.group)!, lang)}</Badge>
            {!d.enabled && <Badge tone="warn">{tx('مخفي', 'Hidden')}</Badge>}
            <Btn kind="ghost" onClick={() => run(async () => { await ensure(); await roles.saveSetting({ ...d, enabled: !d.enabled }); }, '')}>{d.enabled ? tx('إخفاء', 'Hide') : tx('إظهار', 'Show')}</Btn>
            <Btn kind="ghost" onClick={() => { setF(d); setOptTxt(optionsText(d.options)); setEditing(true); }}>{tx('تعديل', 'Edit')}</Btn>
            <Btn kind="danger" onClick={() => run(async () => { await ensure(); await roles.deleteSetting(d.key); }, tx('اتحذف.', 'Deleted.'))}>{tx('حذف', 'Delete')}</Btn>
          </li>
        ))}
      </ul>
      <h3>{editing ? tx('تعديل إعداد', 'Edit setting') : tx('إضافة إعداد', 'Add a setting')}</h3>
      <div className="row">
        <label className="field"><span>{tx('المفتاح', 'Key')}</span><input dir="ltr" value={f.key} disabled={editing} onChange={(e) => setF({ ...f, key: e.target.value })} /></label>
        <Pick
          label={tx('النوع', 'Type')}
          value={f.type}
          onChange={(v) => setF({ ...f, type: v as SettingDef['type'], def: v === 'toggle' ? false : v === 'number' ? 0 : '' })}
          options={[
            { value: 'choice', label: tx('اختيار', 'Choice') },
            { value: 'toggle', label: tx('تشغيل/إيقاف', 'On/off') },
            { value: 'number', label: tx('رقم', 'Number') },
          ]}
        />
        <Pick
          label={tx('المجموعة', 'Group')}
          value={f.group}
          onChange={(v) => setF({ ...f, group: v as SettingDef['group'] })}
          options={GROUPS.map((g) => ({ value: g.id, label: lbl(g, lang) }))}
        />
        <label className="field"><span>{tx('الترتيب', 'Order')}</span><input type="number" value={f.order} onChange={(e) => setF({ ...f, order: Number(e.target.value) })} /></label>
      </div>
      <div className="row">
        <label className="field"><span>{tx('الاسم بالعربي', 'Name (Arabic)')}</span><input value={f.ar} onChange={(e) => setF({ ...f, ar: e.target.value })} /></label>
        <label className="field"><span>{tx('الاسم بالإنجليزي', 'Name (English)')}</span><input dir="ltr" value={f.en} onChange={(e) => setF({ ...f, en: e.target.value })} /></label>
      </div>
      <div className="row">
        <label className="field"><span>{tx('توضيح بالعربي (اختياري)', 'Hint (Arabic, optional)')}</span><input value={f.hintAr || ''} onChange={(e) => setF({ ...f, hintAr: e.target.value || undefined })} /></label>
        <label className="field"><span>{tx('توضيح بالإنجليزي (اختياري)', 'Hint (English, optional)')}</span><input dir="ltr" value={f.hintEn || ''} onChange={(e) => setF({ ...f, hintEn: e.target.value || undefined })} /></label>
      </div>
      {f.type === 'choice' && (
        <label className="field"><span>{tx('الاختيارات (سطر لكل اختيار: قيمة|عربي|English)', 'Options (one per line: value|Arabic|English)')}</span>
          <textarea dir="ltr" rows={4} value={optTxt} onChange={(e) => setOptTxt(e.target.value)} /></label>
      )}
      {f.type === 'number' && (
        <div className="row">
          <label className="field"><span>{tx('أقل قيمة', 'Min')}</span><input type="number" value={f.min ?? ''} onChange={(e) => setF({ ...f, min: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="field"><span>{tx('أكبر قيمة', 'Max')}</span><input type="number" value={f.max ?? ''} onChange={(e) => setF({ ...f, max: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="field"><span>{tx('القيمة الافتراضية', 'Default')}</span><input type="number" value={Number(f.def) || 0} onChange={(e) => setF({ ...f, def: Number(e.target.value) })} /></label>
        </div>
      )}
      {f.type === 'toggle' && (
        <Pick
          label={tx('الافتراضي', 'Default')}
          value={String(f.def === true)}
          onChange={(v) => setF({ ...f, def: v === 'true' })}
          options={[
            { value: 'false', label: tx('إيقاف', 'Off') },
            { value: 'true', label: tx('تشغيل', 'On') },
          ]}
        />
      )}
      {f.type === 'choice' && (
        <label className="field"><span>{tx('القيمة الافتراضية (من القيم فوق)', 'Default value (one of the values above)')}</span><input dir="ltr" value={String(f.def)} onChange={(e) => setF({ ...f, def: e.target.value })} /></label>
      )}
      <p className="hint">{tx('الإعدادات الجديدة بتتحفظ في حساب كل شخص. وبتظهر على الصفحة كخاصية data-eai-المفتاح عشان التصميم يتجاوب معاها.', 'New settings are saved in each person\'s account and appear on the page as a data-eai-<key> attribute that styles can react to.')}</p>
      <div className="row">
        <Btn onClick={save}>{editing ? tx('حفظ التعديل', 'Save changes') : tx('أضف الإعداد', 'Add setting')}</Btn>
        {editing && <Btn kind="ghost" onClick={() => { setF(blank); setOptTxt(''); setEditing(false); setErr(''); }}>{tx('إلغاء', 'Cancel')}</Btn>}
      </div>
    </div>
  );
}

// ---- Admin: requests, in two visibly separate groups. A partial owner asks;
// a full owner decides. Two kinds of ask: be promoted to full owner, or appoint
// another partial owner. Nothing changes until a full owner approves.
const REQUEST_GROUPS = [
  {
    type: 'promote_self' as const,
    ar: 'طلب ترقية لمالك كامل',
    en: 'Asking to become a full owner',
    arHint: 'مالك جزئي بيطلب إنه يبقى مالك كامل. المالك الكامل بس هو اللي يقبل أو يرفض.',
    enHint: 'A partial owner asking to be promoted to full owner. Only a full owner approves or rejects.',
  },
  {
    type: 'add_partial' as const,
    ar: 'طلب إضافة مالك جزئي',
    en: 'Asking to add a partial owner',
    arHint: 'مالك جزئي بيطلب إضافة مالك جزئي جديد. المالك الكامل بس هو اللي يقبل أو يرفض.',
    enHint: 'A partial owner asking to appoint another partial owner. Only a full owner approves or rejects.',
  },
];

export function RequestsPanel({ onChanged }: { onChanged: () => void }) {
  const { lang, session, isFullOwner } = useSession();
  const tx = (a: string, e: string) => (lang === 'ar' ? a : e);
  const [reqs, setReqs] = useState<RoleRequest[]>([]);
  const [target, setTarget] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const uid = session!.uid;
  const mail = (session!.email || '').toLowerCase();

  const load = useCallback(async () => setReqs(await roles.listRequests(uid, isFullOwner).catch(() => [])), [uid, isFullOwner]);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<void>, msg: string) => {
    setErr(''); setOk('');
    try { await fn(); setOk(msg); await load(); onChanged(); } catch (e: any) { setErr(String(e?.message || e).split('\n')[0]); }
  };
  const statusLabel = (s: string) => (s === 'pending' ? tx('منتظر', 'Pending') : s === 'approved' ? tx('اتقبل', 'Approved') : tx('اترفض', 'Rejected'));
  const hasPending = (type: string, t?: string) => reqs.some((r) => r.status === 'pending' && r.requesterUid === uid && r.type === type && (!t || r.targetEmail === t));
  const askOf = (r: RoleRequest) =>
    r.type === 'promote_self'
      ? tx('ترقية لمالك كامل', 'Promotion to full owner')
      : tx('إضافة مالك جزئي', 'Add a partial owner');

  const approve = (r: RoleRequest) =>
    run(async () => {
      if (r.type === 'promote_self') await roles.addFullOwner(r.requesterUid);
      else await roles.createInvite(r.targetEmail, 'partial_owner', uid);
      await roles.decideRequest(r.id, 'approved', uid);
    }, tx('اتقبل الطلب.', 'Request approved.'));

  const sendAdd = () => {
    const t = target.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t)) return setErr(tx('اكتب بريد إلكتروني صحيح.', 'Enter a valid email.'));
    if (hasPending('add_partial', t)) return setErr(tx('فيه طلب منتظر لنفس البريد الإلكتروني.', 'A request for this email is already pending.'));
    void run(async () => { await roles.createRequest('add_partial', uid, mail, t); setTarget(''); }, tx('اتبعت الطلب.', 'Request sent.'));
  };

  return (
    <div className="panel" data-testid="requests-panel">
      <h2>{tx('الطلبات', 'Requests')}</h2>
      {ok && <Notice tone="plain">{ok}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      {REQUEST_GROUPS.map((g) => {
        const rows = reqs.filter((r) => r.type === g.type);
        const waiting = rows.filter((r) => r.status === 'pending').length;
        return (
          <section className="req-group" data-group={g.type} key={g.type}>
            <header className="req-head">
              <h3>{tx(g.ar, g.en)}</h3>
              {waiting > 0 ? (
                <Badge tone="warn">{tx(`${waiting} منتظر`, `${waiting} pending`)}</Badge>
              ) : rows.length > 0 ? (
                <span className="req-decided">{tx(`${rows.length} متقرر`, `${rows.length} decided`)}</span>
              ) : null}
            </header>
            <p className="hint">{tx(g.arHint, g.enHint)}</p>
            {!isFullOwner && g.type === 'promote_self' && (
              <div className="row">
                <Btn disabled={hasPending('promote_self')} onClick={() => run(() => roles.createRequest('promote_self', uid, mail, mail), tx('اتبعت الطلب.', 'Request sent.'))}>
                  {tx('اطلب تبقى مالك كامل', 'Ask to become a full owner')}
                </Btn>
              </div>
            )}
            {!isFullOwner && g.type === 'add_partial' && (
              <form className="row" onSubmit={(e) => { e.preventDefault(); sendAdd(); }}>
                <label className="field">
                  <span>{tx('بريد مالك جزئي جديد', 'New partial owner email')}</span>
                  <input type="email" dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} />
                </label>
                <Btn type="submit">{tx('اطلب إضافته', 'Ask to add')}</Btn>
              </form>
            )}
            {rows.length === 0 ? (
              <p className="hint">{tx('مفيش طلبات في القسم ده.', 'No requests in this group.')}</p>
            ) : (
              <ul className="list">
                {rows.map((r) => (
                  <li key={r.id} className="req-row" data-request={r.type} data-status={r.status}>
                    <div className="req-meta">
                      <span className="req-line"><span className="req-k">{tx('الطالب', 'Asked by')}</span><bdi>{r.requesterEmail}</bdi></span>
                      {r.type === 'add_partial' && (
                        <span className="req-line"><span className="req-k">{tx('المطلوب إضافته', 'To add')}</span><bdi>{r.targetEmail}</bdi></span>
                      )}
                      <span className="req-line"><span className="req-k">{tx('الطلب', 'Asking for')}</span><span className="req-v">{askOf(r)}</span></span>
                    </div>
                    <div className="req-actions">
                      {r.status === 'pending' ? (
                        <Badge tone="warn">{statusLabel(r.status)}</Badge>
                      ) : (
                        <span className={`req-outcome req-${r.status}`}>
                          {r.status === 'approved' ? tx('اتقبل ✓', 'Approved ✓') : tx('اترفض ✕', 'Rejected ✕')}
                        </span>
                      )}
                      {isFullOwner && r.status === 'pending' && (
                        <>
                          <Btn onClick={() => approve(r)}>{tx('قبول', 'Approve')}</Btn>
                          <Btn kind="danger" onClick={() => run(() => roles.decideRequest(r.id, 'rejected', uid), tx('اترفض الطلب.', 'Request rejected.'))}>{tx('رفض', 'Reject')}</Btn>
                        </>
                      )}
                      {(isFullOwner ? r.status !== 'pending' : r.status === 'pending') && (
                        <Btn kind="ghost" onClick={() => run(() => roles.cancelRequest(r.id), '')}>{isFullOwner ? tx('مسح', 'Clear') : tx('إلغاء', 'Cancel')}</Btn>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
