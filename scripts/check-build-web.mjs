// Prüft dist-web/ nach dem Build der Web-Variante (npm run build:web):
//  1) keine externen Ressourcen (HTML/CSS-Verweise, CDN-Namen, absolute http(s)-Imports);
//     erlaubt sind nur Navigationslinks (<a>): die Kopfleiste aus src/gemeinsam/kopf (Startseite,
//     #werkzeuge/#ueber/#kontakt, fertige Werkzeuge aus apps.ts) sowie Impressum und Datenschutz (Fußzeile)
//  2) keine internen Begriffe (Sperrliste in scripts/interne-begriffe.mjs) – in KEINER Datei der Ausgabe
//     und in keinem Quelltext des Projekts (ohne node_modules, dist, dist-web, tests/.tmp)
//     Ausgenommen ist nur assets/erkennung/: Die Wortlisten aus personendaten-erkennung enthalten zwangsläufig
//     allgemeine Orts- und Einrichtungswörter
//  3) pdf.js-Worker als eigene, unveränderte Datei (Modul mit Export), nicht eingebettet
//  4) Pflichtdateien: index.html, sw.js (mit vollständiger Dateiliste), Manifest, Icons;
//     KEINE .htaccess (Hosting auf Vercel, die Header stehen in vercel.json)
//  5) kein eval / new Function im ausgelieferten Code (CSP ohne 'unsafe-eval')
//  6) Schriften und Farben wie www.dusberger.com: Inter und Source Serif 4 selbst ausgeliefert,
//     Lizenzen eingesetzt; Farbschema: Standard dunkel (kein prefers-color-scheme, ein Block
//     :root:not([data-farbschema="hell"]) mit color-scheme: dark, kein eigener „dunkel“-Block),
//     theme-color #030c0d (passt der Schalter an), /farbschema.js byte-gleich mit
//     src/gemeinsam/kopf/farbschema.js und vor dem CSS eingebunden (kein Aufblitzen), Favicon „Schlüsselloch“
//  7) gemeinsame Kopfleiste: Kopie src/gemeinsam/kopf unverändert (Prüfsumme), Kopfleiste eingesetzt
//  8) Schwärzen: Erkennung und Wortlisten nur nachgeladen (nicht in Startdateien und Precache), Quellen der
//     Wortlisten vollständig in der Anzeige „Lizenzen“, Lizenztexte aus dem Paket unverändert mitgeliefert
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { anzahlExporte } from "../src/workerMuster.ts";
import { APPS } from "../src/gemeinsam/kopf/apps.ts";
import { pruefsummePruefen } from "../src/gemeinsam/kopf/pruefsumme.mjs";
import { QUELLEN } from "personendaten-erkennung/quellen";
import { interneBegriffeZaehlen, quelltexteDurchsuchen } from "./interne-begriffe.mjs";

const OUT = "dist-web";
const probleme = [];
const fehler = (t) => probleme.push(t);

if (!existsSync(join(OUT, "index.html"))) {
  console.error(`✗ ${OUT}/index.html fehlt – bitte „npm run build:web“ ausführen.`);
  process.exit(1);
}

const dateien = [];
(function sammeln(o) {
  for (const e of readdirSync(o, { withFileTypes: true })) {
    const p = join(o, e.name);
    if (e.isDirectory()) sammeln(p);
    else dateien.push(relative(OUT, p).replaceAll("\\", "/"));
  }
})(OUT);
const nachladen = (d) => /^(assets\/erkennung|lizenztexte)\//.test(d);
const text = (d) => readFileSync(join(OUT, d), "utf8");
const istText = (d) => /\.(html|js|mjs|css|webmanifest|svg|json|txt)$|(^|\/)\.htaccess$/.test(d);
const ERLAUBTE_LINKS = [
  "https://www.dusberger.com/", "https://www.dusberger.com/#werkzeuge", "https://www.dusberger.com/#ueber", "https://www.dusberger.com/#kontakt",
  "https://www.dusberger.com/impressum/", "https://www.dusberger.com/datenschutz/",
  ...APPS.filter((a) => a.status === "live").map((a) => a.url),
  ...APPS.filter((a) => a.status === "live" && a.quellcode).map((a) => a.quellcode),
];

