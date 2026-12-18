/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs so the built site works from any folder or sub-path.
  base: './',
  server: { port: 5173 },
  build: {
    target: 'es2022',
    // three.js alone is a few hundred kB; that is expected for this page.
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
