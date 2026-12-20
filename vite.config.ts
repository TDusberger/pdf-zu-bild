import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { HTML } from "./src/texte.ts";
// Gemeinsame Kopfleiste (Kopie aus ../dusberger-com, nicht von Hand ändern) – für {{kopfleiste}}
import { kopfHtml, quellcodeLinkHtml } from "./src/gemeinsam/kopf/kopf.ts";

const WURZEL = import.meta.dirname;

// npm run build → dist-web/ (öffentlich unter https://pdf.dusberger.com/, Wurzel „/“, Hosting auf Vercel)
export default defineConfig({
  base: "/",
  publicDir: "web/public",
  resolve: {
    // Plattformabhängiges Verhalten (Worker-Start, Service Worker, Kopfleiste)
    alias: { "#plattform": resolve(WURZEL, "src/plattform-web.ts") },
  },
  plugins: [texteEinsetzen(), serviceWorkerErzeugen()],
  build: {
    target: "esnext",
    outDir: "dist-web",
    emptyOutDir: true,
    assetsInlineLimit: 0, // nichts als data:-URL einbetten (CSP, Worker als eigene Datei)
    modulePreload: false,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Worker (.mjs) als .js ausliefern – dafür kennt jeder Webserver den MIME-Typ
        assetFileNames: (info) =>
          info.names[0]?.endsWith(".mjs") ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]",
      },
    },
  },
});

function htmlMaskieren(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

/** Ersetzt {{name}} in index.html durch die Texte aus src/texte.ts. Unbekannte Platzhalter = Build-Fehler. */
function texteEinsetzen(): Plugin {
  const html = HTML as unknown as Record<string, string>;
  const pdfjs = resolve(WURZEL, "node_modules/pdfjs-dist");
  const zusatz: Record<string, string> = {
    pdfjsVersion: JSON.parse(readFileSync(join(pdfjs, "package.json"), "utf8")).version,
    lizenztext: htmlMaskieren(readFileSync(join(pdfjs, "LICENSE"), "utf8").trim()),
    // Schriften (src/fonts, aus ../dusberger-com übernommen)
    lizenzInter: htmlMaskieren(readFileSync(resolve(WURZEL, "src/fonts/OFL-Inter.txt"), "utf8").trim()),
    lizenzSourceSerif: htmlMaskieren(readFileSync(resolve(WURZEL, "src/fonts/OFL-Source-Serif-4.txt"), "utf8").trim()),
    // Kopfleiste wie www.dusberger.com (Logo, „Werkzeuge ▾“, Über mich, Kontakt, Hell/Dunkel, Handy-Menü)
    kopfleiste: kopfHtml({ sprache: "de", aktuell: "pdf-zu-bild" }),
    // Jahr in der Fußzeile („© <Jahr> Thorsten Dusberger“), beim Build eingesetzt wie auf der Startseite
    jahr: String(new Date().getFullYear()),
    // Link „Quellcode (MIT)“ auf das öffentliche Repository (Adresse aus apps.ts)
    quellcode: quellcodeLinkHtml("pdf-zu-bild"),
  };
  const ersetzen = (s: string): string =>
    s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => {
      if (k in html) return ersetzen(html[k]);
      if (k in zusatz) return zusatz[k];
      throw new Error(`Unbekannter Platzhalter ${m} in index.html`);
    });
  return { name: "seitentexte", transformIndexHtml: { order: "pre", handler: ersetzen } };
}

/**
 * Erzeugt dist-web/sw.js aus web/sw.js: Liste aller eigenen Dateien (Precache) und eine
 * Versionskennung aus deren Inhalt. Neue Version = neuer Cache-Name → Update beim nächsten Öffnen.
 */
function serviceWorkerErzeugen(): Plugin {
  let outDir = "";
  return {
    name: "service-worker",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const dateien: string[] = [];
      const sammeln = (ordner: string) => {
        for (const e of readdirSync(ordner, { withFileTypes: true })) {
          const p = join(ordner, e.name);
          if (e.isDirectory()) sammeln(p);
          else if (e.name !== "sw.js" && !e.name.startsWith(".")) dateien.push(relative(outDir, p).replaceAll("\\", "/"));
        }
      };
      sammeln(outDir);
      dateien.sort();
      const hash = createHash("sha256");
      for (const d of dateien) hash.update(d).update(readFileSync(join(outDir, d)));
      const version = hash.digest("hex").slice(0, 12);
      const vorlage = readFileSync(resolve(WURZEL, "web/sw.js"), "utf8");
      const sw = vorlage
        .replace("self.__VERSION__", JSON.stringify(version))
        .replace("self.__DATEIEN__", JSON.stringify(dateien));
      if (sw === vorlage) throw new Error("web/sw.js: Platzhalter nicht gefunden");
      writeFileSync(join(outDir, "sw.js"), sw);
    },
  };
}
