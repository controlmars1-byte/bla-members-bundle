/* Black Label Ai app shell cache. API responses and user data are never cached. */
const CACHE_PREFIX = "bla-app-shell-";
const CACHE_NAME = CACHE_PREFIX + "v10";
const SHELL = ["/landing.css", "/landing.js", "/challenge-center.html", "/leaderboard.html", "/ck-leaders-board.js", "/ck-leaders-board.css", "/vendor/three.module.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname === "/api" || url.pathname.startsWith("/.netlify/functions/api")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          const path = url.pathname.replace(/\/+$/, "") || "/";
          const landing = path === "/" || path === "/home" || path === "/landing" || path === "/landing.html" || path === "/sign-in" || path === "/signup" || path === "/login";
          const cacheable = !response.redirected && !/private|no-store/i.test(response.headers.get("cache-control")||"") && new URL(response.url).pathname===url.pathname;
          const challenge = path === "/challenge-center";
          const leaders = path === "/leaderboard" || path === "/leaders";
          const key = landing ? "/landing.html" : challenge ? "/challenge-center.html" : leaders ? "/leaderboard.html" : "";
          if (key && cacheable) caches.open(CACHE_NAME).then((cache) => cache.put(key, copy));
        }
        return response;
      }).catch(async () => {
        const path = url.pathname.replace(/\/+$/, "") || "/";
        if (path === "/" || path === "/home" || path === "/landing" || path === "/landing.html" || path === "/sign-in" || path === "/signup" || path === "/login") {
          return (await caches.match("/landing.html")) || Response.error();
        }
        if (path === "/challenge-center") {
          return (await caches.match("/challenge-center.html")) || Response.error();
        }
        if (path === "/leaderboard" || path === "/leaders") {
          return (await caches.match("/leaderboard.html")) || Response.error();
        }
        return Response.error();
      })
    );
    return;
  }

  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|css)$/i.test(url.pathname) || /\/icons\//.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok && !/private|no-store/i.test(response.headers.get("cache-control")||"")) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});
