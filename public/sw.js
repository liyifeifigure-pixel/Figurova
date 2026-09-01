// Figurova PWA Service Worker — 缓存核心资源，支持离线
const CACHE = "figurova-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll([
        "/",
        "/index.html",
        "/favicon.png",
        "/icon-192.png",
        "/icon-512.png",
      ])
    )
  );
});

self.addEventListener("fetch", (e) => {
  e.respondWith(
    caches.match(e.request).then((r) => r || fetch(e.request))
  );
});
