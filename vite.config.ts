import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps the build portable: the same dist works at a domain root,
// in a subfolder (GitHub Pages project site) and on a mirror host.
// The owners register is claimed by the first verified account when it is empty. On a public
// copy anyone can open, that would be a race for admin. So a build that asks for claiming
// without accounts configured stops here instead of producing a copy where a stranger could
// take ownership.
const claimAsked = process.env.VITE_OWNER_CLAIM === '1';
const accountsPresent = Boolean(process.env.VITE_FB_API_KEY) || process.env.VITE_EMULATOR === '1';
if (claimAsked && !accountsPresent) {
  throw new Error(
    'Refusing to build: VITE_OWNER_CLAIM=1 needs accounts (VITE_FB_API_KEY or VITE_EMULATOR=1). ' +
      'A copy without accounts must never ship with ownership claiming armed.',
  );
}
// Claiming without a named owner address produces a copy where nobody can ever claim, so the
// admin route stays dead forever. Fail loudly instead of shipping that.
const ownerAddressPresent = Boolean(process.env.VITE_OWNER_EMAIL);
if (claimAsked && !ownerAddressPresent) {
  throw new Error(
    'Refusing to build: VITE_OWNER_CLAIM=1 needs VITE_OWNER_EMAIL. ' +
      'A copy that arms claiming without naming the owner address can never be claimed.',
  );
}

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5175, host: '127.0.0.1' },
  build: { outDir: 'dist', sourcemap: false },
});
