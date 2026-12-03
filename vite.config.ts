import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { withContentSecurityPolicy } from './scripts/csp.ts';

/** Aplica a CSP ao index.html do build, com os hashes dos scripts inline finais. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: withContentSecurityPolicy },
};

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy],
  define: { __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()) },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
