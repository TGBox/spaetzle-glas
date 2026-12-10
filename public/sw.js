// Bump the version whenever caching behaviour changes; old caches are deleted on activate.
const CACHE_NAME = "spaetzle-glas-v3";
const CORE_ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

/** Vite puts content hashes into the file names below assets/, so these never change. */
function isHashedAsset(url) {
  return url.pathname.includes("/assets/");
}

function putInCache(request, response) {
  if (response && response.status === 200) {
    const responseClone = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  // The update check must always see the live deployment, never a cached copy.
  if (requestUrl.pathname.endsWith("/version.json")) {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }

  if (isHashedAsset(requestUrl)) {
    // Cache first: a hashed file is never updated in place.
    event.respondWith(
      caches.match(event.request).then(
        (cached) => cached || fetch(event.request).then((res) => putInCache(event.request, res))
      )
    );
    return;
  }

  // Network first for the page, photos and media, so a new deployment shows up on the
  // next visit. The cache is only the fallback when she is offline. "no-cache" makes the
  // browser revalidate with the server instead of trusting GitHub Pages' 10-minute max-age.
  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((res) => putInCache(event.request, res))
      .catch(() =>
        caches
          .match(event.request, { ignoreSearch: true })
          .then((cached) => cached || Response.error())
      )
  );
});
