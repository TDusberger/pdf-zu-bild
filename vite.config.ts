import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { HTML } from "./src/texte.ts";
// Gemeinsame Kopfleiste (Kopie aus ../dusberger-com, nicht von Hand ändern) – für {{kopfleiste}}
import { fussHtml, kopfHtml } from "./src/gemeinsam/kopf/kopf.ts";

const WURZEL = import.meta.dirname;

// npm run build → dist-web/ (öffentlich unter https://pdf.dusberger.com/, Wurzel „/“, Hosting auf Vercel)
export default defineConfig({
  base: "/",
  publicDir: "web/public",
  resolve: {
    // Plattformabhängiges Verhalten (Worker-Start, Service Worker, Kopfleiste)
    alias: { "#plattform": resolve(WURZEL, "src/plattform-web.ts") },
  },
  plugins: [vorladehelferErsetzen(), texteEinsetzen(), lizenztexteKopieren(), serviceWorkerErzeugen()],
  build: {
    target: "esnext",
    outDir: "dist-web",
    emptyOutDir: true,
    assetsInlineLimit: 0, // nichts als data:-URL einbetten (CSP, Worker als eigene Datei)
    modulePreload: false,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Erkennung und Wortlisten in einen eigenen Ordner: Der Service Worker lädt sie nicht vorab (NACHLADEN)
        // (src/schwaerzen/erkennung.ts gibt nur den benutzten Teil der Erkennung weiter und gehört mit in den Ordner)
        chunkFileNames: (c) =>
          /\/personendaten-erkennung\/|\/src\/schwaerzen\/erkennung\.ts$/.test(c.facadeModuleId ?? "") ? "assets/erkennung/[name]-[hash].js" : "assets/[name]-[hash].js",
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
    lizenzOutfit: htmlMaskieren(readFileSync(resolve(WURZEL, "src/fonts/OFL-Outfit.txt"), "utf8").trim()),
    // Kopfleiste wie www.dusberger.com (Logo, „Werkzeuge ▾“, Quellcode, Über mich, Kontakt, Handy-Menü)
    kopfleiste: kopfHtml({ sprache: "de", aktuell: "pdf-zu-bild" }),
  };
  const ersetzen = (s: string): string =>
    s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => {
      // Gemeinsame Fußzeile aus dem Kopf-Modul (Hinweis lokal, ©, Impressum, Datenschutz, Quellcode (MIT), Lizenzen)
      if (k === "fuss") return fussHtml({ aktuell: "pdf-zu-bild", lizenzen: ersetzen(html.lizenzen) });
      if (k in html) return ersetzen(html[k]);
      if (k in zusatz) return zusatz[k];
      throw new Error(`Unbekannter Platzhalter ${m} in index.html`);
    });
  return { name: "seitentexte", transformIndexHtml: { order: "pre", handler: ersetzen } };
}

/**
 * Vite umhüllt jedes import() mit einem Helfer (rund 2 KB in der Startdatei), der Stylesheets und Module vorlädt.
 * Beides wird hier nicht gebraucht (modulePreload: false, kein nachgeladener Teil bringt importiertes CSS mit).
 */
function vorladehelferErsetzen(): Plugin {
  return {
    name: "vorladehelfer",
    apply: "build",
    enforce: "pre",
    load: (id) => (id === "\0vite/preload-helper.js" ? "export const __vitePreload = (laden) => laden();" : undefined),
  };
}

/** Lizenztexte aus personendaten-erkennung und pdf-textaufbereitung nach dist-web/lizenztexte/ (verlinkt aus src/lizenzen.ts). */
function lizenztexteKopieren(): Plugin {
  let ziel = "";
  return {
    name: "lizenztexte",
    apply: "build",
    configResolved(c) {
      ziel = resolve(c.root, c.build.outDir, "lizenztexte");
    },
    writeBundle() {
      const paket = resolve(WURZEL, "node_modules/personendaten-erkennung");
      mkdirSync(ziel, { recursive: true });
      for (const d of readdirSync(join(paket, "lizenztexte"))) copyFileSync(join(paket, "lizenztexte", d), join(ziel, d));
      copyFileSync(join(paket, "LICENSE"), join(ziel, "personendaten-erkennung-LICENSE.txt"));
      copyFileSync(resolve(WURZEL, "node_modules/pdf-textaufbereitung/LICENSE"), join(ziel, "pdf-textaufbereitung-LICENSE.txt"));
    },
  };
}

/** Dateien, die der Service Worker erst beim ersten Gebrauch zwischenspeichert (nicht vorab). */
const NACHLADEN = /^(assets\/erkennung|lizenztexte)\//;

/**
 * Erzeugt dist-web/sw.js aus web/sw.js: Listen aller eigenen Dateien (Precache und Nachladen) und eine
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
        .replace("self.__DATEIEN__", JSON.stringify(dateien.filter((d) => !NACHLADEN.test(d))))
        .replace("self.__NACHLADEN__", JSON.stringify(dateien.filter((d) => NACHLADEN.test(d))));
      if (/self\.__\w+__/.test(sw)) throw new Error("web/sw.js: Platzhalter nicht ersetzt");
      writeFileSync(join(outDir, "sw.js"), sw);
    },
  };
}
