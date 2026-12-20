// Service Worker der Web-Variante (Vorlage; vite.config.ts setzt beim Build Version und Dateiliste ein).
//
// - Cacht NUR die eigenen Dateien aus dist-web (keine fremden Anfragen, keine PDFs).
// - Offline: Seite und alle Programmteile kommen aus dem Cache.
// - Update: Eine neue Version wird im Hintergrund vollständig geladen und wird aktiv,
//   sobald das Tool das nächste Mal geöffnet wird (alle Tabs/Fenster geschlossen).
//   Kein skipWaiting – eine laufende Sitzung wechselt nie mitten in der Arbeit die Version.
const VERSION = self.__VERSION__;
const DATEIEN = self.__DATEIEN__;
const CACHE = "pdf-zu-bild-" + VERSION;
const BASIS = new URL("./", self.location.href).href; // https://pdf.dusberger.com/

self.addEventListener("install", (ev) => {
  ev.waitUntil(
    caches.open(CACHE).then((c) =>
      // cache: "reload" – an jedem HTTP-Cache vorbei direkt vom Server laden
      c.addAll(DATEIEN.map((d) => new Request(BASIS + d, { cache: "reload" }))),
    ),
  );
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches
      .keys()
      .then((namen) =>
        Promise.all(namen.filter((n) => n.startsWith("pdf-zu-bild-") && n !== CACHE).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET" || !req.url.startsWith(BASIS)) return; // fremde Anfragen nicht anfassen
  const url = new URL(req.url);
  url.search = "";
  url.hash = "";
  // Seitenaufrufe (/ oder /index.html) → gecachte index.html
  const schluessel = req.mode === "navigate" || url.href === BASIS ? BASIS + "index.html" : url.href;
  ev.respondWith(
    caches.open(CACHE).then((c) => c.match(schluessel).then((treffer) => treffer || fetch(req))),
  );
});
