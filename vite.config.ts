import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Fixed file names on purpose: the page must never point at a file that a
// half-finished deploy has not served yet. Hashed names caused a blank screen
// for a moment right after each publish.
export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  // GitHub Pages project page: served from /learn-with-noor/
  base: '/learn-with-noor/',
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
});
