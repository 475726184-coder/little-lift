const CACHE_NAME = 'little-lift-v4';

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

// Serve cached binary media with proper 206 Partial Content for iOS/iPadOS Safari <video> Range requests
async function respondWithRangeSupport(request, cached) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) return cached;
  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  if (!match) return cached;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (start >= total || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }
  const slice = buf.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(slice.byteLength),
    },
  });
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

  // Video & binary media: Range-safe cache lookup using URL key (ignoring Range header during cache match)
  const isRange = event.request.headers.has('range');
  const cacheKey = new Request(event.request.url, { method: 'GET' });

  event.respondWith(
    caches.match(cacheKey).then(cached => {
      if (cached) {
        return isRange ? respondWithRangeSupport(event.request, cached) : cached;
      }
      return fetch(event.request).then(res => {
        // Cache complete 200 responses (not partial 206 chunks)
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, clone));
        }
        return res;
      }).catch(() => cached);
    })
  );
});
