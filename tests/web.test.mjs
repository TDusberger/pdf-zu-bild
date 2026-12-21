// Web-Variante (dist-web/) über einen lokalen HTTP-Server, der dist-web unter „/“ ausliefert – wie
// später auf Vercel (https://pdf.dusberger.com/). Die Header (CSP usw.) kommen aus vercel.json und
// werden mit @vercel/routing-utils angewandt (tests/vercel-server.mjs), damit CSP-Verstöße hier
// auffallen (→ Fehlschlag). Headless Edge, keine sichtbaren Fenster, Ordnerdialog nur als Attrappe (OPFS).
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { browserStarten, fixturesErzeugen, gruppe, PROJEKT, pngGroesse } from "./hilfen.mjs";
import { routenAnwenden, routenAusVercelJson, serverStarten, VERCEL_JSON, WEB } from "./vercel-server.mjs";
import { pruefsummePruefen } from "../src/gemeinsam/kopf/pruefsumme.mjs";
import { interneBegriffeZaehlen, quelltexteDurchsuchen } from "../scripts/interne-begriffe.mjs";

export { WEB };
const BASIS = "/";
// Prüfseite zum Auslesen der Zwischenablage: eigener Server (andere Origin), damit sie OHNE die Header
// aus vercel.json und außerhalb des Service Workers (Scope „/“) läuft. Die App selbst darf nicht lesen.
const PRUEFSEITE = "/__test-zwischenablage";
function pruefserverStarten() {
  const srv = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end('<!doctype html><link rel="icon" href="data:,"><title>Prüfseite</title>');
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok({
    url: `http://127.0.0.1:${srv.address().port}`,
    schliessen: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }),
  })));
}
// CSP unverändert gegenüber der bisherigen .htaccess (Strato-Fassung)
const CSP_BISHER =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; " +
  "worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";
const IMPRESSUM = "https://www.dusberger.com/impressum/";
const DATENSCHUTZ = "https://www.dusberger.com/datenschutz/";

function alleDateien(o, liste = []) {
  for (const e of readdirSync(o, { withFileTypes: true })) {
    const p = join(o, e.name);
    if (e.isDirectory()) alleDateien(p, liste); else liste.push(p);
  }
  return liste;
}

// Fremde Anfragen: nur http(s) zählt – edge://… (Download-Oberfläche des Browsers) und blob:/data: sind lokal.

/** CSP-Verstöße sammeln: Ereignis im Dokument + Konsolenmeldungen (auch aus dem Worker). */
async function cspUeberwachen(ctx, p) {
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const konsole = [], fehler = [];
  p.on("console", (m) => { if (/content.security.policy|refused to/i.test(m.text())) konsole.push(m.text()); });
  p.on("pageerror", (e) => fehler.push(e.message));
  return {
    async verstoesse() {
      const ereignisse = await p.evaluate(() => window.__csp ?? []).catch(() => []);
      return [...ereignisse, ...konsole];
    },
    fehler,
  };
}

/** PDF mit einem eingebetteten JPEG-Foto (Farbverlauf), per Edge-Druck erzeugt. */
async function fotoPdfErzeugen(browser) {
  const ziel = join(PROJEKT, "tests", ".tmp", "fixtures", "foto.pdf");
  if (existsSync(ziel)) return ziel;
  const p = await browser.newPage();
  await p.setContent("<canvas id=c width=600 height=400></canvas><img id=i>");
  await p.evaluate(() => new Promise((fertig) => {
    const c = document.getElementById("c"), x = c.getContext("2d");
    const v = x.createLinearGradient(0, 0, 600, 400);
    v.addColorStop(0, "#d0302a"); v.addColorStop(1, "#2050d0");
    x.fillStyle = v; x.fillRect(0, 0, 600, 400);
    for (let k = 0; k < 400; k++) { x.fillStyle = `hsl(${k % 360} 70% 50%)`; x.fillRect((k * 37) % 600, (k * 53) % 400, 9, 9); }
    const img = document.getElementById("i");
    img.onload = fertig;
    img.src = c.toDataURL("image/jpeg", 0.85);
    c.remove();
  }));
  writeFileSync(ziel, await p.pdf({ format: "A4", printBackground: true }));
  await p.close();
  return ziel;
}

/**
 * Läuft im Browser: berechnete Farben aller Elemente (Vergleich helles/dunkles Schema). Elemente der
 * Menüs der Kopfleiste (Aufklapp- und Vollbild-Menü, in beiden Schemata bewusst dunkel) sind mit
 * „menue:“ markiert, damit „unterscheiden sich deutlich“ nur über die Seite selbst zählt.
 */
function alleFarben() {
  return [...document.querySelectorAll("body, body *")].map((e) => {
    const cs = getComputedStyle(e);
    return `${e.closest("#werkzeuge-menue, #vollmenue") ? "menue:" : ""}${cs.color}|${cs.backgroundColor}|${cs.borderTopColor}|${cs.outlineColor}`;
  });
}

/**
 * Läuft im Browser: alle sichtbaren Texte, deren Kontrast zum tatsächlichen Hintergrund unter 4,5:1
 * liegt (große Schrift ab 24 px bzw. 18,66 px fett: 3:1). Deaktivierte Bedienelemente sind ausgenommen
 * (WCAG 1.4.3). Halbtransparente Flächen und opacity werden eingerechnet.
 */
