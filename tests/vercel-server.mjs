// Lokaler Testserver für dist-web/ – so nah an Vercel wie lokal möglich (Vorbild: Projekt dusberger-com):
//  1. vercel.json wird mit @vercel/routing-utils – derselben Bibliothek, mit der Vercel die Datei
//     übersetzt – in Routen umgewandelt und auf jede Anfrage angewandt (Header, ggf. Weiterleitungen).
//  2. Danach Dateisystem: „/“ → index.html, vorhandene Datei → 200, sonst 404.
// Keine Middleware (das Tool ist öffentlich, es gibt keine).
// Nicht nachgebildet (nur auf Vercel prüfbar): CDN-Cache, Komprimierung, HTTPS-Weiterleitung,
// Vercels eigene Content-Type-Zuordnung, Vercels 404-Seite.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, relative } from "node:path";
import routingUtils from "@vercel/routing-utils";
import { PROJEKT } from "./hilfen.mjs";

export const WEB = join(PROJEKT, "dist-web");
export const VERCEL_JSON = JSON.parse(readFileSync(join(PROJEKT, "vercel.json"), "utf8"));

// Content-Type setzt auf Vercel die Plattform selbst (nicht vercel.json). Hier dieselben Typen,
// die ein Browser akzeptiert – siehe BERICHT.md, „MIME-Typen“.
const TYPEN = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

/** Routen wie auf Vercel aus vercel.json. */
export function routenAusVercelJson(cfg = VERCEL_JSON) {
  const { routes, error } = routingUtils.getTransformedRoutes({
    cleanUrls: cfg.cleanUrls, trailingSlash: cfg.trailingSlash, headers: cfg.headers, redirects: cfg.redirects, rewrites: cfg.rewrites,
  });
  if (error) throw new Error(`vercel.json ungültig: ${error.message}`);
  return routes.map((r) => ({ ...r, regex: new RegExp(r.src) }));
}

/** Wendet die Routen auf einen Pfad an → { weiterleitung?, status?, header } (Header-Namen klein). */
export function routenAnwenden(routen, pfad) {
  const header = {};
  for (const r of routen) {
    if (r.handle) break;
    const m = r.regex.exec(pfad);
    if (!m) continue;
    if (r.status && r.headers?.Location) {
      const ziel = r.headers.Location.replace(/\$(\d+)/g, (_, n) => m[Number(n)] ?? "");
      return { status: r.status, weiterleitung: ziel, header };
    }
    if (r.headers) for (const [k, v] of Object.entries(r.headers)) header[k.toLowerCase()] = v;
    if (!r.continue) break;
  }
  return { header };
}

/**
 * Startet den Server. Zusätzlich für die Tests:
 *  - gesperrt: „Server weg“ (Verbindung wird sofort getrennt) für den Offline-Test
 *  - neueVersion: sw.js mit anderer Versionskennung ausliefern (Update-Test)
 * protokoll enthält jede Anfrage als { pfad, status }.
 */
export function serverStarten() {
  const routen = routenAusVercelJson();
  const protokoll = [];
  const s = {
    routen, protokoll,
    gesperrt: false,
    neueVersion: null,
    url: "",
    schliessen: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  };
  const server = createServer((req, res) => {
    const pfad = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (s.gesperrt) { protokoll.push({ pfad, status: 0 }); req.socket.destroy(); return; }
    const senden = (status, header, body) => {
      protokoll.push({ pfad, status });
      res.writeHead(status, header);
      res.end(req.method === "HEAD" ? undefined : body);
    };
    const r = routenAnwenden(routen, pfad);
    if (r.weiterleitung) return senden(r.status, { ...r.header, Location: r.weiterleitung }, "");
    const nichtGefunden = () => senden(404, { ...r.header, "Content-Type": "text/plain; charset=utf-8" }, "Not Found");
    const datei = normalize(join(WEB, pfad.endsWith("/") ? pfad + "index.html" : pfad));
    if (relative(WEB, datei).startsWith("..") || !existsSync(datei) || !statSync(datei).isFile()) return nichtGefunden();
    let inhalt = readFileSync(datei);
    if (pfad === "/sw.js" && s.neueVersion) inhalt = inhalt.toString("utf8").replace(/const VERSION = "[^"]*";/, `const VERSION = "${s.neueVersion}";`);
    senden(200, { ...r.header, "Content-Type": TYPEN[extname(datei)] ?? "application/octet-stream" }, inhalt);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => { s.url = `http://127.0.0.1:${server.address().port}`; ok(s); }));
}
