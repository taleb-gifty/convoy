// Convoy service worker: keeps the check-in pages usable without a connection.
// Data changes are queued in IndexedDB by the page itself, not here.
const VERSION = "convoy-v3";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (!key.startsWith(VERSION)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function cacheAssetsFromHtml(html) {
  const urls = new Set();
  for (const m of html.matchAll(/["'(](\/_next\/static\/[^"'()\s\\]+)/g)) urls.add(m[1]);
  const cache = await caches.open(ASSETS);
  await Promise.all(
    [...urls].map(async (u) => {
      if (!(await cache.match(u))) {
        try {
          const r = await fetch(u);
          if (r.ok) await cache.put(u, r);
        } catch {}
      }
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Build assets are content-hashed: cache first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  // Check-in pages (full page loads): network first, cached copy when offline.
  const isPage = req.mode === "navigate" || req.headers.get("x-convoy-prefetch") === "1";
  if (isPage && url.pathname.startsWith("/checkin")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        const key = url.origin + url.pathname;
        try {
          const res = await fetch(req.mode === "navigate" ? req : new Request(key, { credentials: "same-origin" }));
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            cache.put(key, copy.clone());
            event.waitUntil(copy.text().then(cacheAssetsFromHtml));
          }
          return res;
        } catch {
          const hit = await cache.match(key);
          if (hit) return hit;
          return new Response(
            "<!doctype html><meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:2rem'><h1>Offline</h1><p>This page wasn't saved on this device. Open it once while online.</p>",
            { headers: { "Content-Type": "text/html" }, status: 503 },
          );
        }
      })(),
    );
  }
});
