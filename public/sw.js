/*
 * Momento's service worker: keeps the app itself (code, fonts, models and
 * runtimes) so it opens and works offline once it has been used. It never
 * stores your photos, videos, music or anything you make: those live in the
 * page's memory and are not fetched over the network.
 */
const CACHE = 'momento-app-v4';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];
/** Big, rarely changing files: keep them once fetched. */
const KEEP = /^\/(assets|models|ort|mediapipe|ffmpeg|icons)\//;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

/**
 * Drop an older cache but keep its models: they are large and never change.
 * Code is fetched again, because a kept copy also keeps its old headers, and
 * browsers refuse a worker whose headers don't match the page's.
 */
async function retire(name) {
  const [from, to] = await Promise.all([caches.open(name), caches.open(CACHE)]);
  for (const req of await from.keys()) {
    if (!new URL(req.url).pathname.startsWith('/models/')) continue;
    const res = await from.match(req);
    if (res) await to.put(req, res);
  }
  await caches.delete(name);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map(retire)))
      .then(() => self.clients.claim()),
  );
});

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
    // The page: fresh when online, the kept copy when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }
  if (KEEP.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          // Code comes straight from the site, so it is kept with its current headers.
          fetch(req, url.pathname.startsWith('/models/') ? {} : { cache: 'reload' }).then((res) => {
            if (res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
