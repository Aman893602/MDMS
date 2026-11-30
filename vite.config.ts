import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  css: {
    // Keep unrelated PostCSS configuration outside this project from being loaded.
    postcss: {
      plugins: [],
    },
  },
});