// ---- 1) externe Ressourcen ----
for (const d of dateien.filter((d) => /\.(html|css)$/.test(d))) {
  const s = text(d);
  for (const m of s.matchAll(/<(\w+)[^>]*?\b(?:src|href)\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/gi)) {
    // Reine Navigationslinks laden nichts nach; nur genau diese sind erlaubt
    if (m[1].toLowerCase() === "a" && ERLAUBTE_LINKS.includes(m[2])) continue;
    fehler(`${d}: externe Ressource ${m[2]}`);
  }
  for (const m of s.matchAll(/(?:url\(\s*["']?|@import\s+["'])((?:https?:)?\/\/[^"')\s]+)/gi)) fehler(`${d}: externe Ressource ${m[1]}`);
}
for (const d of dateien.filter(istText)) {
  const s = text(d);
  for (const cdn of ["cdnjs", "jsdelivr", "unpkg", "googleapis", "gstatic", "googletagmanager", "google-analytics"]) {
    if (s.includes(cdn)) fehler(`${d}: CDN-/Tracking-Verweis „${cdn}“`);
  }
  if (/\.(js|mjs)$/.test(d)) {
    for (const m of s.matchAll(/\bimport\s*\(?\s*["'](https?:)?\/\/[^"']+["']/g)) fehler(`${d}: externer Import ${m[0]}`);
  }
}

// ---- 2) interne Begriffe ----
for (const d of dateien.filter((d) => istText(d) && !d.startsWith("assets/erkennung/"))) {
  const n = interneBegriffeZaehlen(text(d));
  if (n) fehler(`${d}: enthält ${n}× einen internen Begriff (Sperrliste scripts/interne-begriffe.mjs)`);
}
for (const d of quelltexteDurchsuchen(".")) fehler(`Quelltext ${d}: enthält einen internen Begriff (Sperrliste scripts/interne-begriffe.mjs)`);

// ---- 3) Worker ----
const worker = dateien.filter((d) => /^assets\/pdf\.worker\.min-[\w-]+\.js$/.test(d));
if (worker.length !== 1) fehler(`pdf.js-Worker: ${worker.length} Dateien assets/pdf.worker.min-<hash>.js gefunden, erwartet 1`);
else {
  const w = text(worker[0]);
  const original = readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8");
  if (w !== original) fehler("pdf.js-Worker: Datei weicht vom Original aus pdfjs-dist ab (soll unverändert ausgeliefert werden)");
  if (anzahlExporte(w) !== 1) fehler("pdf.js-Worker: Export-Anweisung fehlt (kein Modul-Worker)");
}
for (const d of dateien.filter((d) => /\.js$/.test(d) && !worker.includes(d))) {
  if (text(d).includes("globalThis.pdfjsWorker={WorkerMessageHandler}")) fehler(`${d}: enthält den eingebetteten Worker (soll eigene Datei sein)`);
}

// ---- 4) Pflichtdateien ----
for (const d of ["sw.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"]) {
  if (!dateien.includes(d)) fehler(`Pflichtdatei fehlt: ${d}`);
}
for (const d of dateien.filter((d) => d.split("/").pop() === ".htaccess")) {
  fehler(`${d}: .htaccess gehört nicht in dist-web (Hosting auf Vercel, Header stehen in vercel.json)`);
}
if (dateien.includes("sw.js")) {
  const sw = text("sw.js");
  const erwartet = dateien.filter((d) => d !== "sw.js" && !d.split("/").pop().startsWith("."));
  for (const [name, soll] of [["DATEIEN", erwartet.filter((d) => !nachladen(d))], ["NACHLADEN", erwartet.filter(nachladen)]]) {
    const m = new RegExp(`const ${name} = (\\[.*?\\]);`).exec(sw);
    const liste = m ? JSON.parse(m[1]) : [];
    const fehlend = soll.filter((d) => !liste.includes(d));
    if (!m || fehlend.length || liste.length !== soll.length) fehler(`sw.js: Dateiliste ${name} stimmt nicht (es fehlen: ${fehlend.join(", ") || "–"})`);
  }
}

// ---- 5) eval ----
for (const d of dateien.filter((d) => /\.js$/.test(d))) {
  if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(text(d))) fehler(`${d}: enthält eval/new Function`);
}

