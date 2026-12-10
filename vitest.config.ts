import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Frontend unit/component tests (npm test).
// Server tests stay on Node's built-in runner (npm run test:server).
export default defineConfig({
  plugins: [react()],
  css: {
    postcss: {
      plugins: [],
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
  },
});
