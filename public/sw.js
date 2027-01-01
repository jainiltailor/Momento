/*
 * Momento's service worker: keeps the app itself (code, fonts, models and
 * runtimes) so it opens and works offline. It never stores your photos,
 * videos, music or anything you make: those live in the page's memory and are
 * not fetched over the network.
 *
 * Three stores:
 * - the app: every screen's code, all of it kept as soon as Momento is first
 *   opened, one store per release. The release before is kept too, so someone
 *   with Momento open during an update can still open every tab;
 * - the engines (WebAssembly for photos, video and speech), once used;
 * - the models, once used. They are large and don't change between releases.
 */

/** Filled in by the build: see offlineApp() in vite.config.ts. */
const BUILD = { release: 'dev', engines: 'dev', files: [] };

const APP = `momento-app-${BUILD.release}`;
const ENGINES = `momento-engines-${BUILD.engines}`;
const MODELS = 'momento-models-1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];

const storeFor = (path) =>
  path.startsWith('/models/')
    ? MODELS
    : /^\/(ort|mediapipe|ffmpeg)\//.test(path)
      ? ENGINES
      : /^\/(assets|icons)\//.test(path)
        ? APP
        : null;

/** Straight from the site: a copy the browser kept may have an older release's headers. */
const fresh = (url) => new Request(url, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP)
      .then((c) => c.addAll([...SHELL, ...BUILD.files].map(fresh)))
      .then(() => self.skipWaiting()),
  );
});

/** Up to milestone 44 the models were kept with the code: move them, so they aren't fetched again. */
async function moveModels(name) {
  const [from, to] = await Promise.all([caches.open(name), caches.open(MODELS)]);
  for (const req of await from.keys()) {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/models/')) continue;
    // This one is no longer used (115 MB).
    if (!pathname.startsWith('/models/birefnet/')) {
      const res = await from.match(req);
      if (res) await to.put(req, res);
    }
    await from.delete(req);
  }
}

/** Keep this release and the one before it; drop the rest. */
async function tidy() {
  const names = await caches.keys();
  const releases = names.filter((n) => n.startsWith('momento-app-') && n !== APP);
  await Promise.all(releases.map(moveModels));
  const keep = new Set([APP, ENGINES, MODELS, ...releases.slice(-1)]);
  await Promise.all(
    names.filter((n) => n.startsWith('momento-') && !keep.has(n)).map((n) => caches.delete(n)),
  );
}

self.addEventListener('activate', (event) => {
  event.waitUntil(tidy().then(() => self.clients.claim()));
});

/** The kept copy when there is one, otherwise the site's, which is then kept. */
async function serve(req, path, name) {
  const store = await caches.open(name);
  const own = await store.match(req);
  if (own) return own;
  // Code has its fingerprint in the name, so a copy from another release is the same file.
  const hashed = path.startsWith('/assets/');
  if (hashed) {
    const other = await caches.match(req);
    if (other) return other;
  }
  const res = await fetch(req, name === MODELS ? {} : { cache: 'reload' });
  if (res.ok && res.type === 'basic') {
    // Kept in the background: the page doesn't wait, and a full disk doesn't matter.
    void store.put(req, res.clone()).catch(() => undefined);
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only this app's own files; never the Google Photos server or anything else.
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (req.mode === 'navigate') {
    // The page: from the site when online. Offline, this release's own copy, which is
    // never replaced by what a visit returns: that could be an error page.
    event.respondWith(fetch(req).catch(async () => (await caches.open(APP)).match('/index.html')));
    return;
  }
  const name = storeFor(url.pathname);
  if (name) event.respondWith(serve(req, url.pathname, name));
});
