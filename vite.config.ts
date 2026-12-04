import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps the build portable: the same dist works at a domain root,
// in a subfolder (GitHub Pages project site) and on a mirror host.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5175, host: '127.0.0.1' },
  build: { outDir: 'dist', sourcemap: false },
});
