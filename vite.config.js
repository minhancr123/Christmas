import { defineConfig } from 'vite';

// base: './' để bản build có thể đặt ở bất kỳ thư mục nào (GitHub Pages, Netlify, VPS…)
export default defineConfig({
  base: './',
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
    chunkSizeWarningLimit: 1400,
  },
});
