/* COURT KINGZ offline fallback. Never store any network HTML or API response. */
const CACHE_PREFIX = "bla-app-shell-";
const CACHE_NAME = CACHE_PREFIX + "v4";
const STATIC_BUNDLE = /^\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css)$/i;
const STATIC_ICON = /^\/icons\/[A-Za-z0-9._-]+\.(?:png|svg|ico|webp)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function offlineNavigation(pathname) {
  const game = /^\/game(?:\/|$)/.test(pathname);
  const title = game ? "COURT KINGZ game is offline" : "COURT KINGZ is offline";
  const detail = game ? "Reconnect and retry to load this game." : "Reconnect and retry to load the member site.";
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title></head><body><main><h1>' + title + '</h1><p>' + detail + '</p></main></body></html>', {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function cacheableAsset(response, pathname) {
  if (!response.ok || response.redirected || /\b(?:private|no-store|no-cache)\b/i.test(response.headers.get("Cache-Control") || "")) return false;
  const type = (response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (STATIC_ICON.test(pathname)) return type.startsWith("image/");
  return pathname.toLowerCase().endsWith(".css") ? type === "text/css" : /^(?:text|application)\/(?:java|ecma)script$/.test(type);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname === "/api") return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => offlineNavigation(url.pathname)));
    return;
  }

  if (STATIC_BUNDLE.test(url.pathname) || STATIC_ICON.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME).catch(() => null);
      const cached = await cache?.match(request).catch(() => null);
      if (cached) return cached;
      const response = await fetch(request);
      if (cache && cacheableAsset(response, url.pathname)) {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })());
  }
});
