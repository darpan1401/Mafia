/// <reference lib="webworker" />
export {};
declare const self: ServiceWorkerGlobalScope;
declare const CACHE_VERSION: string;
const key = "mafia-" + CACHE_VERSION;
const files = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./manifest.webmanifest",
  "./192.png",
  "./512.png",
  "./maskable.png",
  "./apple-touch-icon.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(key)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith("moonfort-") || k.startsWith("mafia-")) &&
                k !== key,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const target = new URL(request.url);
  if (request.method !== "GET" || target.origin !== self.location.origin)
    return;
  // Links from messengers may include tracking parameters. Keep the room hash in the browser.
  if (request.mode === "navigate") target.search = "";
  event.respondWith(
    caches
      .open(key)
      .then((cache) => cache.match(target))
      .then((hit) => hit || fetch(request)),
  );
});
