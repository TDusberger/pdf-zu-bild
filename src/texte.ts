// Alle TEXTE der Seite an einer Stelle.
//
// Verwendung:
//  - HTML: ersetzt beim Build die Platzhalter {{name}} in index.html (vite.config.ts)
//  - T:    Texte, die der Code zur Laufzeit braucht (src/main.ts, src/dokumente.ts)
//
// Plattformabhängiges VERHALTEN (Worker-Start, Service Worker, Kopfleiste) steht in src/plattform-web.ts.

export interface Laufzeittexte {
  /** Titel des Reiters bzw. Bereichs für den Download-Ordner (in Meldungen verwendet). */
  titelDownloads: string;
  /** Zeile unter „Zugriff erneuern“. */
  neustartHinweis: string;
  /** Meldung, wenn der Ordnerdialog abgebrochen/abgelehnt wurde. */
  abbruchDownloads: string;
  abbruchFavoriten: string;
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
  /** Hinweis an der Ablage, wenn der Browser keine Ordnerlisten kann (Firefox, Safari). */
  ordnerOhneApi: string;
  tabDownloads: string;
  einrichtung: string;
  dlAendernTitel: string;
  dlUnterordner: string;
  favAendernTitel: string;
  favUnterordner: string;
  fuss: string;
}