function kontrastMaengel() {
  const rgba = (s) => {
    const m = (s.match(/[\d.]+/g) ?? []).map(Number);
    return m.length < 3 ? [0, 0, 0, 0] : [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  };
  const ueber = (o, u) => {
    const a = o[3] + u[3] * (1 - o[3]);
    return a ? [0, 1, 2].map((i) => (o[i] * o[3] + u[i] * u[3] * (1 - o[3])) / a).concat(a) : [0, 0, 0, 0];
  };
  const lum = (c) => {
    const k = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
  };
  const hintergrund = (e) => {
    const schichten = [];
    for (let x = e; x; x = x.parentElement) {
      const b = rgba(getComputedStyle(x).backgroundColor);
      if (b[3] > 0) { schichten.push(b); if (b[3] >= 1) break; }
    }
    let c = schichten.length && schichten.at(-1)[3] >= 1 ? schichten.pop() : [255, 255, 255, 1];
    while (schichten.length) c = ueber(schichten.pop(), c);
    return c;
  };
  const maengel = [];
  let minimum = Infinity, anzahl = 0;
  for (const e of document.querySelectorAll("body *")) {
    if (!["SCRIPT", "STYLE", "OPTION", "CANVAS", "svg"].every((t) => e.tagName !== t)) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!e.checkVisibility({ opacityProperty: false, visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (e.closest(":disabled, [aria-disabled=true]")) continue;
    const cs = getComputedStyle(e);
    let deckkraft = 1;
    for (let x = e; x; x = x.parentElement) deckkraft *= Number(getComputedStyle(x).opacity);
    const t = rgba(cs.color);
    const hg = hintergrund(e);
    const text = ueber([t[0], t[1], t[2], t[3] * deckkraft], hg);
    const [a, b] = [lum(text), lum(hg)].sort((x, y) => y - x);
    const wert = (a + 0.05) / (b + 0.05);
    const gross = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    anzahl++;
    minimum = Math.min(minimum, wert);
    if (wert < (gross ? 3 : 4.5)) {
      const name = e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : ""}`;
      maengel.push(`${name} „${e.textContent.trim().slice(0, 30)}“ ${wert.toFixed(2)}:1`);
    }
  }
  return { maengel, minimum: Math.round(minimum * 100) / 100, anzahl };
}

/** Läuft im Browser: sichtbare Elemente mit heller, deckender Fläche (im dunklen Schema nur erlaubte Ausnahmen). */
function helleFlaechen() {
  const erlaubt = "canvas, .knopf.primaer, .tab.aktiv, .dk-schalter__knopf[aria-pressed=true], .dk-marke__zeichen, .dk-pill--werkzeuge[aria-expanded=true], .dk-menueknopf, .dk-vollmenue__zu";
  return [...document.querySelectorAll("body, body *")].filter((e) => {
    if (e.closest(erlaubt) || !e.checkVisibility()) return false;
    const m = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    if (m.length < 3 || (m.length > 3 && m[3] < 1)) return false;
    const k = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2] > 0.4;
  }).map((e) => (e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/).join(".")}`));
}

export async function ausfuehren() {
  const g = gruppe("Web-Variante (localhost, dist-web unter /, Header aus vercel.json)");
  if (!existsSync(join(WEB, "index.html"))) {
    g.pruefe("dist-web vorhanden (npm run build:web)", false);
    return g;
  }
  const { test } = await fixturesErzeugen();
  const pdfBytes = [...readFileSync(test)];

  // ---------- Statisch ----------
  g.abschnitt("Inhalt von dist-web");
  const alle = alleDateien(WEB);
  const textdateien = alle.filter((d) => /\.(html|js|css|webmanifest|svg|json|txt)$/.test(d) || d.endsWith(".htaccess"));
  // Ausnahme wie in check-build-web.mjs: Wortlisten enthalten allgemeine Orts- und Einrichtungswörter
  const intern = textdateien.filter((d) => !relative(WEB, d).replaceAll("\\", "/").startsWith("assets/erkennung/") && interneBegriffeZaehlen(readFileSync(d, "utf8")) > 0);
  g.pruefe("Keine internen Begriffe (Sperrliste scripts/interne-begriffe.mjs) in dist-web", intern.length === 0, intern.map((d) => relative(WEB, d)).join(", "));
  const internQuelle = quelltexteDurchsuchen(PROJEKT);
  g.pruefe("Keine internen Begriffe in den Quelltexten des Projekts (ohne node_modules, dist, dist-web, tests/.tmp)", internQuelle.length === 0, internQuelle.join(", "));
  const htaccess = [join(PROJEKT, "web", "public", ".htaccess"), ...alle.filter((d) => d.endsWith(".htaccess"))].filter(existsSync);
  g.pruefe("Keine .htaccess mehr (web/public und dist-web)", htaccess.length === 0, htaccess.map((d) => relative(PROJEKT, d)).join(", "));
  const manifest = JSON.parse(readFileSync(join(WEB, "manifest.webmanifest"), "utf8"));
  g.pruefe("Manifest: start_url und scope „/“", manifest.start_url === "/" && manifest.scope === "/" && manifest.id === "/", JSON.stringify(manifest.scope));

  g.abschnitt("vercel.json: Build-Einstellungen und Header (über @vercel/routing-utils übersetzt)");
  const paket = JSON.parse(readFileSync(join(PROJEKT, "package.json"), "utf8"));
  g.pruefe("framework null, buildCommand „npm run build:web“, outputDirectory „dist-web“, engines.node 24.x",
    VERCEL_JSON.framework === null && VERCEL_JSON.buildCommand === "npm run build:web" && VERCEL_JSON.outputDirectory === "dist-web" &&
      paket.engines?.node === "24.x");
  g.pruefe("Öffentlich: keine Middleware, keine Funktionen, keine Weiterleitungen/Rewrites",
    !["middleware.ts", "middleware.js", "api"].some((d) => existsSync(join(PROJEKT, d))) && !VERCEL_JSON.redirects && !VERCEL_JSON.rewrites &&
      !VERCEL_JSON.functions && !VERCEL_JSON.routes);
  const routen = routenAusVercelJson();
  const h = routenAnwenden(routen, "/").header;
  g.pruefe("CSP genau wie bisher (ohne 'unsafe-*', ohne fremde Quellen)",
    h["content-security-policy"] === CSP_BISHER && !/unsafe|https?:|\*|data:|blob:/.test(h["content-security-policy"]), h["content-security-policy"]);
  const pp = h["permissions-policy"] ?? "";
  g.pruefe("nosniff, no-referrer, Permissions-Policy (Kamera usw. aus, clipboard-read=(), clipboard-write=(self))",
    h["x-content-type-options"] === "nosniff" && h["referrer-policy"] === "no-referrer" &&
      ["camera=()", "microphone=()", "geolocation=()", "payment=()", "usb=()", "clipboard-read=()", "clipboard-write=(self)"].every((f) => pp.split(", ").includes(f)), pp);
  g.pruefe("COOP same-origin, neu: X-Frame-Options DENY und HSTS 1 Jahr",
    h["cross-origin-opener-policy"] === "same-origin" && h["x-frame-options"] === "DENY" && h["strict-transport-security"] === "max-age=31536000");
  const pfade = ["/", ...alle.map((d) => "/" + relative(WEB, d).replaceAll("\\", "/"))];
  const ohneHeader = pfade.filter((p) => JSON.stringify(routenAnwenden(routen, p).header["content-security-policy"]) !== JSON.stringify(CSP_BISHER));
  g.pruefe(`Alle ${pfade.length} Adressen (/ und jede Datei) bekommen die Sicherheits-Header`, ohneHeader.length === 0, ohneHeader.join(", "));
  const cache = (p) => routenAnwenden(routen, p).header["cache-control"];
  const swListe = JSON.parse(/const DATEIEN = (\[.*?\]);/.exec(readFileSync(join(WEB, "sw.js"), "utf8"))[1]);
  const assets = pfade.filter((p) => p.startsWith("/assets/"));
  const ikonen = ["/icon.svg", "/icon-192.png", "/icon-512.png", "/manifest.webmanifest"];
  g.pruefe("Cache: /, /index.html, /sw.js, /farbschema.js no-cache", ["/", "/index.html", "/sw.js", "/farbschema.js"].every((p) => cache(p) === "no-cache"));
  const code = assets.filter((p) => /\.(js|css)$/.test(p)), schriftdateien = assets.filter((p) => /\.woff2$/.test(p));
  g.pruefe(`Cache: gehashte assets (${code.length} Code, ${schriftdateien.length} Schriften) 1 Jahr immutable`,
    code.length > 3 && schriftdateien.length === 5 && assets.length === code.length + 5 &&
      assets.every((p) => /-[\w-]{8,}\.(js|css|woff2)$/.test(p) && cache(p) === "public, max-age=31536000, immutable"), assets.join(", "));
  g.pruefe("Cache: Icons, Favicon und Manifest 1 Woche", [...ikonen, "/favicon.svg", "/favicon.ico"].every((p) => cache(p) === "public, max-age=604800"));
  const ohneCache = pfade.filter((p) => !cache(p));
  g.pruefe("Jede ausgelieferte Datei hat eine Cache-Regel", ohneCache.length === 0 && swListe.every((d) => cache("/" + d)), ohneCache.join(", "));
  const typRegeln = VERCEL_JSON.headers.flatMap((r) => r.headers).filter((x) => /^content-type$/i.test(x.key));
  g.pruefe("Content-Type nicht in vercel.json (setzt Vercel selbst, siehe BERICHT)", typRegeln.length === 0);

  const server = await serverStarten();
  const pruefserver = await pruefserverStarten();
  const start = server.url + BASIS; // http://127.0.0.1:<port>/
  const browser = await browserStarten();
  try {
    // ---------- Laden, Umwandeln, Speichern, Kopieren ----------
    g.abschnitt("Laden, Umwandeln, Speichern, Kopieren (Edge, CSP aktiv)");
    const ctx = await browser.newContext({ acceptDownloads: true });
    const fremd = [];
    ctx.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start) && u !== pruefserver.url + PRUEFSEITE) fremd.push(u); });
    const p = await ctx.newPage();
    const csp = await cspUeberwachen(ctx, p);
    const antwort = await p.goto(start);
    const ah = antwort.headers();
    g.pruefe("Seite lädt, Header wie in vercel.json (CSP, HSTS, X-Frame-Options, no-cache)",
      antwort.status() === 200 && ah["content-security-policy"] === CSP_BISHER && ah["strict-transport-security"] === "max-age=31536000" &&
        ah["x-frame-options"] === "DENY" && ah["cache-control"] === "no-cache");
    const kopf = async (pfad) => { const r = await fetch(server.url + pfad, { method: "HEAD" }); return `${r.status} ${r.headers.get("cache-control")}`; };
    const worker = swListe.find((d) => d.includes("pdf.worker"));
    g.pruefe("Über den Server: Cache-Header für sw.js, Worker, Manifest; unbekannte Adresse → 404",
      (await kopf("/sw.js")) === "200 no-cache" && (await kopf("/" + worker)) === "200 public, max-age=31536000, immutable" &&
        (await kopf("/manifest.webmanifest")) === "200 public, max-age=604800" && (await kopf("/gibt-es-nicht")).startsWith("404"));
    const untertitel = await p.textContent(".untertitel");
    g.pruefe("Untertitel neutral", /Ihre Dateien verlassen diesen Rechner nicht/.test(untertitel) && interneBegriffeZaehlen(untertitel) === 0, untertitel);
    g.pruefe("Reiter heißt „Downloads“", (await p.textContent("#tabDownloads")).trim().startsWith("Downloads"));
    await p.click("#einrichtung > summary");
    const einr = await p.textContent("#einrichtung");
    g.pruefe("Einrichtung allgemein (Unterordner von Downloads, Browser-Speicherort, Favoriten frei)",
      /Unterordner/.test(einr) && /Browser-Einstellungen/.test(einr) && /Favoriten/.test(einr));
    await p.click("#einrichtung > summary");
    const links = await p.$$eval(".fuss a", (l) => l.map((a) => `${a.textContent}=${a.getAttribute("href")}`));
    const { APPS } = await import("../src/gemeinsam/kopf/apps.ts");
    const repo = APPS.find((a) => a.id === "pdf-zu-bild").quellcode;
    g.pruefe("Fußzeile: „Quellcode (MIT)“ (Repository aus apps.ts), Impressum und Datenschutz zeigen auf https://www.dusberger.com/…",
      repo === "https://github.com/TDusberger/pdf-zu-bild" && links.join() === `Quellcode (MIT)=${repo},Impressum=${IMPRESSUM},Datenschutz=${DATENSCHUTZ}`, links.join());
    {
      // Auftrag 09: direkt nach „Lizenzen“, selber Tab, rel="noopener", Ziel ≥ 44 px, Kontrast in beiden Schemata
      const q = await p.$eval(".fuss a.fuss__quellcode", (a) => ({ target: a.getAttribute("target"), rel: a.rel, nach: a.previousElementSibling?.id, h: a.getBoundingClientRect().height }));
      g.pruefe("Fußzeile: „Quellcode (MIT)“ direkt nach „Lizenzen“, selber Tab, rel=\"noopener\", Ziel ≥ 44 px",
        q.target === null && q.rel === "noopener" && q.nach === "lizenzen" && q.h >= 44, JSON.stringify(q));
      const vorher = await p.evaluate(() => document.documentElement.getAttribute("data-farbschema"));
      for (const schema of ["dunkel", "hell"]) {
        const k = await p.evaluate((s) => {
          document.documentElement.setAttribute("data-farbschema", s);
          const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
          const lum = (c) => { const k = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
          let e = document.querySelector(".fuss__quellcode"), hg = "rgba(0, 0, 0, 0)";
          const fg = getComputedStyle(e).color;
          while (e && /rgba\(0, 0, 0, 0\)|transparent/.test(hg)) { hg = getComputedStyle(e).backgroundColor; e = e.parentElement; }
          const [a, b] = [lum(rgb(fg)), lum(rgb(hg))].sort((x, y) => y - x);
          return { fg, hg, k: (a + 0.05) / (b + 0.05) };
        }, schema);
        g.pruefe(`${schema === "hell" ? "Hell" : "Dunkel"}: „Quellcode (MIT)“ Kontrast ≥ 4,5:1 (${k.fg} auf ${k.hg}: ${k.k.toFixed(2)}:1)`, k.k >= 4.5);
      }
      await p.evaluate((v) => v === null ? document.documentElement.removeAttribute("data-farbschema") : document.documentElement.setAttribute("data-farbschema", v), vorher);
    }
    g.pruefe("Fußzeile: Hinweis lokale Verarbeitung", /keine Übertragung, kein Tracking/.test(await p.textContent(".fuss")));
    await p.click("#lizenzen > summary");
    const liz = await p.textContent("#lizenzen");
    g.pruefe("Lizenzen aufklappbar: pdf.js, Apache-2.0 mit Lizenztext",
      await p.isVisible(".lizenztext") && /pdf\.js/.test(liz) && /Apache License\s+Version 2\.0, January 2004/.test(liz) && /END OF TERMS AND CONDITIONS/.test(liz));

    g.abschnitt("Rahmen wie www.dusberger.com: gemeinsame Kopfleiste, Seitenkopf, Fußzeile, Schriften, Farben (Petrol & Kupfer)");
    const marke = await p.$eval(".dk-kopf .dk-marke", (a) => {
      const z = a.querySelector(".dk-marke__zeichen"), svg = z.querySelector("svg"), r = z.getBoundingClientRect();
      return { href: a.getAttribute("href"), text: z.textContent.trim(), name: a.querySelector(".dk-marke__name").textContent,
        svg: svg ? `${svg.getAttribute("viewBox")} ${svg.getAttribute("aria-hidden")} ${svg.getAttribute("focusable")} ${svg.querySelectorAll("rect, circle, path").length}` : null,
        schloss: !!svg?.querySelector('path[d="M44.5 50 L40 70 H60 L55.5 50 Z"][fill="#e8b98a"]') && !!svg?.querySelector('circle[fill="#e8b98a"]'),
        hg: getComputedStyle(z).backgroundColor, w: r.width, h: r.height, radius: getComputedStyle(z).borderTopLeftRadius,
        stil: [...z.querySelectorAll("*")].some((e) => e.hasAttribute("style")) };
    });
    g.pruefe("Kopfleiste: Logo „Schlüsselloch“ (SVG 40×40, Petrol, ohne „TD“ und ohne style-Attribut) und „Dusberger · Werkzeuge“ mit Link auf https://www.dusberger.com/",
      marke.href === "https://www.dusberger.com/" && marke.text === "" && marke.svg === "0 0 100 100 true false 3" && marke.schloss && !marke.stil &&
        marke.hg === "rgb(15, 59, 61)" && marke.w === 40 && marke.h === 40 && marke.radius === "10px" && marke.name === "Dusberger · Werkzeuge", JSON.stringify(marke));
    const favicon = await p.$$eval('link[rel="icon"]', (l) => l.map((x) => x.getAttribute("href")));
    const faviconSvg = readFileSync(join(WEB, "favicon.svg"), "utf8");
    g.pruefe("Favicon „Schlüsselloch“: /favicon.svg und /favicon.ico, kein werkzeugeigenes Favicon mehr",
      favicon.join() === "/favicon.ico,/favicon.svg" && faviconSvg.includes('d="M44.5 50 L40 70 H60 L55.5 50 Z"') &&
        readFileSync(join(WEB, "favicon.ico")).readUInt32LE(0) === 0x00010000, favicon.join());
    const kopfBox = await p.evaluate(() => ({ h1: document.querySelectorAll("h1").length, titel: document.querySelector("h1").textContent, leisteVorTitel: document.querySelector(".dk-kopf").compareDocumentPosition(document.querySelector("h1")) & Node.DOCUMENT_POSITION_FOLLOWING }));
    g.pruefe("Seitenkopf: genau eine h1 „PDF zu Bild“ unter der Kopfleiste, Einleitung darunter",
      kopfBox.h1 === 1 && kopfBox.titel === "PDF zu Bild" && kopfBox.leisteVorTitel > 0 && await p.isVisible(".kopf .untertitel"), JSON.stringify(kopfBox));
    g.pruefe("„Zum Inhalt springen“ zeigt auf <main id=\"haupt\">", (await p.getAttribute(".springen", "href")) === "#haupt" && (await p.$("main#haupt")) !== null);
    g.pruefe("Fußzeile: Schloss-Symbol und „Verarbeitung lokal im Browser – keine Übertragung, kein Tracking.“",
      (await p.textContent(".fuss__text")).trim() === "Verarbeitung lokal im Browser – keine Übertragung, kein Tracking." && (await p.$(".fuss__text svg.icon")) !== null);
    const fussLinks = await p.$$eval(".fuss__nav a", (l) => l.map((a) => ({ t: a.target, r: a.rel })));
    g.pruefe("Fußzeile: Impressum/Datenschutz öffnen in neuem Tab (noopener), wie metadaten", fussLinks.length === 2 && fussLinks.every((a) => a.t === "_blank" && /noopener/.test(a.r)), JSON.stringify(fussLinks));
    // Ohne die Lizenzliste: Darin steht z. B. ein amtlicher Name mit „für Fragen der Klassifikation“
    const fussText = await p.$eval(".fuss", (f) => { const k = f.cloneNode(true); k.querySelector(".lizenzliste").remove(); return k.textContent.replace(/\s+/g, " "); });
    const copy = (await p.textContent(".fuss__copy")).trim();
    g.pruefe("Fußzeile wie die Startseite: „© <Jahr> Thorsten Dusberger“ (Jahr des Builds), Impressum, Datenschutz, Lizenzen; kein „Fragen, Fehler …“-Satz",
      copy === `© ${new Date().getFullYear()} Thorsten Dusberger` && (await p.$("#lizenzen > summary")) !== null && !/Fragen|Fehler oder|kontakt@/.test(fussText), copy);
    g.pruefe("Lizenzen: auch Inter und Source Serif 4 (SIL OFL 1.1, Lizenztext)",
      /Inter/.test(liz) && /Source Serif 4/.test(liz) && (liz.match(/SIL OPEN FONT LICENSE Version 1\.1/g) ?? []).length === 2);
    const schriften = await p.evaluate(async () => {
      await document.fonts.ready;
      const familie = (e) => getComputedStyle(e).fontFamily.split(",")[0].replaceAll('"', "").trim();
      const titel = [...document.querySelectorAll("h1, .dk-marke__name")];
      return {
        titel: [...new Set(titel.map((e) => `${familie(e)} ${getComputedStyle(e).fontWeight}`))],
        text: familie(document.body), knopf: familie(document.querySelector("#dokAktualisieren")),
        geladen: [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replaceAll('"', "")} ${f.weight}`),
      };
    });
    g.pruefe("Schriften: Titel und Marke in Source Serif 4 (600), Text und Bedienelemente in Inter, beide geladen",
      schriften.titel.every((s) => s === "Source Serif 4 600") && schriften.text === "Inter" && schriften.knopf === "Inter" &&
        schriften.geladen.includes("Source Serif 4 600") && schriften.geladen.some((s) => s.startsWith("Inter ")), JSON.stringify(schriften));
    const farbe = await p.evaluate(() => {
      const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
      return { kopf: bg(".dk-kopf"), fuss: bg(".fuss"), seite: getComputedStyle(document.body).backgroundColor, knopf: bg("label.knopf.primaer"),
        knopfText: getComputedStyle(document.querySelector("label.knopf.primaer")).color, schema: getComputedStyle(document.documentElement).colorScheme };
    });
    g.pruefe("Farben (Standard dunkel): Kopfleiste #030C0D, Fußzeile Petrol (#0F3B3D), Hauptschaltfläche Kupfer mit Petrol-Schrift, Hintergrund #071A1B, color-scheme „dark“",
      farbe.kopf === "rgb(3, 12, 13)" && farbe.fuss === "rgb(15, 59, 61)" && farbe.knopf === "rgb(232, 185, 138)" && farbe.knopfText === "rgb(15, 59, 61)" &&
        farbe.seite === "rgb(7, 26, 27)" && farbe.schema === "dark", JSON.stringify(farbe));
    // Lizenzen zuklappen: der aufgeklappte, scrollbare Lizenztext wäre sonst selbst das nächste Tab-Ziel
    if (await p.$eval("#lizenzen", (d) => d.open)) await p.click("#lizenzen > summary");
    await p.locator("#lizenzen > summary").focus();
    await p.keyboard.press("Tab");
    const fq = await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return { text: a.textContent.trim(), stil: s.outlineStyle, farbe: s.outlineColor, breite: parseFloat(s.outlineWidth) }; });
    g.pruefe("Fußzeile: nach „Lizenzen“ folgt per Tab „Quellcode (MIT)“ mit sichtbarem Fokusrahmen (≥ 2 px, helles Kupfer)", fq.text === "Quellcode (MIT)" && fq.stil === "solid" && fq.breite >= 2 && fq.farbe === "rgb(232, 185, 138)", JSON.stringify(fq));
    await p.keyboard.press("Tab");
    const fokus = await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return { text: a.textContent.trim(), stil: s.outlineStyle, farbe: s.outlineColor, breite: parseFloat(s.outlineWidth) }; });
    g.pruefe("Fokusrahmen (Tastatur) auf Petrol in hellem Kupfer (#E8B98A), mindestens 2 px", fokus.text === "Impressum" && fokus.stil === "solid" && fokus.farbe === "rgb(232, 185, 138)" && fokus.breite >= 2, JSON.stringify(fokus));
    g.pruefe("Hinweis „Prüfen Sie die Ergebnisse …“ vor dem Laden ausgeblendet", await p.isHidden("#pruefHinweis"));

    await p.setInputFiles("#dateiwahl", test);
    await p.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
    g.pruefe("PDF umgewandelt: 3 Vorschauen", (await p.$$(".vorschau canvas")).length === 3);
    g.pruefe("Nach dem Laden: „Prüfen Sie die Ergebnisse, bevor Sie sie weitergeben.“ unter der Werkzeugleiste sichtbar",
      await p.isVisible("#pruefHinweis") && (await p.textContent("#pruefHinweis")) === "Prüfen Sie die Ergebnisse, bevor Sie sie weitergeben.");
    const [dl] = await Promise.all([p.waitForEvent("download"), p.locator(".kachel").nth(0).getByText("Als PNG speichern").click()]);
    const png = readFileSync(await dl.path());
    g.pruefe("Als PNG speichern: test_S01.png, gültiges PNG", dl.suggestedFilename() === "test_S01.png" && png.readUInt32BE(0) === 0x89504e47, JSON.stringify(pngGroesse(png)));
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.url });
    await ctx.grantPermissions(["clipboard-read"], { origin: pruefserver.url });
    await p.locator(".kachel").nth(0).getByText("In Zwischenablage kopieren").click();
    await p.waitForFunction(() => /ok|fehler/.test(document.querySelector("#meldung")?.className ?? ""), null, { timeout: 15000 }).catch(() => {});
    const m = await p.textContent("#meldung");
    g.pruefe("Kopieren: Meldung neutral (ohne Systemnamen)", /In die Zwischenablage kopiert – jetzt mit Strg\+V einfügen/.test(m) && interneBegriffeZaehlen(m) === 0, m);
    const lesen = await p.evaluate(() => navigator.clipboard.read().then(() => "erlaubt", (e) => e.name));
    g.pruefe("Seite selbst darf die Zwischenablage nicht lesen (Permissions-Policy clipboard-read=())", lesen === "NotAllowedError", lesen);
    const pruef = await ctx.newPage();
    await pruef.goto(pruefserver.url + PRUEFSEITE);
    await pruef.bringToFront();
    const typen = await pruef.evaluate(async () => (await navigator.clipboard.read()).flatMap((i) => i.types));
    await pruef.close();
    g.pruefe("Zwischenablage enthält image/png (über Prüfseite ausgelesen)", typen.includes("image/png"), JSON.stringify(typen));

    // ---------- Service Worker ----------
    g.abschnitt("Service Worker und Offline-Nutzung");
    const sw = await p.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      return { skript: r.active?.scriptURL, scope: r.scope };
    });
    g.pruefe("Service Worker registriert: /sw.js mit Scope „/“", sw.skript === server.url + "/sw.js" && sw.scope === server.url + "/", JSON.stringify(sw));
    await p.waitForFunction(async (n) => {
      const namen = await caches.keys();
      if (namen.length !== 1) return false;
      return (await (await caches.open(namen[0])).keys()).length === n;
    }, swListe.length, { timeout: 15000, polling: 300 }).catch(() => {});
    const gecacht = await p.evaluate(async () => {
      const namen = await caches.keys();
      const c = await caches.open(namen[0]);
      return { namen, urls: (await c.keys()).map((r) => r.url) };
    });
    g.pruefe(`Cache enthält genau die ${swListe.length} eigenen Dateien`,
      gecacht.urls.length === swListe.length && gecacht.urls.every((u) => u.startsWith(start)), `${gecacht.namen} · ${gecacht.urls.length} Einträge`);

    // Offline: Server antwortet nicht mehr UND Browser ist offline
    server.gesperrt = true;
    await ctx.setOffline(true);
    const vorOffline = server.protokoll.length;
    await p.reload();
    await p.waitForSelector("#dateiwahl", { state: "attached", timeout: 10000 }).catch(() => {});
    g.pruefe("Offline: Seite lädt aus dem Cache", (await p.title()) === "PDF zu Bild" && await p.isVisible("#ablage"));
    await p.setInputFiles("#dateiwahl", test);
    await p.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
    g.pruefe("Offline: PDF wird umgewandelt (Worker aus dem Cache)", (await p.$$(".vorschau canvas")).length === 3);
    g.pruefe("Offline: keine Anfrage hat den Server erreicht", server.protokoll.length === vorOffline, server.protokoll.slice(vorOffline).map((a) => a.pfad).join(", "));
    await ctx.setOffline(false);
    server.gesperrt = false;

    const v1 = await csp.verstoesse();
    g.pruefe("Keine CSP-Verstöße (Ereignis/Konsole)", v1.length === 0, v1.join(" | "));
    g.pruefe("Keine Skriptfehler", csp.fehler.length === 0, csp.fehler.join(" | "));
    await ctx.close();

    // ---------- Ordnerlisten mit Attrappe (OPFS) – prüft auch Formulare unter der CSP ----------
    g.abschnitt("Ordnerlisten in Edge/Chrome (Attrappe mit OPFS)");
    const ctx3 = await browser.newContext();
    ctx3.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start)) fremd.push(u); });
    const p3 = await ctx3.newPage();
    const csp3 = await cspUeberwachen(ctx3, p3);
    await p3.goto(start);
    await p3.evaluate(async (bytes) => {
      const root = await navigator.storage.getDirectory();
      const ordner = await root.getDirectoryHandle("PDF", { create: true });
      const w = await (await ordner.getFileHandle("Beispiel.pdf", { create: true })).createWritable();
      await w.write(new Uint8Array(bytes));
      await w.close();
      window.showDirectoryPicker = async () => ordner;
    }, pdfBytes);
    await p3.click("#bereichDownloads [data-rolle=verbinden]");
    await p3.waitForSelector("#bereichDownloads .eintrag", { timeout: 10000 }).catch(() => {});
    const dm = await p3.textContent("#dokMeldung");
    g.pruefe("Ordner verbunden, Liste zeigt die PDF, Meldung „Downloads: …“",
      (await p3.$$eval("#bereichDownloads .dname", (l) => l.map((e) => e.textContent))).join() === "Beispiel.pdf" && /^Downloads: Ordner/.test(dm.trim()), dm);
    await p3.press("#bereichDownloads [data-rolle=bezFeld]", "Enter");
    await p3.waitForTimeout(300);
    g.pruefe("Bezeichnung per Enter bestätigt (Formular unter CSP form-action 'none')",
      await p3.isHidden("#bereichDownloads [data-rolle=bezForm]") && /PDF/.test(await p3.textContent("#bereichDownloads [data-rolle=name]")));
    await p3.click("#bereichDownloads .eintrag:first-child .eintrag-oeffnen");
    await p3.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
    g.pruefe("Klick auf Listeneintrag lädt die PDF", (await p3.$$(".vorschau canvas")).length === 3);
    // PDF mit JPEG-Foto (DCTDecode) – anderer Bild-Decoder in pdf.js, ebenfalls unter der CSP
    const foto = await fotoPdfErzeugen(browser);
    await p3.setInputFiles("#dateiwahl", foto);
    await p3.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 1, null, { timeout: 20000 }).catch(() => {});
    const farbig = await p3.$eval(".vorschau canvas", (c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 2]) > 60) n++;
      return n;
    }).catch(() => 0);
    g.pruefe("PDF mit JPEG-Foto wird gerendert (Farbpixel vorhanden)", farbig > 1000, `${farbig} Farbpixel`);
    await p3.setViewportSize({ width: 1600, height: 1000 });
    await p3.screenshot({ path: join(PROJEKT, "tests", ".tmp", "web-layout.png") });
    const v3 = await csp3.verstoesse();
    g.pruefe("Keine CSP-Verstöße, keine Skriptfehler", v3.length === 0 && csp3.fehler.length === 0, [...v3, ...csp3.fehler].join(" | "));
    await ctx3.close();

    // ---------- Update-Strategie ----------
    g.abschnitt("Update: neue Version wird beim nächsten Öffnen aktiv");
    {
      const c = await browser.newContext();
      const a = await c.newPage();
      await a.goto(start);
      await a.evaluate(() => navigator.serviceWorker.ready);
      const cacheNamen = (pg) => pg.evaluate(() => caches.keys());
      const alt = await cacheNamen(a);
      server.neueVersion = "neu-im-test";
      const zustand = await a.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg.update();
        const neu = reg.installing || reg.waiting;
        if (neu && neu.state !== "installed") await new Promise((r) => neu.addEventListener("statechange", () => neu.state === "installed" && r()));
        return { wartet: !!reg.waiting, aktivBleibt: !!navigator.serviceWorker.controller };
      });
      await a.reload();
      const nachReload = await cacheNamen(a);
      g.pruefe("Neue Version geladen, wartet; laufende Sitzung bleibt bei der alten (auch nach Neuladen)",
        zustand.wartet && zustand.aktivBleibt && nachReload.includes(alt[0]) && nachReload.includes("pdf-zu-bild-neu-im-test"),
        `vorher ${alt} · nach Neuladen ${nachReload}`);
      await a.close(); // Tool geschlossen …
      const b2 = await c.newPage(); // … und wieder geöffnet
      await b2.goto(start);
      await b2.waitForFunction(async () => (await caches.keys()).length === 1, null, { timeout: 10000, polling: 200 }).catch(() => {});
      const danach = await cacheNamen(b2);
      g.pruefe("Nach Schließen und erneutem Öffnen: neue Version aktiv, alter Cache gelöscht",
        danach.length === 1 && danach[0] === "pdf-zu-bild-neu-im-test", String(danach));
      server.neueVersion = null;
      await c.close();
    }

    // ---------- Firefox/Safari nachgestellt: ohne File System Access API und ohne ClipboardItem ----------
    g.abschnitt("Ohne Ordner-API und ohne ClipboardItem (wie Firefox/Safari, in Edge nachgestellt)");
    const ctx2 = await browser.newContext({ acceptDownloads: true });
    await ctx2.addInitScript(() => {
      delete window.showDirectoryPicker;
      delete window.showOpenFilePicker;
      delete window.showSaveFilePicker;
      delete window.ClipboardItem;
    });
    ctx2.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start)) fremd.push(u); });
    const p2 = await ctx2.newPage();
    const csp2 = await cspUeberwachen(ctx2, p2);
    await p2.setViewportSize({ width: 1366, height: 768 });
    await p2.goto(start);
    const breiten = await p2.evaluate(() => ({
      oben: document.querySelector(".oben").getBoundingClientRect().width,
      ablage: document.querySelector("#ablage").getBoundingClientRect().width,
    }));
    g.pruefe("Bereich „Dokumente aus Ordnern“ ausgeblendet", await p2.isHidden("#dokumente"));
    g.pruefe("Ablage nimmt die volle Breite ein", Math.abs(breiten.oben - breiten.ablage) < 1, JSON.stringify(breiten));
    g.pruefe("Hinweis „Ordnerlisten nur in Edge/Chrome verfügbar“",
      await p2.isVisible("#ordnerOhneApi") && (await p2.textContent("#ordnerOhneApi")) === "Ordnerlisten nur in Edge/Chrome verfügbar.");
    await p2.setInputFiles("#dateiwahl", test);
    await p2.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
    await p2.locator(".kachel").nth(0).getByText("In Zwischenablage kopieren").click();
    await p2.waitForTimeout(300);
    const m2 = await p2.textContent("#meldung");
    g.pruefe("Ohne ClipboardItem: Hinweis auf „Als PNG speichern“", /„Als PNG speichern“ verwenden/.test(m2) && interneBegriffeZaehlen(m2) === 0, m2);
    const [dl2] = await Promise.all([p2.waitForEvent("download"), p2.locator(".kachel").nth(1).getByText("Als PNG speichern").click()]);
    g.pruefe("Speichern funktioniert weiterhin (Download)", dl2.suggestedFilename() === "test_S02.png");
    const [dl3] = await Promise.all([p2.waitForEvent("download"), p2.click("#alleSpeichern")]);
    g.pruefe("„Alle Seiten speichern“ ohne Ordner-API → Downloads", dl3.suggestedFilename() === "test_S01.png");
    await p2.screenshot({ path: join(PROJEKT, "tests", ".tmp", "web-ohne-ordner-api.png") });
    const v2 = await csp2.verstoesse();
    g.pruefe("Keine CSP-Verstöße, keine Skriptfehler", v2.length === 0 && csp2.fehler.length === 0, [...v2, ...csp2.fehler].join(" | "));
    await ctx2.close();

    // ---------- Farbschema: Standard dunkel, hell über den Schalter ----------
    g.abschnitt("Farbschema: Standard dunkel (unabhängig vom System), hell über den Schalter – vollständig und kontrastsicher");
    const DUNKEL_HG = "rgb(7, 26, 27)", HELL_HG = "rgb(244, 246, 245)";
    /** Gespeicherte Wahl vor dem ersten Skript setzen (auf about:blank wirft localStorage → abfangen). */
    const wahlSetzen = (c, wahl) => c.addInitScript((s) => { try { localStorage.setItem("farbschema", s); } catch { /* about:blank */ } }, wahl);
    {
      const opfsOrdner = async (pg) => {
        await pg.evaluate(async (bytes) => {
          const root = await navigator.storage.getDirectory();
          const ordner = await root.getDirectoryHandle("PDF", { create: true });
          const w = await (await ordner.getFileHandle("Beispiel.pdf", { create: true })).createWritable();
          await w.write(new Uint8Array(bytes));
          await w.close();
          window.showDirectoryPicker = async () => ordner;
        }, pdfBytes);
      };
      /** Geht die sichtbaren Zustände durch und sammelt Kontrastmängel (und optional helle Flächen). */
      const zustaendePruefen = async (system, gewaehlt = null) => {
        const c = await browser.newContext({ colorScheme: system, viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
        c.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start)) fremd.push(u); });
        if (gewaehlt) await wahlSetzen(c, gewaehlt);
        const pg = await c.newPage();
        const cspD = await cspUeberwachen(c, pg);
        await pg.goto(start);
        await pg.evaluate(() => document.fonts.ready);
        const erg = { maengel: [], hell: [], minimum: Infinity, anzahl: 0, zustaende: 0 };
        const sammeln = async (name) => {
          const k = await pg.evaluate(kontrastMaengel);
          erg.maengel.push(...k.maengel.map((m) => `${name}: ${m}`));
          erg.minimum = Math.min(erg.minimum, k.minimum);
          erg.anzahl += k.anzahl;
          erg.zustaende++;
          erg.hell.push(...(await pg.evaluate(helleFlaechen)).map((m) => `${name}: ${m}`));
        };
        await sammeln("Start");
        erg.farben = await pg.evaluate(alleFarben);
        erg.werte = await pg.evaluate(() => {
          const cs = (s) => getComputedStyle(document.querySelector(s));
          return { seite: cs("body").backgroundColor, kasten: cs("#ablage").backgroundColor, text: cs("h1").color, text2: cs(".untertitel").color,
            kopf: cs(".dk-kopf").backgroundColor, fuss: cs(".fuss").backgroundColor, knopf: cs("label.knopf.primaer").backgroundColor,
            knopfText: cs("label.knopf.primaer").color, zweit: cs("#dokAktualisieren").borderTopColor, link: cs(".einrichtung > summary").color,
            schema: cs(":root").colorScheme, thema: document.querySelector('meta[name="theme-color"]').content };
        });
        await pg.click("#werkzeuge-knopf");
        await sammeln("Aufklappmenü offen");
        await pg.keyboard.press("Escape");
        await opfsOrdner(pg);
        await pg.click("#bereichDownloads [data-rolle=verbinden]");
        await pg.waitForSelector("#bereichDownloads .eintrag", { timeout: 10000 }).catch(() => {});
        await sammeln("Ordnerliste");
        await pg.click("#einrichtung > summary");
        await sammeln("Einrichtung offen");
        await pg.click("#einrichtung > summary");
        await pg.click("#bereichDownloads .eintrag:first-child .eintrag-oeffnen");
        await pg.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
        await pg.locator(".kachel input[type=checkbox]").first().check().catch(() => {});
        await pg.click("#einstellungen > summary");
        await sammeln("PDF geladen, Einstellungen offen");
        await pg.click("#lizenzen > summary");
        await sammeln("Lizenzen offen");
        for (const art of ["ok", "fehler", "info"]) {
          await pg.evaluate((a) => { const m = document.querySelector("#meldung"); m.className = `meldung ${a}`; m.textContent = `Testmeldung ${a}`; m.hidden = false; }, art);
          await sammeln(`Meldung ${art}`);
        }
        await pg.evaluate(() => { document.querySelector("#konfliktText").textContent = "Datei gibt es schon. Überschreiben?"; document.querySelector("#konflikt").showModal(); });
        await sammeln("Dialog");
        await pg.evaluate(() => document.querySelector("#konflikt").close());
        await pg.setViewportSize({ width: 390, height: 844 });
        await sammeln("390 px");
        await pg.click("#menue-knopf");
        await sammeln("Vollbild-Menü offen");
        await pg.keyboard.press("Escape");
        erg.csp = [...(await cspD.verstoesse()), ...cspD.fehler];
        await c.close();
        return erg;
      };
      const ohneWahlHell = await zustaendePruefen("light"), ohneWahlDunkel = await zustaendePruefen("dark");
      const hell = await zustaendePruefen("dark", "hell"), gewaehltDunkel = await zustaendePruefen("light", "dunkel");
      const DUNKEL_WERTE = { seite: DUNKEL_HG, kasten: "rgb(12, 43, 45)", text: "rgb(233, 239, 237)", text2: "rgb(168, 188, 184)",
        kopf: "rgb(3, 12, 13)", fuss: "rgb(15, 59, 61)", knopf: "rgb(232, 185, 138)", knopfText: "rgb(15, 59, 61)", zweit: "rgb(93, 119, 116)",
        link: "rgb(232, 185, 138)", schema: "dark", thema: "#030c0d" };
      g.pruefe("Ohne eigene Wahl dunkel – bei hellem UND dunklem System: Seite #071A1B, Flächen #0C2B2D, Text #E9EFED/#A8BCB8, Kopfleiste #030C0D, Fußleiste Petrol, Hauptschaltfläche Kupfer mit Petrol-Schrift, Zweitknopf-Rand #5D7774, Links Kupfer, color-scheme „dark“, theme-color #030C0D",
        JSON.stringify(ohneWahlHell.werte) === JSON.stringify(DUNKEL_WERTE) && JSON.stringify(ohneWahlDunkel.werte) === JSON.stringify(DUNKEL_WERTE),
        JSON.stringify([ohneWahlHell.werte, ohneWahlDunkel.werte]));
      g.pruefe("Wahl „hell“ (bei dunklem System): Werte des hellen Schemas wie bisher (Seite #F4F6F5, Text #1B2423, Kopfleiste #DFE9E6, Hauptschaltfläche Petrol mit weißer Schrift, color-scheme „light“, theme-color #DFE9E6)",
        JSON.stringify(hell.werte) === JSON.stringify({ seite: HELL_HG, kasten: "rgb(255, 255, 255)", text: "rgb(27, 36, 35)", text2: "rgb(85, 98, 95)",
          kopf: "rgb(223, 233, 230)", fuss: "rgb(15, 59, 61)", knopf: "rgb(15, 59, 61)", knopfText: "rgb(255, 255, 255)", zweit: "rgb(213, 222, 219)",
          link: "rgb(15, 59, 61)", schema: "light", thema: "#dfe9e6" }), JSON.stringify(hell.werte));
      // Menüs der Kopfleiste sind in beiden Schemata dunkel (gewollt) – gezählt wird nur die Seite selbst
      const seitenFarben = hell.farben.filter((f) => !f.startsWith("menue:"));
      const abweichend = ohneWahlHell.farben.filter((f, i) => !f.startsWith("menue:") && f !== hell.farben[i]).length;
      g.pruefe(`Hell und Dunkel unterscheiden sich deutlich (${abweichend} von ${seitenFarben.length} Elementen außerhalb der stets dunklen Menüs anders)`,
        ohneWahlHell.farben.length === hell.farben.length && seitenFarben.length > 100 && abweichend > seitenFarben.length / 2, `${abweichend} abweichend`);
      g.pruefe("System ohne Einfluss: ohne Wahl bei hellem und dunklem System sowie Wahl „dunkel“ ergeben genau dieselben Farben",
        JSON.stringify(ohneWahlHell.farben) === JSON.stringify(ohneWahlDunkel.farben) && JSON.stringify(gewaehltDunkel.farben) === JSON.stringify(ohneWahlDunkel.farben) &&
          JSON.stringify(gewaehltDunkel.werte) === JSON.stringify(DUNKEL_WERTE));
      g.pruefe("Dunkles Schema: keine hellen Flächen übrig (außer Seitenvorschauen, Hauptschaltfläche, aktivem Reiter, Schalter, Menüknöpfen)",
        ohneWahlHell.hell.length === 0 && ohneWahlDunkel.hell.length === 0, [...new Set([...ohneWahlHell.hell, ...ohneWahlDunkel.hell])].join(", "));
      g.pruefe(`Hell: Kontrast aller sichtbaren Texte ≥ 4,5:1 (große Schrift 3:1) in ${hell.zustaende} Zuständen inkl. Menüs (${hell.anzahl} Prüfungen, kleinster Wert ${hell.minimum}:1)`,
        hell.maengel.length === 0 && hell.anzahl > 100, hell.maengel.join(" | "));
      g.pruefe(`Dunkel: Kontrast aller sichtbaren Texte ≥ 4,5:1 (große Schrift 3:1) in ${ohneWahlDunkel.zustaende} Zuständen inkl. Menüs (${ohneWahlDunkel.anzahl} Prüfungen, kleinster Wert ${Math.min(ohneWahlHell.minimum, ohneWahlDunkel.minimum)}:1)`,
        [...ohneWahlHell.maengel, ...ohneWahlDunkel.maengel, ...gewaehltDunkel.maengel].length === 0 && ohneWahlDunkel.anzahl > 100,
        [...new Set([...ohneWahlHell.maengel, ...ohneWahlDunkel.maengel, ...gewaehltDunkel.maengel])].join(" | "));
      const alleCsp = [...ohneWahlHell.csp, ...ohneWahlDunkel.csp, ...hell.csp, ...gewaehltDunkel.csp];
      g.pruefe("Farbschema: keine CSP-Verstöße, keine Skriptfehler", alleCsp.length === 0, alleCsp.join(" | "));
    }

    g.abschnitt("Hell/Dunkel-Schalter der Kopfleiste (localStorage, aria-pressed, theme-color, ohne JavaScript dunkel)");
    {
      const zustand = (pg) => pg.evaluate(() => ({
        attr: document.documentElement.getAttribute("data-farbschema"),
        gespeichert: localStorage.getItem("farbschema"),
        dunkel: document.querySelector('.dk-kopf [data-farbschema-wahl="dunkel"]').getAttribute("aria-pressed"),
        hell: document.querySelector('.dk-kopf [data-farbschema-wahl="hell"]').getAttribute("aria-pressed"),
        seite: getComputedStyle(document.body).backgroundColor,
        thema: document.querySelector('meta[name="theme-color"]').content,
      }));
      for (const system of ["light", "dark"]) {
        const c = await browser.newContext({ colorScheme: system, viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
        c.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start)) fremd.push(u); });
        const pg = await c.newPage();
        await pg.goto(start);
        if (system === "light") {
          const aufbau = await pg.evaluate(() => {
            const gr = document.querySelector(".dk-kopf .dk-schalter");
            const k = [...gr.querySelectorAll("button")];
            return { rolle: gr.getAttribute("role"), label: gr.getAttribute("aria-label"), sichtbar: gr.checkVisibility(),
              knoepfe: k.map((b) => `${b.type}:${b.getAttribute("aria-label")}:${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}:${b.querySelector("svg") ? "svg" : "-"}`),
              rechts: gr.getBoundingClientRect().right > document.querySelector(".dk-marke").getBoundingClientRect().right + 200 };
          });
          g.pruefe("Gruppe role=group „Darstellung“ rechts in der Kopfleiste mit zwei Knöpfen „Dunkel“ und „Hell“ (Symbol, ≥ 44×44 px)",
            aufbau.rolle === "group" && aufbau.label === "Darstellung" && aufbau.sichtbar && aufbau.rechts && aufbau.knoepfe.length === 2 &&
              aufbau.knoepfe.every((t, i) => { const [typ, name, mass, svg] = t.split(":"); const [w, h] = mass.split("x").map(Number); return typ === "button" && name === ["Dunkel", "Hell"][i] && w >= 44 && h >= 44 && svg === "svg"; }),
            JSON.stringify(aufbau));
        }
        const z0 = await zustand(pg);
        g.pruefe(`System „${system}“ ohne Wahl: dunkel, „Dunkel“ gedrückt, nichts gespeichert, kein Attribut, theme-color #030C0D`,
          z0.dunkel === "true" && z0.hell === "false" && z0.gespeichert === null && z0.attr === null && z0.seite === DUNKEL_HG && z0.thema === "#030c0d", JSON.stringify(z0));
        await pg.click('.dk-kopf [data-farbschema-wahl="hell"]');
        const z1 = await zustand(pg);
        g.pruefe(`System „${system}“: Klick auf „Hell“ – sofort hell, data-farbschema und localStorage „hell“, aria-pressed und theme-color (#DFE9E6) nachgeführt`,
          z1.attr === "hell" && z1.gespeichert === "hell" && z1.hell === "true" && z1.dunkel === "false" && z1.seite === HELL_HG && z1.thema === "#dfe9e6", JSON.stringify(z1));
        await pg.reload();
        const z2 = await zustand(pg);
        g.pruefe(`System „${system}“: nach Neuladen bleibt „hell“`, z2.attr === "hell" && z2.hell === "true" && z2.seite === HELL_HG, JSON.stringify(z2));
        await pg.locator('.dk-kopf [data-farbschema-wahl="dunkel"]').focus();
        await pg.keyboard.press("Enter");
        const z3 = await zustand(pg);
        g.pruefe(`System „${system}“: „Dunkel“ per Tastatur (Enter) – dunkel und gespeichert`, z3.attr === "dunkel" && z3.gespeichert === "dunkel" && z3.dunkel === "true" && z3.seite === DUNKEL_HG, JSON.stringify(z3));
        g.pruefe(`System „${system}“: keine Cookies`, (await c.cookies()).length === 0 && (await pg.evaluate(() => document.cookie)) === "");
        await c.close();
      }
      const c3 = await browser.newContext({ javaScriptEnabled: false, colorScheme: "light", viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
      const pg3 = await c3.newPage();
      await pg3.goto(start);
      const o = await pg3.evaluate(() => ({ hg: getComputedStyle(document.body).backgroundColor,
        knoepfe: [...document.querySelectorAll("#werkzeuge-knopf, #menue-knopf, [data-farbschema-wahl]")].filter((e) => e.getClientRects().length).length,
        links: [...document.querySelectorAll(".dk-kopf__nav > a")].filter((e) => e.getClientRects().length).map((a) => a.getAttribute("href")) }));
      g.pruefe("Ohne JavaScript: dunkles Standardschema (bei hellem System), Navigation als sichtbare Links, keine wirkungslosen Knöpfe",
        o.hg === DUNKEL_HG && o.knoepfe === 0 && JSON.stringify(o.links) === JSON.stringify(["https://www.dusberger.com/#werkzeuge", "https://www.dusberger.com/#ueber", "https://www.dusberger.com/#kontakt"]), JSON.stringify(o));
      await c3.close();
    }

    g.abschnitt("Kein Aufblitzen: gespeicherte Wahl greift vor dem ersten Zeichnen");
    {
      const kopf = readFileSync(join(WEB, "index.html"), "utf8").split("</head>")[0];
      const skript = kopf.indexOf('<script src="/farbschema.js"></script>'), css = kopf.indexOf('<link rel="stylesheet"');
      g.pruefe("/farbschema.js steht als normales Skript (nicht async/defer/module) im <head> vor dem Stylesheet und ist byte-gleich mit src/gemeinsam/kopf/farbschema.js",
        skript > 0 && css > skript && !/farbschema\.js"[^>]*(async|defer|type=)/.test(kopf) &&
          readFileSync(join(WEB, "farbschema.js"), "utf8") === readFileSync(join(PROJEKT, "src", "gemeinsam", "kopf", "farbschema.js"), "utf8"), `Skript ${skript}, CSS ${css}`);
      {
        // Gespeichertes „hell“ (gegen den dunklen Standard): schon gesetzt, sobald das Stylesheet im DOM auftaucht
        const c = await browser.newContext({ colorScheme: "dark", serviceWorkers: "block" });
        await c.addInitScript(() => {
          try { localStorage.setItem("farbschema", "hell"); } catch { /* about:blank */ }
          window.__frueh = [];
          new MutationObserver(() => {
            if (!window.__frueh.length && document.querySelector('link[rel="stylesheet"]')) window.__frueh.push(document.documentElement.getAttribute("data-farbschema"));
          }).observe(document, { childList: true, subtree: true });
        });
        const pg = await c.newPage();
        await pg.goto(start);
        const frueh = await pg.evaluate(() => [window.__frueh[0], getComputedStyle(document.body).backgroundColor]);
        g.pruefe("Gespeichertes „hell“ ist gesetzt, bevor das Stylesheet eingelesen wird; die Seite ist hell", frueh[0] === "hell" && frueh[1] === HELL_HG, JSON.stringify(frueh));
        await c.close();
      }
      {
        const c = await browser.newContext({ colorScheme: "dark", serviceWorkers: "block" });
        await wahlSetzen(c, "hell");
        // Das App-Skript wird blockiert: die Farbe darf nur von /farbschema.js kommen
        await c.route(/\/assets\/index-[\w-]+\.js$/, (r) => r.abort());
        const pg = await c.newPage();
        await pg.goto(start, { waitUntil: "domcontentloaded" });
        const frueh = await pg.evaluate(() => ({ attr: document.documentElement.getAttribute("data-farbschema"), seite: getComputedStyle(document.body).backgroundColor }));
        g.pruefe("Mit gespeichertem „hell“ ist die Seite schon ohne App-Skript hell (bei dunklem System)", frueh.attr === "hell" && frueh.seite === HELL_HG, JSON.stringify(frueh));
        await c.close();
      }
    }

    // ---------- Gemeinsame Kopfleiste: Aufklappmenü und Vollbild-Menü ----------
    g.abschnitt("Gemeinsame Kopfleiste (src/gemeinsam/kopf): Prüfsumme, Navigation, Aufklappmenü, Vollbild-Menü");
    {
      const abw = pruefsummePruefen(join(PROJEKT, "src", "gemeinsam", "kopf"));
      g.pruefe("Kopie src/gemeinsam/kopf passt zu PRUEFSUMME.txt (nicht von Hand geändert)", abw.length === 0, abw.join(", "));
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
      c.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(start)) fremd.push(u); });
      const pg = await c.newPage();
      const cspK = await cspUeberwachen(c, pg);
      await pg.goto(start);
      const nav = await pg.evaluate(() => ({
        marke: document.querySelector(".dk-marke").getAttribute("href"),
        links: [...document.querySelectorAll(".dk-kopf__nav > a")].filter((a) => a.getClientRects().length).map((a) => [a.textContent.trim(), a.getAttribute("href")]),
        knopf: document.getElementById("werkzeuge-knopf").textContent.trim(),
        sprache: document.querySelectorAll(".dk-sprachwahl, .dk-vollmenue__sprache, [hreflang]").length,
        szene: document.querySelectorAll(".dk-kopf--szene, .szene").length,
        h1: document.querySelector("main h1, .kopf h1")?.textContent,
      }));
      g.pruefe("Logo → https://www.dusberger.com/, „Werkzeuge“-Knopf, „Über mich“ → https://www.dusberger.com/#ueber, „Kontakt“ → https://www.dusberger.com/#kontakt; keine Sprachwahl, keine Nachtszene; h1 „PDF zu Bild“ im Inhalt",
        nav.marke === "https://www.dusberger.com/" && nav.knopf === "Werkzeuge" && nav.sprache === 0 && nav.szene === 0 && nav.h1 === "PDF zu Bild" &&
          JSON.stringify(nav.links) === JSON.stringify([["Über mich", "https://www.dusberger.com/#ueber"], ["Kontakt", "https://www.dusberger.com/#kontakt"]]), JSON.stringify(nav));
      const auf = () => pg.evaluate(() => ({ expanded: document.getElementById("werkzeuge-knopf").getAttribute("aria-expanded"), hidden: document.getElementById("werkzeuge-menue").hidden,
        fokus: document.activeElement?.id || document.activeElement?.textContent?.trim().slice(0, 30) }));
      let z = await auf();
      g.pruefe("Aufklappmenü anfangs zu (aria-expanded=false), Knopf „Menü“ unsichtbar", z.expanded === "false" && z.hidden && !(await pg.isVisible("#menue-knopf")), JSON.stringify(z));
      await pg.focus("#werkzeuge-knopf");
      await pg.keyboard.press("Enter");
      z = await auf();
      const menue = await pg.evaluate(() => ({
        kategorien: [...document.querySelectorAll("#werkzeuge-menue .dk-menue__kategoriename")].map((e) => e.textContent.trim()),
        aktuell: [...document.querySelectorAll('#werkzeuge-menue [aria-current="page"]')].map((a) => [a.getAttribute("href"), a.querySelector(".dk-menue__aktuell")?.textContent]),
        live: [...document.querySelectorAll("#werkzeuge-menue a.dk-menue__link")].map((a) => a.getAttribute("href")),
      }));
      g.pruefe("Enter öffnet das Aufklappmenü: alle 6 Kategorien, „PDF zu Bild“ als aktuell markiert (aria-current=\"page\", „geöffnet“)",
        z.expanded === "true" && !z.hidden && JSON.stringify(menue.kategorien) === JSON.stringify(["Dokumente & PDF", "Datenschutz", "KI", "Bildschirm & Video", "Text & Daten", "IT am Arbeitsplatz"]) &&
          JSON.stringify(menue.aktuell) === JSON.stringify([["https://pdf.dusberger.com", "geöffnet"]]) && menue.live.length === 4, JSON.stringify({ z, menue }));
      await pg.keyboard.press("Escape");
      z = await auf();
      g.pruefe("Escape schließt das Aufklappmenü und gibt den Fokus an „Werkzeuge“ zurück", z.expanded === "false" && z.hidden && z.fokus === "werkzeuge-knopf", JSON.stringify(z));
      await pg.click("#werkzeuge-knopf");
      await pg.mouse.click(5, 880);
      z = await auf();
      g.pruefe("Klick außerhalb schließt das Aufklappmenü", z.expanded === "false" && z.hidden, JSON.stringify(z));

      for (const breite of [999, 390]) {
        await pg.setViewportSize({ width: breite, height: 844 });
        const k = await pg.evaluate(() => {
          const sichtbar = [...document.querySelectorAll(".dk-kopf__innen > *")].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== "none");
          return { sichtbar: sichtbar.map((e) => e.id || e.className.split(" ")[0]), mitten: sichtbar.map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)),
            hoehe: document.getElementById("menue-knopf").getBoundingClientRect().height, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        g.pruefe(`${breite} px: Kopfleiste nur Logo und „Menü“ in einer Zeile, Knopf ≥ 44 px, kein waagrechtes Scrollen`,
          JSON.stringify(k.sichtbar) === JSON.stringify(["dk-marke", "menue-knopf"]) && Math.abs(k.mitten[0] - k.mitten[1]) < 4 && k.hoehe >= 44 && k.scroll <= 0, JSON.stringify(k));
      }
      const v = () => pg.evaluate(() => ({ expanded: document.getElementById("menue-knopf").getAttribute("aria-expanded"), hidden: document.getElementById("vollmenue").hidden,
        fokus: document.activeElement?.id || document.activeElement?.textContent?.trim().slice(0, 30), scroll: getComputedStyle(document.documentElement).overflow }));
      await pg.focus("#menue-knopf");
      await pg.keyboard.press("Enter");
      let m = await v();
      const dialog = await pg.$eval("#vollmenue", (d) => ({ rolle: d.getAttribute("role"), modal: d.getAttribute("aria-modal"),
        voll: d.getBoundingClientRect().width === innerWidth && d.getBoundingClientRect().height === innerHeight,
        haupt: [...d.querySelectorAll(".dk-vollmenue__haupt a")].map((a) => [a.textContent, a.getAttribute("href")]),
        sprache: d.querySelectorAll(".dk-vollmenue__sprache").length,
        schema: [...d.querySelectorAll("[data-farbschema-wahl]")].filter((b) => b.getClientRects().length).map((b) => b.dataset.farbschemaWahl),
        kategorien: d.querySelectorAll(".dk-menue__kategorie").length,
        aktuell: [...d.querySelectorAll('[aria-current="page"]')].map((a) => a.getAttribute("href")) }));
      g.pruefe("„Menü“ öffnet das Vollbild-Menü (role=dialog, aria-modal, Fokus auf „Schließen“, Seite scrollt nicht): Start, Werkzeuge, Über mich, Kontakt (auf www.dusberger.com), 6 Kategorien, PDF zu Bild aktuell, Hell/Dunkel, keine Sprachwahl",
        m.expanded === "true" && !m.hidden && m.fokus === "Schließen" && m.scroll === "hidden" && dialog.rolle === "dialog" && dialog.modal === "true" && dialog.voll &&
          JSON.stringify(dialog.haupt) === JSON.stringify([["Start", "https://www.dusberger.com/"], ["Werkzeuge", "https://www.dusberger.com/#werkzeuge"], ["Über mich", "https://www.dusberger.com/#ueber"], ["Kontakt", "https://www.dusberger.com/#kontakt"]]) &&
          dialog.sprache === 0 && JSON.stringify(dialog.schema) === JSON.stringify(["dunkel", "hell"]) && dialog.kategorien === 6 && JSON.stringify(dialog.aktuell) === JSON.stringify(["https://pdf.dusberger.com"]),
        JSON.stringify({ m, dialog }));
      await pg.click('#vollmenue [data-farbschema-wahl="hell"]');
      const imMenue = await pg.evaluate(() => [document.documentElement.dataset.farbschema, localStorage.getItem("farbschema"), document.querySelector('#vollmenue [data-farbschema-wahl="hell"]').getAttribute("aria-pressed")]);
      g.pruefe("Hell/Dunkel im Vollbild-Menü schaltet und speichert", JSON.stringify(imMenue) === JSON.stringify(["hell", "hell", "true"]), JSON.stringify(imMenue));
      await pg.click('#vollmenue [data-farbschema-wahl="dunkel"]');
      await pg.focus("#vollmenue [data-menue-zu]");
      const fokusFolge = [];
      for (let i = 0; i < 30; i++) { await pg.keyboard.press("Tab"); fokusFolge.push(await pg.evaluate(() => !!document.activeElement?.closest("#vollmenue"))); }
      g.pruefe("Fokus bleibt beim Tabben im Vollbild-Menü (Fokusfalle, 30 × Tab)", fokusFolge.every(Boolean));
      await pg.keyboard.press("Escape");
      m = await v();
      g.pruefe("Escape schließt das Vollbild-Menü, Fokus zurück auf „Menü“, Seite scrollt wieder", m.expanded === "false" && m.hidden && m.fokus === "menue-knopf" && m.scroll !== "hidden", JSON.stringify(m));
      const vk = [...(await cspK.verstoesse()), ...cspK.fehler];
      g.pruefe("Kopfleiste: keine CSP-Verstöße, keine Skriptfehler", vk.length === 0, vk.join(" | "));
      await c.close();
    }

    g.abschnitt("Breite Bildschirme: Rahmen wächst mit, kein waagrechtes Scrollen");
    {
      const c = await browser.newContext({ serviceWorkers: "block" });
      const pg = await c.newPage();
      const messungen = {};
      for (const breite of [375, 1280, 2560, 3840]) {
        await pg.setViewportSize({ width: breite, height: 900 });
        await pg.goto(start);
        await pg.setInputFiles("#dateiwahl", test);
        await pg.waitForFunction(() => document.querySelectorAll(".vorschau canvas").length === 3, null, { timeout: 20000 }).catch(() => {});
        messungen[breite] = await pg.evaluate(() => {
          const w = (s) => Math.round(document.querySelector(s).getBoundingClientRect().width);
          return { scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: w("main"), leiste: w(".dk-kopf__innen"),
            fuss: w(".fuss__innen"), werkzeuge: w("#werkzeuge"), h1: parseFloat(getComputedStyle(document.querySelector("h1")).fontSize),
            spalten: getComputedStyle(document.querySelector(".seiten")).gridTemplateColumns.split(" ").length };
        });
      }
      await c.close();
      g.pruefe("Kein waagrechtes Scrollen bei 375, 1280, 2560 und 3840 px (PDF geladen)", Object.values(messungen).every((m) => m.scroll <= 0),
        Object.entries(messungen).map(([b, m]) => `${b}: ${m.scroll}`).join(", "));
      const [m1, m2, m3] = [messungen[1280], messungen[2560], messungen[3840]];
      g.pruefe("Rahmenbreite wächst: 1280 → volle Breite, 2560 → über 1400 px, 3840 → bis 2200 px; Kopf, Inhalt und Fuß gleich breit",
        m1.main === 1280 && m2.main > 1400 && m3.main > m2.main && m3.main <= 2200 && [m1, m2, m3].every((m) => m.leiste === m.main && m.fuss === m.main),
        JSON.stringify({ 1280: m1.main, 2560: m2.main, 3840: m3.main }));
      g.pruefe("Mehr Kachelspalten auf breiten Bildschirmen, Werkzeugleiste höchstens 2200 px breit, Überschrift wächst leicht (≤ 3,5rem)",
        m3.spalten > m1.spalten && m3.werkzeuge <= 2200 && m3.h1 > m1.h1 && m3.h1 <= 56, JSON.stringify({ spalten: [m1.spalten, m3.spalten], h1: [m1.h1, m3.h1], werkzeuge: m3.werkzeuge }));
    }

    // ---------- Anfragen ----------
    g.abschnitt("Netzwerk");
    // Erlaubt: „/“, sw.js und die Dateien aus der Precache-Liste; die 404-Probe stammt vom Test selbst
    const eigene = new Set(["/", "/sw.js", ...swListe.map((d) => "/" + d), "/gibt-es-nicht"]);
    const ausserhalb = server.protokoll.filter((a) => !eigene.has(a.pfad) || (a.status !== 200 && a.pfad !== "/gibt-es-nicht" && a.status !== 0));
    g.pruefe("Server: nur Anfragen nach eigenen Dateien aus dist-web, keine 404 (z. B. kein /favicon.ico)", ausserhalb.length === 0, ausserhalb.map((a) => `${a.pfad} ${a.status}`).join(", "));
    g.pruefe("Browser: keine Anfragen an andere Adressen", fremd.length === 0, fremd.join(", "));
  } finally {
    await browser.close();
    await server.schliessen();
    await pruefserver.schliessen();
  }
  return g;
}
