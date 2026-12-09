const CACHE_NAME = 'little-lift-v3';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/main.js',
  './js/data.js',
  './js/audio.js',
  './js/pwa.js',
  './assets/videos/manifest.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/rooms/featured/bear.jpg',
  './assets/rooms/featured/panda.jpg',
  './assets/rooms/featured/cat.jpg',
  './assets/rooms/featured/elephant.jpg',
  './assets/rooms/featured/dog.jpg',
  './assets/rooms/featured/squirrel.jpg',
  './assets/rooms/featured/bird.jpg',
  './assets/rooms/featured/duck.jpg',
  './assets/rooms/featured/fox.jpg',
  './assets/rooms/featured/rabbit.jpg',
  './assets/rooms/themes/theme-1.jpg',
  './assets/rooms/themes/theme-2.jpg',
  './assets/rooms/themes/theme-3.jpg',
  './assets/rooms/themes/theme-4.jpg',
  './assets/rooms/themes/theme-5.jpg',
  './assets/rooms/themes/theme-6.jpg',
  './assets/rooms/themes/theme-7.jpg',
  './assets/rooms/themes/theme-8.jpg',
  './assets/rooms/themes/theme-9.jpg',
  './assets/rooms/themes/theme-10.jpg',
  './assets/rooms/characters/bear.png',
  './assets/rooms/characters/rabbit.png',
  './assets/rooms/characters/frog.png',
  './assets/rooms/characters/fox.png',
  './assets/rooms/characters/panda.png',
  './assets/rooms/characters/duck.png',
];

function isAppShellOrManifest(pathname) {
  return (
    pathname.endsWith('/') ||
    pathname.endsWith('.html') ||
    pathname.endsWith('.css') ||
    pathname.endsWith('.js') ||
    pathname.endsWith('.json') ||
    pathname.endsWith('.webmanifest')
  );
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (isAppShellOrManifest(url.pathname)) {
    // Network-first for HTML/CSS/JS/manifests so PWA updates arrive immediately while still working offline
    event.respondWith(
      fetch(event.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for heavy static media (images, audio, videos)
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      }).catch(() => cached);
    })
  );
});
