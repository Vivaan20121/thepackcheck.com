/* PackCheck service worker – makes the site installable and usable offline.
   • App files: served from the cache instantly, refreshed in the background.
   • Map data, libraries, fonts: cached the first time they load.
   • Weather / alerts: always fetched fresh; if you're offline, the last saved copy is used. */
const VERSION = "packcheck-v3";
const APP = [
  "./",
  "./index.html",
  "./destination.html",
  "./styleindex.css",
  "./globe.js",
  "./destination.js",
  "./manifest.json",
  "./icon.png",
];
const LIBS = [
  "https://cdn.jsdelivr.net/npm/d3@7",
  "https://cdn.jsdelivr.net/npm/topojson-client@3",
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json",
];
const LIVE = /open-meteo\.com|gdacs\.org|nominatim\.openstreetmap\.org|currency-api|er-api\.com/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then(async (cache) => {
      await cache.addAll(APP);
      // Libraries are nice-to-have offline; don't fail the install if one is slow
      await Promise.all(LIBS.map((url) => cache.add(url).catch(() => {})));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Live data: network first, fall back to the last copy when offline
  if (LIVE.test(req.url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone(); // copy before the page reads the body
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error()))
    );
    return;
  }

  // Everything else: cache first, update in the background.
  // ignoreSearch lets destination.html?name=… use the cached page.
  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok || res.type === "opaque") {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit || (req.mode === "navigate" ? caches.match("./index.html") : Response.error()));
      return hit || fresh;
    })
  );
});
