// Service worker: offline shell (spec Milestone 6).
// Pages: network first, fall back to the last cached copy, then to /offline.
// Static assets: cache first.
const VERSION = "v2";
// The site may live under a sub-path (GitHub Pages); derive it from the registration scope.
const BASE = new URL(self.registration.scope).pathname; // e.g. "/outing-planner/"
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const PRECACHE = ["offline/", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"].map((p) => BASE + p);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, ASSETS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Same-origin GETs only. Weather requests go to Open-Meteo (another origin), so they are
  // never cached here; the app caches them itself for 2 hours.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(SHELL).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match(BASE + "offline/"))),
    );
    return;
  }

  if (url.pathname.startsWith(BASE + "_next/static/") || url.pathname.startsWith(BASE + "icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            if (res.ok) caches.open(ASSETS).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
  }
});
