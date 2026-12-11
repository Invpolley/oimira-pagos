// SW resiliente (PROTOCOLO PWA RESILIENTE, 2026-09-13). Network-first: guarda la cáscara para abrir sin internet
// y NUNCA guarda ni muestra un 502/503/504 del hosting si hay copia buena. Datos (Supabase) nunca pasan por caché.
const CACHE = "pagos-v15";
const PREFIJO = "pagos"; // solo se borran cachés viejas de ESTA app (en GitHub Pages varias apps comparten origen)
const ASSETS = [
  "./",
  "./index.html",
  "./app.js?v=2026-12-11.1",
  "./config.js?v=2026-12-11.1",
  "./fecha-dmy.js?v=1",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(ASSETS.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIJO) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname.endsWith("supabase.co")) return;
  if (url.searchParams.has("ping")) return; // chequeo de salud: debe llegar crudo al servidor
  const mismoOrigen = url.origin === self.location.origin;
  const buscarCopia = () => caches.match(e.request).then((hit) => hit || (mismoOrigen ? caches.match(e.request, { ignoreSearch: true }) : null));
  e.respondWith(
    // GitHub Pages manda max-age=600: pedir SIEMPRE revalidando para que una versión nueva llegue al instante
    fetch(mismoOrigen ? new Request(e.request, { cache: "no-cache" }) : e.request)
      .then((r) => {
        const buena = r.ok || r.type === "opaque"; // 200-299 u opaca (CDN). Un 5xx/403 del hosting NO es buena.
        if (buena) { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); return r; }
        return buscarCopia().then((hit) =>
          hit || (e.request.mode === "navigate" ? caches.match("./index.html") : null) || r);
      })
      .catch(() => buscarCopia().then((r) => r || (e.request.mode === "navigate" ? caches.match("./index.html") : null) || new Response("", { status: 503 })))
  );
});
