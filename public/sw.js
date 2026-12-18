const CACHE_VERSION = 'smartpoblacion-v1';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

const VALID_CACHES = [APP_SHELL_CACHE, STATIC_CACHE, RUNTIME_CACHE];

// Install: pre-cache app shell cleanly
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
    })
  );
  self.skipWaiting();
});

// Activate: remove stale versioned caches and claim open clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !VALID_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Helper: identify static asset requests
function isStaticAsset(url) {
  return /\.(?:js|mjs|css|svg|png|jpg|jpeg|webp|ico|woff2?|json)$/i.test(
    url.pathname
  );
}

// Fetch routing:
// 1. Navigation requests -> network-first with cached index.html fallback
// 2. Same-origin static assets (JS/CSS/images/icons/manifest) -> cache-first
// 3. External resources (Google Fonts, Leaflet/OSM tiles, CDNs) -> network-first with cache fallback
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;

  // Skip Vite dev HMR / internal websocket requests
  if (url.pathname.startsWith('/@') || url.pathname.includes('__vite')) {
    return;
  }

  // 1. HTML Navigation requests (SPA offline fallback)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_SHELL_CACHE).then((cache) => {
              cache.put('/index.html', copy);
            });
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match('/index.html')) ||
            (await caches.match('/'));
          return (
            cached ||
            new Response('Offline — SmartPoblacion AI shell not cached yet.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        })
    );
    return;
  }

  // 2. Same-origin static assets -> Cache-First with background refresh
  if (url.origin === self.location.origin && isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached =
          (await cache.match(request)) ||
          (await caches.match(request));

        if (cached) {
          // Silently update cached copy when online
          fetch(request)
            .then((networkRes) => {
              if (networkRes && networkRes.ok) {
                cache.put(request, networkRes.clone());
              }
            })
            .catch(() => undefined);
          return cached;
        }

        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  // 3. External resources (fonts, map tiles, scripts) -> Network-First with cache fallback
  if (url.origin !== self.location.origin) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })
    );
  }
});

// Listen for skipWaiting message from the app
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
