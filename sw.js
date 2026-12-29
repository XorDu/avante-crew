const CACHE_NAME = 'avante-crew-v11';
const STATIC_ASSETS = [
  './',
  './manifest.json',
  './assets/brand/avante-logo.svg',
  './assets/brand/avante-logo-dark.svg',
  './assets/brand/avante-ship-mark.svg',
  './assets/media/ocean-deep-tile.jpg',
  './assets/media/vessel-full-top.png',
  './assets/media/bow-surf-collar.png',
  './assets/media/foam-spray-atlas.png',
  './assets/media/ship-horn.mp3',
  './assets/media/avante-logo-intro.svg',
  './assets/media/avante-real-1.jpg',
  './assets/media/avante-real-2.jpg',
  './assets/fonts/ibm-plex-mono-400-latin-ext.woff2',
  './assets/fonts/ibm-plex-mono-400-latin.woff2',
  './assets/fonts/ibm-plex-mono-500-latin-ext.woff2',
  './assets/fonts/ibm-plex-mono-500-latin.woff2',
  './assets/fonts/ibm-plex-mono-600-latin-ext.woff2',
  './assets/fonts/ibm-plex-mono-600-latin.woff2',
  './assets/fonts/instrument-serif-400-italic-latin-ext.woff2',
  './assets/fonts/instrument-serif-400-italic-latin.woff2',
  './assets/fonts/instrument-serif-400-latin-ext.woff2',
  './assets/fonts/instrument-serif-400-latin.woff2',
  './assets/fonts/inter-400-latin-ext.woff2',
  './assets/fonts/inter-400-latin.woff2',
  './assets/fonts/inter-500-latin-ext.woff2',
  './assets/fonts/inter-500-latin.woff2',
  './assets/fonts/inter-600-latin-ext.woff2',
  './assets/fonts/inter-600-latin.woff2',
  './assets/fonts/inter-700-latin-ext.woff2',
  './assets/fonts/inter-700-latin.woff2',
  './css/fonts.css',
  './css/tokens.css',
  './css/base.css',
  './css/nautical-fx.css',
  './css/layout.css',
  './css/components.css',
  './css/mobile.css',
  './js/intro-boot.js',
  './js/config.js',
  './js/i18n.js',
  './js/api.js',
  './js/localApi.js',
  './js/localPdf.js',
  './js/state.js',
  './js/nautical-scene.js',
  './js/intro/oceanRenderer.js',
  './js/intro/vesselPhysics.js',
  './js/intro/nauticalAudio.js',
  './js/app.js',
  './js/components/gauge.js',
  './js/components/modal.js',
  './js/components/toast.js',
  './js/modules/authView.js',
  './js/modules/registerView.js',
  './js/modules/dashboardView.js',
  './js/modules/castNetView.js',
  './js/modules/pipelineView.js',
  './js/modules/fleetView.js',
  './js/modules/matrixView.js',
  './js/modules/crewPortalView.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(STATIC_ASSETS.map((url) => cache.add(url)))
    ).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticHost = self.location.hostname.endsWith('github.io');
  if (!isStaticHost && url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(JSON.stringify({ ok: false, error: 'Offline — conexión marítima interrumpida' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(request).then((cached) => cached || (request.mode === 'navigate' ? caches.match('./') : undefined)))
  );
});
