const CACHE_NAME = 'little-lift-v11';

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
  './assets/rooms/featured/garage.jpg',
  './assets/rooms/featured/cave.jpg',
  './assets/rooms/featured/aquarium.jpg',
  './assets/rooms/themes/theme-basement.jpg',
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
  './fridge/',
  './fridge/index.html',
  './fridge/css/fridge.css',
  './fridge/js/data.js',
  './fridge/js/food-art.js',
  './fridge/js/audio.js',
  './fridge/js/stage-rig.js',
  './fridge/js/main.js',
  './fridge/assets/mouths/bear-upper.png',
  './fridge/assets/mouths/bear-closed.png',
  './fridge/assets/mouths/panda-upper.png',
  './fridge/assets/mouths/rabbit-upper.png',
  './fridge/assets/mouths/rabbit-closed.png',
  './fridge/assets/mouths/duck-upper.png',
  './fridge/assets/mouths/duck-closed.png',
  './fridge/assets/mouths/fox-upper.png',
  './fridge/assets/mouths/frog-upper.png',
  './fridge/assets/mouths/frog-closed.png',
  './fridge/assets/audio/names/apple.m4a',
  './fridge/assets/audio/names/banana.m4a',
  './fridge/assets/audio/names/strawberry.m4a',
  './fridge/assets/audio/names/milk.m4a',
  './fridge/assets/audio/names/cheese.m4a',
  './fridge/assets/audio/names/corn.m4a',
  './fridge/assets/audio/names/bamboo.m4a',
  './fridge/assets/audio/names/pear.m4a',
  './fridge/assets/audio/names/broccoli.m4a',
  './fridge/assets/audio/names/carrot.m4a',
  './fridge/assets/audio/names/juice.m4a',
  './fridge/assets/audio/names/blueberry.m4a',
  './fridge/assets/audio/orders/apple.m4a',
  './fridge/assets/audio/orders/banana.m4a',
  './fridge/assets/audio/orders/strawberry.m4a',
  './fridge/assets/audio/orders/milk.m4a',
  './fridge/assets/audio/orders/cheese.m4a',
  './fridge/assets/audio/orders/corn.m4a',
  './fridge/assets/audio/orders/bamboo.m4a',
  './fridge/assets/audio/orders/pear.m4a',
  './fridge/assets/audio/orders/broccoli.m4a',
  './fridge/assets/audio/orders/carrot.m4a',
  './fridge/assets/audio/orders/juice.m4a',
  './fridge/assets/audio/orders/blueberry.m4a',
  './fridge/assets/audio/responses/yum.m4a',
  './fridge/assets/audio/responses/thank-you.m4a',
  './fridge/assets/audio/responses/full.m4a',
  './fridge/assets/audio/colors/red.m4a',
  './fridge/assets/audio/colors/yellow.m4a',
  './fridge/assets/audio/colors/green.m4a',
  './fridge/assets/audio/colors/orange.m4a',
  './fridge/assets/audio/colors/blue.m4a',
];

function isAppShellOrManifest(pathname) {
  return (
    pathname.endsWith('/') ||
    pathname.endsWith('/fridge') ||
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

  // Round 3 Item 4: Normalize /fridge (without trailing slash) -> /fridge/ via 302 redirect so
  // relative asset URLs (./js/main.js, ./css/fridge.css) ALWAYS resolve under /fridge/ even offline!
  if (url.pathname === '/fridge' || url.pathname.endsWith('/fridge')) {
    const normalized = new URL(`${url.pathname}/${url.search}${url.hash}`, url.origin);
    event.respondWith(Response.redirect(normalized.href, 302));
    return;
  }

  if (isAppShellOrManifest(url.pathname)) {
    event.respondWith(
      fetch(event.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      }).catch(async () => {
        const direct = await caches.match(event.request, { ignoreSearch: true });
        if (direct) return direct;
        if (url.pathname.endsWith('/fridge/') || url.pathname.endsWith('/fridge')) {
          return caches.match('./fridge/index.html');
        }
        return caches.match('./index.html');
      })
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
