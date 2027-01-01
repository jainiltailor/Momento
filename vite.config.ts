/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { fillOfflineHelper, offlineFiles } from './src/lib/offline.ts';
import { siteHeaders } from './src/lib/siteHeaders.ts';

// Cross-origin isolation lets the app use SharedArrayBuffer, which the
// multi-threaded video encoder fallback (ffmpeg.wasm) needs. It also keeps
// third-party resources from being loaded into the page by accident.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// The built site runs under the live site's rules in `npm run preview` too.
const liveHeaders = siteHeaders(
  readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'),
);

// Phones reach the dev server over the network, where browsers only allow
// WebCodecs, the share sheet and workers with SharedArrayBuffer on HTTPS.
// `npm run dev:phone` turns on a self-signed certificate for that case.
const phone = process.env.MOMENTO_PHONE === '1';

// The optional local server (Google Photos pass-through) runs on :5080.
/**
 * The Google Photos server is optional. When it isn't running, its status
 * check answers "not set up" instead of a 502, so the console stays clean
 * and the Google Photos button simply doesn't show.
 */
const proxy = {
  '/api': {
    target: 'http://localhost:5080',
    changeOrigin: false,
    configure: (p: {
      on: (e: 'error', f: (err: Error, req: { url?: string }, res: unknown) => void) => void;
    }) => {
      p.on('error', (_err, req, res) => {
        const out = res as {
          headersSent?: boolean;
          writeHead?: (code: number, h: Record<string, string>) => void;
          end: (body?: string) => void;
        };
        if (!out.writeHead || out.headersSent) return out.end();
        const status = (req.url ?? '').endsWith('/google/status');
        out.writeHead(status ? 200 : 503, { 'Content-Type': 'application/json' });
        out.end(
          JSON.stringify(
            status
              ? { configured: false, signedIn: false, offline: true }
              : { error: 'The Momento server is not running. Start it with npm run server.' },
          ),
        );
      });
    },
  },
};

/**
 * The ONNX runtime (speech captions, cut-outs) loads its own .mjs files from
 * /ort at run time. The dev server would refuse those as "public files
 * imported from source", so serve them directly, as the build does.
 */
function serveOrt(): Plugin {
  return {
    name: 'momento-serve-ort',
    configureServer(server) {
      server.middlewares.use('/ort/', async (req, res, next) => {
        const name = (req.url ?? '').split('?')[0]!.replace(/^\/+/, '');
        if (!/^[\w.-]+\.(mjs|wasm)$/.test(name)) return next();
        try {
          const body = await readFile(join(server.config.root, 'public/ort', name));
          res.setHeader(
            'Content-Type',
            name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
          );
          for (const [k, v] of Object.entries(isolationHeaders)) res.setHeader(k, v);
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

/**
 * The ONNX runtime loads its engine from /ort/ (public/ort, copied by
 * setup:models), so the copy that bundling emits into assets/ is never used:
 * leave it out of the build (about 26 MB).
 */
function dropBundledOrt(): Plugin {
  return {
    name: 'momento-drop-bundled-ort',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const name of Object.keys(bundle))
        if (/(^|\/)ort-wasm[^/]*\.wasm$/.test(name)) delete bundle[name];
    },
  };
}

/**
 * Tell the offline helper (sw.js) which files this release is made of, so it can
 * keep all of them at once. Its content changes with every release, which is how
 * browsers notice there is a new one.
 */
function offlineApp(): Plugin {
  let out = 'dist';
  return {
    name: 'momento-offline-app',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const all = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name))
        .map((f) => ({ path: f.slice(out.length).replaceAll('\\', '/'), size: statSync(f).size }))
        .sort((a, b) => (a.path < b.path ? -1 : 1));
      const headers = readFileSync(join(out, '_headers'), 'utf8');
      const hash = (...parts: string[]) =>
        createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 12);
      const sw = join(out, 'sw.js');
      const code = readFileSync(sw, 'utf8');
      writeFileSync(
        sw,
        fillOfflineHelper(code, {
          release: hash(
            headers,
            code,
            readFileSync(join(out, 'index.html'), 'utf8'),
            ...all.filter((f) => f.path.startsWith('/assets/')).map((f) => f.path),
          ),
          engines: hash(
            headers,
            ...all
              .filter((f) => /^\/(ort|mediapipe|ffmpeg)\//.test(f.path))
              .map((f) => `${f.path} ${f.size}`),
          ),
          files: offlineFiles(all.map((f) => f.path)),
        }),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), serveOrt(), dropBundledOrt(), offlineApp(), ...(phone ? [basicSsl()] : [])],
  server: { headers: isolationHeaders, host: phone ? true : undefined, proxy },
  preview: { headers: liveHeaders, proxy },
  worker: {
    format: 'es',
    plugins: () => [dropBundledOrt()],
    // In their own folder since the isolation headers went live (milestone 44): a returning
    // visitor's browser may still hold the old copies, whose headers it would now refuse.
    rolldownOptions: { output: { entryFileNames: 'assets/workers/[name]-[hash].js' } },
  },
  // ffmpeg.wasm creates its own worker; pre-bundling breaks its URL.
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
  // No source maps in the build: smaller, and the app's code is not shipped twice.
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
