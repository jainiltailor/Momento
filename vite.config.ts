/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// Cross-origin isolation lets the app use SharedArrayBuffer, which the
// multi-threaded video encoder fallback (ffmpeg.wasm) needs. It also keeps
// third-party resources from being loaded into the page by accident.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// Phones reach the dev server over the network, where browsers only allow
// WebCodecs, the share sheet and workers with SharedArrayBuffer on HTTPS.
// `npm run dev:phone` turns on a self-signed certificate for that case.
const phone = process.env.MOMENTO_PHONE === '1';

// The optional local server (Google Photos pass-through) runs on :5080.
const proxy = { '/api': { target: 'http://localhost:5080', changeOrigin: false } };

export default defineConfig({
  plugins: [react(), ...(phone ? [basicSsl()] : [])],
  server: { headers: isolationHeaders, host: phone ? true : undefined, proxy },
  preview: { headers: isolationHeaders, proxy },
  worker: { format: 'es' },
  // ffmpeg.wasm creates its own worker; pre-bundling breaks its URL.
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
  build: { target: 'es2022', sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
