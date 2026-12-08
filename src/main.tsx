import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from './ui/instinct';
import { StoreProvider } from './app/store';
import { App } from './site/App';
import { applyTheme, loadTheme, readLocalTheme } from './theme/engine';
import { NetProvider } from './app/net';
import { ErrorBoundary } from './app/errors';
import './site/platform.css';
import './site/style.css';
import './styles.css';
import './theme.css';

// Default theme first (no flash of unstyled colours), then the owner's saved theme.
// Paint the theme this device last saw from the owner before the network answers, so a
// returning visitor never sees the default colours first.
applyTheme(readLocalTheme());
loadTheme().then(applyTheme).catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <NetProvider>
      <FileRouter>
        <StoreProvider>
          <App />
        </StoreProvider>
      </FileRouter>
    </NetProvider>
  </ErrorBoundary>,
);

// The service worker is what makes the site open with no network at all. It is registered
// after the first paint so it never delays the app, and it is optional: without it the site
// still works online, it just cannot open offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // A tab that was open when a deploy landed keeps running the bundle it loaded: its taps hit a
    // page whose handlers no longer match the server. The worker updates itself, so the only thing
    // missing is one reload of that tab. Rules: never on a first visit (nothing to replace), at most
    // one reload per tab, and never while someone is typing in a field.
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL || './'}sw.js`)
      .then((reg) => {
        if (!hadController) return;
        const typing = () => {
          const el = document.activeElement as HTMLElement | null;
          return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
        };
        const once = () => {
          try {
            if (sessionStorage.getItem('eai.sw-reloaded') === '1') return;
            sessionStorage.setItem('eai.sw-reloaded', '1');
          } catch {
            /* storage blocked: one reload without the guard is still better than a stale tab */
          }
          window.location.reload();
        };
        const take = () => {
          if (!typing()) once();
        };
        // The new worker claimed this page, so what is running is older than what is served.
        navigator.serviceWorker.addEventListener('controllerchange', take);
        // Coming back to the tab, or leaving a field, is the safe moment to take the update.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => undefined);
            take();
          }
        });
        window.addEventListener('focus', () => {
          reg.update().catch(() => undefined);
          take();
        });
        document.addEventListener('focusout', () => {
          window.setTimeout(take, 800);
        });
      })
      .catch(() => undefined);
  });
}