export const HTML: Htmltexte = {
  // Pfade relativ zur Seite (base = /, Subdomain pdf.dusberger.com); Dateien liegen in web/public
  // Eigene Farben (Petrol & Kupfer), Schriften wie www.dusberger.com; nur helles Erscheinungsbild (seit
  // Auftrag 09 der Startseite kein Dunkelmodus, kein farbschema.js). Die Gestaltung steht in src/web.css
  // und wird nur von plattform-web.ts geladen. theme-color: Seitengrund der gemeinsamen Kopfleiste.
  // Favicon „Schlüsselloch“ wie www.dusberger.com; die App-Icons (Manifest) bleiben werkzeugeigen.
  kopfZusatz: `<meta name="description" content="PDF-Seiten als Bilder kopieren oder speichern – die Verarbeitung erfolgt vollständig im Browser." />
  <meta name="color-scheme" content="light" />
  <meta name="theme-color" content="#f2f3f2" />
  <link rel="preload" href="/src/fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/src/fonts/source-serif-4-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="./icon-192.png" />`,
  // Gemeinsame Kopfleiste wie www.dusberger.com: {{kopfleiste}} setzt vite.config.ts beim Build mit
  // kopfHtml({ sprache: "de", aktuell: "pdf-zu-bild" }) aus src/gemeinsam/kopf/kopf.ts ein. Der Sprung-Link
  // gehört zur Seite; das <header class="kopf"> (Titel + Einleitung) folgt direkt dahinter.
  kopfVor: `<a class="springen" href="#haupt">Zum Inhalt springen</a>
    {{kopfleiste}}
    `,
  hauptAttribute: ` id="haupt" tabindex="-1"`,
  // Sichtbar nur zusammen mit der Werkzeugleiste (also sobald eine PDF geladen ist), siehe web.css
  pruefHinweis: `
      <p id="pruefHinweis" class="pruef-hinweis">Prüfen Sie die Ergebnisse, bevor Sie sie weitergeben.</p>`,
  untertitel:
    "PDF-Seiten als Bilder kopieren oder speichern – etwa zum Einfügen in Briefe, Word-Dokumente oder E-Mails. Ihre Dateien verlassen diesen Rechner nicht.",
  ordnerOhneApi: `<p id="ordnerOhneApi" class="hinweis" hidden>Ordnerlisten nur in Edge/Chrome verfügbar.</p>`,
  tabDownloads: "Downloads",
  einrichtung: `<ol>
                <li>Im Download-Ordner einen <b>Unterordner</b> anlegen, z.&nbsp;B. <b>Downloads\\PDF</b>.</li>
                <li>In den Browser-Einstellungen unter <b>Downloads → Speicherort</b> diesen Unterordner wählen. Heruntergeladene PDFs landen dann automatisch dort.</li>
                <li>Hier unter <b>Downloads</b> auf <b>Ordner verbinden</b> klicken und den Unterordner wählen.</li>
                <li><b>Favoriten:</b> einen beliebigen eigenen Ordner für häufig gebrauchte Dokumente anlegen, z.&nbsp;B. <b>Dokumente\\Vorlagen</b> oder einen Ordner auf einem Netzlaufwerk, und unter <b>Favoriten</b> → <b>Ordner verbinden</b> wählen.</li>
              </ol>
              <p class="hinweis"><b>Immer einen Unterordner wählen:</b> <i>Downloads</i>, <i>Dokumente</i> und <i>Desktop</i> selbst lässt der Browser nicht zu.</p>
              <p class="hinweis"><b>Freigabe:</b> Der Browser fragt bei einem neuen Besuch ggf. erneut nach dem Zugriff – dann auf <b>Zugriff erneuern</b> klicken und <b>Zulassen</b> bestätigen. Die Ordner werden nur gelesen; es wird nichts hochgeladen.</p>`,
  dlAendernTitel: "Bitte einen Unterordner wählen, z. B. Downloads\\PDF – den Download-Ordner selbst lässt der Browser nicht zu.",
  dlUnterordner: "Bitte einen Unterordner wählen, z.&nbsp;B. <b>Downloads\\PDF</b> – den Download-Ordner selbst lässt der Browser nicht zu.",
  favAendernTitel: "Bitte einen eigenen Unterordner wählen, z. B. Dokumente\\Vorlagen.",
  favUnterordner: "Bitte einen eigenen Unterordner wählen, z.&nbsp;B. <b>Dokumente\\Vorlagen</b> – Hauptordner wie <i>Dokumente</i> lässt der Browser nicht zu.",
  // Fußzeile wie www.dusberger.com (© Jahr, Impressum, Datenschutz) plus Lizenzen und der eigene Satz zur
  // lokalen Verarbeitung. {{jahr}}, {{lizenztext}}, {{lizenzInter}}, {{lizenzSourceSerif}}, {{lizenzOutfit}} und {{quellcode}}
  // (Link „Quellcode (MIT)“, Adresse aus dem Kopf-Modul apps.ts) setzt der Build ein (vite.config.ts).
  fuss: `<footer class="fuss fuss-web">
    <div class="fuss__innen">
      <div class="fuss__links">
        <p class="fuss__text"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2"/></svg><span>Verarbeitung lokal im Browser – keine Übertragung, kein Tracking.</span></p>
        <div class="fuss__offen">
        <details id="lizenzen" class="lizenzen">
          <summary>Lizenzen</summary>
          <ul class="lizenzliste">
            <li><p>Dieses Werkzeug enthält <b>pdf.js</b> (pdfjs-dist {{pdfjsVersion}}), © Mozilla Foundation, lizenziert unter der
              <b>Apache License 2.0</b>. pdf.js liefert keine NOTICE-Datei mit; der Lizenztext folgt vollständig.</p>
              <pre class="lizenztext">{{lizenztext}}</pre></li>
            <li><p><b>Inter</b> (Schrift, lokal mitgeliefert) – SIL Open Font License 1.1</p>
              <pre class="lizenztext">{{lizenzInter}}</pre></li>
            <li><p><b>Source Serif 4</b> (Schrift, lokal mitgeliefert) – SIL Open Font License 1.1</p>
              <pre class="lizenztext">{{lizenzSourceSerif}}</pre></li>
            <li><p><b>Outfit</b> (Schrift der Marke in der Kopfleiste, lokal mitgeliefert) – SIL Open Font License 1.1</p>
              <pre class="lizenztext">{{lizenzOutfit}}</pre></li>
          </ul>
          <p>Weitere Abhängigkeiten sind im ausgelieferten Code nicht enthalten.</p>
        </details>
        {{quellcode}}
        </div>
      </div>
      <div class="fuss__rechts">
        <p class="fuss__copy">© {{jahr}} Thorsten Dusberger</p>
        <nav class="fuss__nav" aria-label="Rechtliches">
          <a href="https://www.dusberger.com/impressum/" target="_blank" rel="noopener">Impressum</a>
          <a href="https://www.dusberger.com/datenschutz/" target="_blank" rel="noopener">Datenschutz</a>
        </nav>
      </div>
    </div>
  </footer>`,
};

/** Texte, die der Code zur Laufzeit braucht (Meldungen, Reitertitel). */
export const T: Laufzeittexte = {
  titelDownloads: "Downloads",
  neustartHinweis: "Der Browser fragt ggf. bei jedem Besuch einmal nach – einfach zulassen.",
  abbruchDownloads:
    "Kein Ordner verbunden. Der Browser lässt den Download-Ordner selbst nicht zu – bitte einen Unterordner wählen, " +
    "z. B. Downloads\\PDF (vorher anlegen, siehe „Einrichtung“).",
  abbruchFavoriten:
    "Kein Ordner verbunden. Der Browser lässt Hauptordner wie Dokumente, Desktop oder Downloads selbst nicht zu – " +
    "bitte einen eigenen Unterordner wählen, z. B. Dokumente\\Vorlagen (siehe „Einrichtung“).",
  kopierHinweis:
    "Kopieren in die Zwischenablage ist hier nicht möglich (der Browser unterstützt das Kopieren von Bildern nicht oder blockiert den Zugriff). " +
    "Bitte stattdessen „Als PNG speichern“ verwenden und das Bild aus der Datei einfügen.",
  kopiert: "In die Zwischenablage kopiert – jetzt mit Strg+V einfügen.",
};
