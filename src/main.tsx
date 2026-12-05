import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from './ui/instinct';
import { StoreProvider } from './app/store';
import { App } from './site/App';
import { applyTheme, DEFAULT_THEME, loadTheme } from './theme/engine';
import './site/platform.css';
import './site/style.css';
import './styles.css';
import './theme.css';

// Default theme first (no flash of unstyled colours), then the owner's saved theme.
applyTheme(DEFAULT_THEME);
loadTheme().then(applyTheme).catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <FileRouter>
    <StoreProvider>
      <App />
    </StoreProvider>
  </FileRouter>,
);
