/// <reference lib="webworker" />
export {};
declare const self: ServiceWorkerGlobalScope;
declare const CACHE_VERSION: string;
const key = "moonfort-" + CACHE_VERSION;
const files = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./manifest.webmanifest",
  "./192.png",
  "./512.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(key).then((cache) => cache.addAll(files)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("moonfort-") && k !== key)
            .map((k) => caches.delete(k)),
        ),
      ),
  );
});
self.addEventListener("fetch", (event) => {
  if (new URL(event.request.url).origin === self.location.origin) {
    event.respondWith(
      caches
        .open(key)
        .then((cache) => cache.match(event.request))
        .then((hit) => hit || fetch(event.request)),
    );
  }
});
