import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from './ui/instinct';
import { StoreProvider } from './app/store';
import { App } from './site/App';
import './site/platform.css';
import './site/style.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <FileRouter>
    <StoreProvider>
      <App />
    </StoreProvider>
  </FileRouter>,
);