// ---- 6) Schriften und Farben ----
for (const s of ["inter-latin-400-normal", "inter-latin-500-normal", "inter-latin-600-normal", "source-serif-4-latin-400-normal", "source-serif-4-latin-600-normal"]) {
  if (!dateien.some((d) => d.startsWith(`assets/${s}-`) && d.endsWith(".woff2"))) fehler(`Schrift fehlt in dist-web/assets: ${s}.woff2`);
}
const webHtml = text("index.html");
for (const name of ["pdf.js", "Inter", "Source Serif 4"]) if (!webHtml.includes(`<b>${name}</b>`)) fehler(`index.html: Lizenz für ${name} fehlt`);
if ((webHtml.match(/SIL OPEN FONT LICENSE Version 1\.1/g) ?? []).length !== 2) fehler("index.html: OFL-Lizenztexte für Inter und Source Serif 4 fehlen");
if (/\{\{\w+\}\}/.test(webHtml)) fehler("index.html: offener Platzhalter");
if (!/<meta name="color-scheme" content="light dark"/.test(webHtml)) fehler("index.html: color-scheme „light dark“ fehlt");
if ((webHtml.match(/<meta name="theme-color"/g) ?? []).length !== 1 || !/<meta name="theme-color" content="#030c0d"/.test(webHtml)) fehler("index.html: genau ein theme-color mit #030c0d (dunkler Standard) erwartet");
// Farbschema: Standard dunkel (unabhängig von prefers-color-scheme), hell nur über den Schalter
for (const d of dateien.filter((d) => /\.css$/.test(d))) {
  const css = text(d);
  if (/prefers-color-scheme/.test(css)) fehler(`${d}: prefers-color-scheme darf das Farbschema nicht mehr bestimmen (Standard ist dunkel)`);
  if (/^assets\/schwaerzen-/.test(d)) continue; // nachgeladener Teil, nutzt die Farben der Startdatei
  if (!/color-scheme:\s*light/.test(css)) fehler(`${d}: color-scheme: light fehlt`);
  // Minifiziert: :root:not([data-farbschema=hell]){…}
  const dunkel = [...css.matchAll(/:root:not\(\[data-farbschema="?hell"?\]\)\s*\{([^}]*)\}/g)].map((m) => m[1]);
  if (!dunkel.some((b) => /color-scheme:\s*dark/.test(b) && /--hg:/.test(b))) fehler(`${d}: dunkles Standardschema (:root:not([data-farbschema="hell"]) mit color-scheme: dark) fehlt`);
  if (!dunkel.some((b) => /--dk-kopf-hg:/.test(b))) fehler(`${d}: Farben der gemeinsamen Kopfleiste (gemeinsam/kopf/kopf.css) fehlen`);
  if (/:root\[data-farbschema="?dunkel"?\]/.test(css)) fehler(`${d}: eigener Block für [data-farbschema="dunkel"] ist überflüssig (dunkel ist Standard)`);
}
if (!dateien.includes("farbschema.js")) fehler("Pflichtdatei fehlt: farbschema.js");
else {
  const fs = text("farbschema.js");
  const modul = readFileSync("src/gemeinsam/kopf/farbschema.js", "utf8");
  if (fs.replace(/\r\n/g, "\n") !== modul.replace(/\r\n/g, "\n")) fehler("farbschema.js: weicht von src/gemeinsam/kopf/farbschema.js ab (nach web/public/farbschema.js kopieren)");
  if (!/localStorage\.getItem\("farbschema"\)/.test(fs) || /document\.cookie|fetch\(|XMLHttpRequest|innerHTML/.test(fs)) fehler("farbschema.js: unerwarteter Inhalt");
}
const kopf = webHtml.slice(0, webHtml.indexOf("</head>"));
const skriptPos = kopf.search(/<script src="\/farbschema\.js"><\/script>/);
const cssPos = kopf.search(/<link rel="stylesheet"/);
if (skriptPos < 0) fehler("index.html: <script src=\"/farbschema.js\"></script> (ohne async/defer/module) fehlt im <head>");
else if (cssPos >= 0 && skriptPos > cssPos) fehler("index.html: farbschema.js steht nach dem Stylesheet (Aufblitzen)");
for (const d of ["favicon.svg", "favicon.ico"]) if (!dateien.includes(d)) fehler(`Pflichtdatei fehlt: ${d}`);

// ---- 7) gemeinsame Kopfleiste ----
for (const f of pruefsummePruefen("src/gemeinsam/kopf")) fehler(`src/gemeinsam/kopf: ${f} (Kopie nicht von Hand ändern, in ../dusberger-com „npm run kopf-verteilen“)`);
if ((webHtml.match(/<header class="dk-kopf"/g) ?? []).length !== 1 || !webHtml.includes('id="vollmenue"')) fehler("index.html: gemeinsame Kopfleiste (header.dk-kopf und #vollmenue) fehlt");
if (/class="leiste"|schema-schalter|schema-knopf/.test(webHtml)) fehler("index.html: alte eigene Kopfleiste bzw. eigener Schalter noch vorhanden");

// ---- 8) Schwärzen: Nachladen und Lizenzen ----
const erkennung = dateien.filter((d) => d.startsWith("assets/erkennung/"));
if (erkennung.length < 2) fehler("assets/erkennung/: Erkennung und Wortlisten fehlen");
const startDateien = [...webHtml.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
for (const d of startDateien.filter((d) => d.endsWith(".js"))) {
  // Feste Einbindung (import … from "…") würde die Erkennung mit der Seite laden; erlaubt ist nur import()
  if (/\bfrom\s*["'`][^"'`]*erkennung\//.test(text(d)) || /Mod 97|ladeWoerterbuecher/.test(text(d))) fehler(`${d}: Erkennung steckt in der Startdatei`);
}
const lizenzDatei = dateien.find((d) => /^assets\/lizenzen-[\w-]+\.js$/.test(d));
if (!lizenzDatei || !/\.\/lizenzen-[\w-]+\.js/.test(startDateien.filter((d) => d.endsWith(".js")).map(text).join(""))) fehler("Lizenzen der Wortlisten (src/lizenzen.ts) fehlen oder werden nicht geladen");
else {
  const s = text(lizenzDatei);
  for (const q of QUELLEN) for (const feld of ["was", "quelle", "stand", "lizenz", "url", "lizenztext"]) {
    if (q[feld] && !s.includes(q[feld])) fehler(`${lizenzDatei}: Angabe „${feld}“ zu „${q.was}“ fehlt`);
  }
}
const paket = "node_modules/personendaten-erkennung";
const lizenztexte = [...readdirSync(`${paket}/lizenztexte`).map((d) => [d, `${paket}/lizenztexte/${d}`]), ["personendaten-erkennung-LICENSE.txt", `${paket}/LICENSE`]];
for (const [name, quelle] of lizenztexte) {
  if (!dateien.includes(`lizenztexte/${name}`)) fehler(`Lizenztext fehlt: lizenztexte/${name}`);
  else if (!readFileSync(join(OUT, "lizenztexte", name)).equals(readFileSync(quelle))) fehler(`lizenztexte/${name}: weicht vom Original im Paket ab`);
}
for (const q of QUELLEN) if (q.lizenztext && !dateien.includes(`lizenztexte/${q.lizenztext}`)) fehler(`„${q.was}“ verweist auf fehlenden Lizenztext ${q.lizenztext}`);

const kb = Math.round(dateien.reduce((s, d) => s + statSync(join(OUT, d)).size, 0) / 1024);
if (probleme.length) {
  console.error(`✗ ${OUT}/ (${dateien.length} Dateien, ${kb} KB) – Prüfung fehlgeschlagen:\n  ` + probleme.join("\n  "));
  process.exit(1);
}
console.log(
  `✓ ${OUT}/ (${dateien.length} Dateien, ${kb} KB): keine externen Ressourcen, keine internen Begriffe, ` +
    `Worker als eigene Datei (${worker[0]}), Service Worker mit vollständiger Dateiliste, kein eval, Schriften und Lizenzen, Farbschema (Standard dunkel), gemeinsame Kopfleiste, Wortlisten nur nachgeladen, deren Lizenzen vollständig.`,
);
