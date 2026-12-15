/* Hearth service worker. Keeps Quick add and the offline page available without a connection.
   It never stores /api responses, form posts or signed-in pages. */
const VERSION = "hearth-v1";
const SHELL = ["/quick", "/offline"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const assets = new Set(["/icons/icon-192.png"]);
    for (const url of SHELL) {
      const res = await fetch(url, { cache: "reload" });
      if (!res.ok) continue;
      await cache.put(url, res.clone());
      const html = await res.text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)) assets.add(m[0]);
    }
    for (const a of [...assets]) {
      try {
        const r = await fetch(a);
        if (!r.ok) continue;
        await cache.put(a, r.clone());
        if (a.endsWith(".css")) for (const m of (await r.text()).matchAll(/url\(["']?(\/_next\/static\/[^"')]+)/g)) assets.add(m[1]);
      } catch { /* a missing asset only makes offline start slower */ }
    }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (url.pathname === "/quick" && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put("/quick", copy)); }
        return res;
      } catch {
        if (url.pathname === "/quick") { const hit = await caches.match("/quick"); if (hit) return hit; }
        return (await caches.match("/offline")) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
  }
});
