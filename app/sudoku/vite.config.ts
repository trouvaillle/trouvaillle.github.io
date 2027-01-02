import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import appMeta from './app-meta.json' with { type: 'json' };

export default defineConfig({
  // The site serves this app at /app/sudoku/ (see app-meta.json).
  base: appMeta.permalink,
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2022',
  },
});
