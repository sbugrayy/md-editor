/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  // The editor is loaded lazily; pre-bundle it so the dev server doesn't reload the page
  // the first time it is opened.
  optimizeDeps: {
    include: [
      '@codemirror/state',
      '@codemirror/view',
      '@codemirror/commands',
      '@codemirror/language',
      '@codemirror/lang-markdown',
      '@lezer/markdown',
    ],
  },
  build: { target: ['es2021', 'chrome105', 'safari15'] },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
