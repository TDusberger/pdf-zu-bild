// Service Worker der Web-Variante (Vorlage; vite.config.ts setzt beim Build Version und Dateiliste ein).
//
// - Cacht NUR die eigenen Dateien aus dist-web (keine fremden Anfragen, keine PDFs).
// - Offline: Seite und alle Programmteile kommen aus dem Cache.
// - Erkennung und Wortlisten für die Vorschläge beim Schwärzen sowie Lizenztexte (NACHLADEN) kommen erst
//   beim ersten Gebrauch in den Cache. Bei einem Update wandern unveränderte Dateien mit.
// - Update: Eine neue Version wird im Hintergrund vollständig geladen und wird aktiv,
//   sobald das Tool das nächste Mal geöffnet wird (alle Tabs/Fenster geschlossen).
//   Kein skipWaiting – eine laufende Sitzung wechselt nie mitten in der Arbeit die Version.
const VERSION = self.__VERSION__;
const DATEIEN = self.__DATEIEN__;
const NACHLADEN = self.__NACHLADEN__;
const CACHE = "pdf-zu-bild-" + VERSION;
const BASIS = new URL("./", self.location.href).href; // https://pdf.dusberger.com/

self.addEventListener("install", (ev) => {
  ev.waitUntil(
    caches.open(CACHE).then((c) =>
      // cache: "reload" – an jedem HTTP-Cache vorbei direkt vom Server laden
      c.addAll(DATEIEN.map((d) => new Request(BASIS + d, { cache: "reload" }))).then(() =>
        // Schon einmal gebrauchte Wortlisten übernehmen (Inhalts-Hash im Namen: gleicher Name = gleicher Inhalt)
        Promise.all(
          NACHLADEN.filter((d) => d.startsWith("assets/")).map((d) =>
            caches.match(BASIS + d).then((alt) => alt && c.put(BASIS + d, alt)),
          ),
        ),
      ),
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
  if (NACHLADEN.includes(url.href.slice(BASIS.length))) {
    ev.respondWith(
      caches.open(CACHE).then(async (c) => {
        const treffer = await c.match(url.href);
        if (treffer) return treffer;
        const antwort = await fetch(req);
        if (antwort.ok) ev.waitUntil(c.put(url.href, antwort.clone()));
        return antwort;
      }),
    );
    return;
  }
  // Seitenaufrufe (/ oder /index.html) → gecachte index.html
  const schluessel = req.mode === "navigate" || url.href === BASIS ? BASIS + "index.html" : url.href;
  ev.respondWith(
    caches.open(CACHE).then((c) => c.match(schluessel).then((treffer) => treffer || fetch(req))),
  );
});
