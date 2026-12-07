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
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL || './'}sw.js`).catch(() => undefined);
  });
}
