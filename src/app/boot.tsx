import React, { useEffect, useState } from 'react';

/* The first screen, and the only one that must never lie.
   While the app is checking the session it says so; if the check takes too long it says
   why, offers to try again, and offers the copy already saved on this device. It never
   turns into a spinner that runs for ever. */

type Props = {
  lang: 'ar' | 'en';
  hasCached: boolean;
  onRetry: () => void;
  onUseCache: () => void;
  offline: boolean;
};

export function BootScreen({ lang, hasCached, onRetry, onUseCache, offline }: Props) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setElapsed(Date.now() - started), 500);
    return () => clearInterval(t);
  }, []);

  const phase = elapsed < 6000 ? 'loading' : elapsed < 16000 ? 'slow' : 'stuck';
  const ar = lang === 'ar';

  return (
    <div className="boot-screen" data-testid="boot-screen" data-phase={phase} role="status" aria-live="polite">
      <div className="boot-card">
        <div className="boot-mark" aria-hidden="true">EAI</div>
        {phase === 'loading' ? (
          <>
            <p className="boot-title">{ar ? 'بنفتح الموقع…' : 'Opening the site…'}</p>
            <p className="boot-note">{ar ? 'بنشوف حسابك على الجهاز ده.' : 'Checking your session on this device.'}</p>
          </>
        ) : null}

        {phase === 'slow' ? (
          <>
            <p className="boot-title">{ar ? 'الشبكة بطيئة أو مقطوعة' : 'The connection is slow or down'}</p>
            <p className="boot-note">
              {offline
                ? ar
                  ? 'مفيش اتصال بالإنترنت دلوقتي، وبنستنى الرد. لو فتحت الموقع قبل كده على الجهاز ده، تقدر تكمّل من النسخة المحفوظة.'
                  : 'There is no connection right now and we are still waiting. If you opened the site on this device before, you can continue from the saved copy.'
                : ar
                  ? 'بنستنى رد من خدمة الحساب. لو خد وقت أطول، تقدر تكمّل من النسخة المحفوظة على الجهاز.'
                  : 'We are waiting for the account service. If it takes longer, you can continue from the copy saved on this device.'}
            </p>
            <div className="boot-actions">
              <button type="button" className="file-button" onClick={onRetry}>{ar ? 'حاول تاني' : 'Try again'}</button>
              {hasCached ? (
                <button type="button" className="file-button is-compact" onClick={onUseCache}>
                  {ar ? 'افتح النسخة المحفوظة' : 'Open the saved copy'}
                </button>
              ) : null}
            </div>
          </>
        ) : null}

        {phase === 'stuck' ? (
          <>
            <p className="boot-title">{ar ? 'الموقع مش قادر يفتح دلوقتي' : 'The site cannot open right now'}</p>
            <p className="boot-note">
              {ar
                ? 'خدمة الحساب مش بترد. المكتبة والدليل شغالين من غيرها لو فتحت النسخة المحفوظة، لكن تسجيل الدخول محتاج اتصال.'
                : 'The account service is not answering. The library and guide work without it from the saved copy, but signing in needs a connection.'}
            </p>
            <div className="boot-actions">
              <button type="button" className="file-button" onClick={onRetry}>{ar ? 'جرّب تاني' : 'Try again'}</button>
              {hasCached ? (
                <button type="button" className="file-button is-compact" onClick={onUseCache}>
                  {ar ? 'افتح النسخة المحفوظة' : 'Open the saved copy'}
                </button>
              ) : (
                <button type="button" className="file-button is-compact" onClick={() => window.location.reload()}>
                  {ar ? 'إعادة تحميل الصفحة' : 'Reload the page'}
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
