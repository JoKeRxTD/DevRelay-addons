import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The game loads web/build/index.html (see ui_page in fxmanifest.lua), so paths must be relative.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'build',
    chunkSizeWarningLimit: 2000,
  },
});
