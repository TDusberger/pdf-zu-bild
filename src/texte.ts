// Alle TEXTE der Seite an einer Stelle.
//
// Verwendung:
//  - HTML: ersetzt beim Build die Platzhalter {{name}} in index.html (vite.config.ts)
//  - T:    Texte, die der Code zur Laufzeit braucht (src/main.ts)
//
// Plattformabhängiges VERHALTEN (Worker-Start, Service Worker, Kopfleiste) steht in src/plattform-web.ts.

export interface Laufzeittexte {
  /** Kopieren nicht möglich → auf Speichern verweisen. */
  kopierHinweis: string;
  kopiert: string;
}

export interface Htmltexte {
  kopfZusatz: string;
  /** Vor dem Seitentitel: Sprung-Link und gemeinsame Kopfleiste aus src/gemeinsam/kopf. */
  kopfVor: string;
  /** Attribute des <main>-Elements (Sprungziel). */
  hauptAttribute: string;
  /** Nach der Werkzeugleiste: Hinweis „Ergebnisse prüfen“ (wie bei metadaten). */
  pruefHinweis: string;
  untertitel: string;
  /**
   * Inhalt von „Lizenzen“ in der gemeinsamen Fußzeile (fussHtml aus src/gemeinsam/kopf, eingesetzt für {{fuss}}
   * in vite.config.ts). src/lizenzen.ts ergänzt beim Aufklappen die Wortlisten aus personendaten-erkennung.
   */
  lizenzen: string;
}

export const HTML: Htmltexte = {
  // Pfade relativ zur Seite (base = /, Subdomain pdf.dusberger.com); Dateien liegen in web/public
  // Farben und Schriften wie www.dusberger.com (Schieferblau, Outfit/Inter, Auftrag 10); nur helles Erscheinungsbild (seit
  // Auftrag 09 der Startseite kein Dunkelmodus, kein farbschema.js). Die Gestaltung steht in src/web.css
  // und wird nur von plattform-web.ts geladen. theme-color: Seitengrund der gemeinsamen Kopfleiste.
  // Favicon und App-Icons (Manifest): eigenes Icon (Auftrag 11) – Schlüsselloch mit Abzeichen „Bild“,
  // Favicon vereinfacht (nur das Bild-Zeichen); erzeugt in ../dusberger-com (npm run werkzeug-icons).
  kopfZusatz: `<meta name="description" content="PDF-Seiten als Bilder kopieren oder speichern – die Verarbeitung erfolgt vollständig im Browser." />
  <meta name="color-scheme" content="light" />
  <meta name="theme-color" content="#f2f3f2" />
  <link rel="preload" href="/src/fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/src/fonts/outfit-latin-300-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />`,
  // Gemeinsame Kopfleiste wie www.dusberger.com: {{kopfleiste}} setzt vite.config.ts beim Build mit
  // kopfHtml({ sprache: "de", aktuell: "pdf-zu-bild" }) aus src/gemeinsam/kopf/kopf.ts ein. Der Sprung-Link
  // gehört zur Seite; Titel und Unterzeile stehen am Anfang von <main> (dk-seitenkopf, wie in allen Werkzeugen).
  kopfVor: `<a class="springen" href="#haupt">Zum Inhalt springen</a>
    {{kopfleiste}}
    `,
  // Seitenrahmen aus dem Kopf-Modul: Breite (dk-inhalt) und Abstände (dk-haupt) wie in allen Werkzeugen
  hauptAttribute: ` id="haupt" class="dk-inhalt dk-haupt" tabindex="-1"`,
  // Sichtbar nur zusammen mit der Werkzeugleiste (also sobald eine PDF geladen ist), siehe web.css
  pruefHinweis: `
      <p id="pruefHinweis" class="pruef-hinweis">Prüfen Sie die Ergebnisse, bevor Sie sie weitergeben.</p>`,
  untertitel:
    "PDF-Seiten als Bilder kopieren oder speichern – etwa zum Einfügen in Briefe, Word-Dokumente oder E-Mails. Ihre Dateien verlassen diesen Rechner nicht.",
  // {{pdfjsVersion}}, {{lizenztext}}, {{lizenzInter}} und {{lizenzOutfit}} setzt der Build ein (vite.config.ts)
  lizenzen: `<ul class="lizenzliste">
            <li><p>Dieses Werkzeug enthält <b>pdf.js</b> (pdfjs-dist {{pdfjsVersion}}), © Mozilla Foundation, lizenziert unter der
              <b>Apache License 2.0</b>. pdf.js liefert keine NOTICE-Datei mit; der Lizenztext folgt vollständig.</p>
              <pre class="lizenztext">{{lizenztext}}</pre></li>
            <li><p><b>Inter</b> (Schrift, lokal mitgeliefert) – SIL Open Font License 1.1</p>
              <pre class="lizenztext">{{lizenzInter}}</pre></li>
            <li><p><b>Outfit</b> (Schrift der Überschriften und der Marke in der Kopfleiste, lokal mitgeliefert) – SIL Open Font License 1.1</p>
              <pre class="lizenztext">{{lizenzOutfit}}</pre></li>
          </ul>
          <p>Weitere Abhängigkeiten sind im ausgelieferten Code nicht enthalten.</p>`,
};

/** Texte, die der Code zur Laufzeit braucht (Meldungen, Reitertitel). */
export const T: Laufzeittexte = {
  kopierHinweis:
    "Kopieren in die Zwischenablage ist hier nicht möglich (der Browser unterstützt das Kopieren von Bildern nicht oder blockiert den Zugriff). " +
    "Bitte stattdessen „Als PNG speichern“ verwenden und das Bild aus der Datei einfügen.",
  kopiert: "In die Zwischenablage kopiert – jetzt mit Strg+V einfügen.",
};
