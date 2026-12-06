import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self as sw } from '$app/service-worker';

const CACHE = `sabel-${version}`;
// Paths here are relative to the worker's own URL, so a base path keeps working.
const SHELL = './'; // the single page: any route serves the same index.html
const ASSETS = [SHELL, ...immutable.map((f) => f.path), ...assets.map((f) => f.path)];

// The build and static files are cached so the app works offline. A new worker installs in the
// background and waits: it only takes over when the page asks (SKIP_WAITING), never mid-edit.
sw.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await sw.clients.claim();
    })()
  );
});

sw.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void sw.skipWaiting();
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== sw.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Every route is the same single page.
      const hit = await cache.match(request.mode === 'navigate' ? SHELL : url.pathname);
      return hit ?? fetch(request);
    })()
  );
});
