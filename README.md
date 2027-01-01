# PDF zu Bild

Zum Ausprobieren: [pdf.dusberger.com](https://pdf.dusberger.com) – weitere Werkzeuge finden Sie auf [www.dusberger.com](https://www.dusberger.com).

Werkzeug für **https://pdf.dusberger.com/**, das PDF-Seiten in PNG-Bilder umwandelt – etwa um sie in Briefe, Word-Dokumente oder E-Mails einzufügen, die nur Bilder akzeptieren. Die Verarbeitung läuft vollständig im Browser (pdf.js): Es gibt keinen Server-Code, keine Uploads, kein Tracking. Nach dem ersten Besuch funktioniert das Werkzeug auch offline (Service Worker).

## Bedienung

1. https://pdf.dusberger.com/ öffnen (oder die installierte App).
2. PDF in das Feld **„PDF hierher ziehen oder auswählen“** ziehen oder **PDF auswählen…** klicken. Alle Seiten erscheinen als Vorschau; das Feld schrumpft danach auf eine schmale Zeile mit Dateiname und Seitenzahl (zum Öffnen einer anderen PDF einfach erneut ziehen oder klicken).
3. Pro Seite:
   - **In Zwischenablage kopieren** → anschließend im Zielprogramm mit `Strg+V` einfügen.
   - **Als PNG speichern** → Datei `<pdfname>_S01.png` im Download-Ordner.
4. **Alle Seiten speichern** speichert jede Seite als eigene PNG-Datei. Edge/Chrome fragen dabei nach einem Zielordner; ist das nicht möglich, landen die Dateien im Download-Ordner (ggf. „Mehrere Downloads zulassen“ bestätigen).
5. Seiten über die Kästchen auswählen, dann **Auswahl kopieren** bzw. **Auswahl speichern**. Mit **„Ausgewählte Seiten untereinander zu einem Bild zusammenfügen“** entsteht daraus ein einziges Bild (`<pdfname>_S01-S03.png`).

### Schwärzen

- **Von Hand:** Auf der Seite **Schwärzen** klicken und mit Maus oder Finger ein Rechteck aufziehen. Es lässt sich verschieben, an den Ecken in der Größe ändern und löschen (auch mit `Entf`). Mit der Tastatur: **Einfügen**, dann Pfeiltasten (verschieben) und Umschalt+Pfeiltasten (Größe). Auf dem Handy schaltet **Aufziehen** zwischen Zeichnen und Verschieben der Ansicht um.
- **Vorschläge:** Beim ersten Öffnen von **Schwärzen** sucht das Tool einmal im ganzen Dokument nach Namen, Daten, Adressen, Nummern usw. **Die Vorschläge gelten erst auf den Seiten, deren Editor Sie geöffnet haben**, auch beim Blättern mit **‹** und **›**. Dort sind sie zunächst alle angenommen. **Fertig** oder `Esc` schließt den Editor, der Stand bleibt erhalten. Seiten, die nie im Editor offen waren, bleiben ungeschwärzt.
- Jeder Vorschlag nennt Typ und Begründung und lässt sich einzeln, je Angabe oder je Typ zurücknehmen und wieder annehmen; die letzten beiden wirken auf alle bereits geöffneten Seiten. **Erneut suchen** wiederholt die Suche; Zurückgenommenes und Rechtecke von Hand bleiben, wie sie sind.
- **Unsichere Vorschläge** (etwa ein Vorname allein oder eine Nummer nach einem unbekannten Etikett) sind wie alle anderen angenommen, im Editor aber gelb umrandet und mit „Unsicher“ beschriftet. Der Tooltip nennt Begründung und Sicherheit, die Übersicht je Typ „davon … unsicher“. **Unsichere prüfen** springt der Reihe nach zu ihnen und zu ungeprüften Tabellen (siehe unten), auch auf andere Seiten; eine angesprungene Seite gilt als geöffnet. Eine Stufe, die das Paket künftig neu einführt, gilt ebenfalls als unsicher und wird nie weggelassen.
- **Tabellen, die nicht sicher gelesen werden konnten** (Spalten im Kopf nur ein Leerzeichen auseinander, oder eine Tabelle ohne Kopfzeile oben auf der Seite, vermutlich fortgesetzt von der Seite davor): Die Fläche ist im Editor violett markiert, oben in der Leiste steht „Diese Tabelle konnte nicht sicher gelesen werden. Namen darin können fehlen. Bitte prüfen.“ Zur Wahl stehen **Ganzen Block schwärzen** und **Geprüft, so lassen**. Bis jede solche Tabelle einer Seite entschieden ist, sind Kopieren und Speichern dieser Seite gesperrt: Die Kachel sagt, was fehlt, und der Knopf springt in den Editor zur ersten offenen Tabelle. Die Texte gibt es auf Deutsch und Englisch (nach der Sprache der Seite).
- **Art des Dokuments:** „Medizinisch“ ist vorgewählt. „Allgemein“ (Miet-, Schul-, Kunden- und Rechtssachen) sucht neu; Personen heißen dann meist nur „Person“. Ihre Entscheidungen bleiben. Die Einstellung gilt bis zum Neuladen der Seite und wird nicht gespeichert.
- Der Knopf an jeder Seite zeigt, wie viele Schwärzungen dort gelten (z. B. **6 Schwärzungen – bearbeiten**). Über den Seiten steht, welche Seiten geschwärzt sind und welche nicht.
- **Warnung:** Sind beim Kopieren oder Speichern mehrerer Seiten nur einige davon geschwärzt, fragt das Tool vorher nach.
- Kopieren und Speichern brennen alle geltenden Schwärzungen deckend schwarz in die Bildpunkte ein; unter dem Balken bleibt nichts erhalten.
- Schwärzungen gelten nur für die geladene PDF und werden nicht gespeichert.

> **Vorschläge sind unvollständig.** Prüfen Sie jede Seite, bevor Sie das Ergebnis weitergeben. Nicht erkannt wird Text in Bildern und Scans („Keine Textebene“), in Stempeln, Handschrift, ausgefüllten Formularfeldern und Textanmerkungen. Der Name der PDF-Datei steht auch im Namen der gespeicherten Bilder.

Die Suche läuft im Browser ([personendaten-erkennung](https://github.com/TDusberger/personendaten-erkennung), Version 1.6.2). Beim ersten Gebrauch lädt sie rund 0,8 MB Wortlisten vom selben Server, danach geht sie auch offline. Klappt das Laden nicht, nach Prüfen der Verbindung **Erneut suchen** wählen; die Seite muss dafür nicht neu geladen werden. Familienstand und Staatsangehörigkeit werden als „Persönliches Merkmal“ vorgeschlagen, wenn sie als Feld dastehen (Lebenslauf, Personalbogen), nicht in Anamnese oder Fließtext.

**Tabellen:** Spalten werden auch bei sehr engem Abstand erkannt (getestet ab 2 pt, mit und ohne Rahmenlinien, rechtsbündige Zahlen wie aus Excel, Zellen über mehrere Zeilen). Werte bekommen den Typ ihrer Spalte, z. B. Personal- oder Fallnummer, auch wenn Zellen davor leer sind (in Tabellen mit Kopf, mindestens drei Spalten und zwei Zeilen darunter; dieselbe Regel wie im Anonymisierer und im Anonymitäts-Check). Den Seitentext mit Zeilen, Spalten und Tabellenzellen setzt [pdf-textaufbereitung](https://github.com/TDusberger/pdf-textaufbereitung) zusammen (Version 1.1.1), das auch Anonymisierer und Anonymitäts-Check nutzen. Ein Name, der in seiner Zelle umbricht, gehört zu seiner Tabellenzeile und ist ein Vorschlag mit einem Balken je Zeile. Eine Bemerkung, die Edge erst nach der nächsten Zelle weiterschreibt, bleibt eine eigene Zeile. Rückmeldungen zur Textaufbereitung stehen in [TEXTAUFBEREITUNG-RUECKMELDUNG.md](TEXTAUFBEREITUNG-RUECKMELDUNG.md).

### Früherer Bereich „Dokumente aus Ordnern“

Bis Auftrag 13 gab es oben einen Bereich mit Ordnerlisten (Downloads, Favoriten, Suche, Ordner verbinden). Er ist entfallen; es gibt nur noch das eine Feld zum Öffnen. Früher gespeicherte Ordner-Freigaben (IndexedDB „pdf-zu-bild“) und die zugehörigen Merker im localStorage löscht das Werkzeug beim ersten Start einmalig.

### Einstellungen

Der Bereich **Einstellungen** ist standardmäßig zugeklappt. Die Kopfzeile zeigt die aktuellen Werte, z. B. „150 dpi · Ränder abschneiden · ohne Zusammenfügen“. Einstellungen und der Auf-/Zugeklappt-Zustand beider Bereiche werden im Browser gemerkt.

| Einstellung | Wirkung |
|---|---|
| Auflösung | 100 / **150** / 200 / 300 dpi. Höher = schärfer, aber größere Bilder. |
| Zielbreite einer vollen Seite (Pixel) | Optional. Die **volle** Seitenbreite wird auf diesen Wert gebracht (die dpi-Einstellung wird dann nicht verwendet). Alle Seiten haben so dieselbe Schriftgröße; zugeschnittene Bilder sind entsprechend schmaler. |
| Weiße Ränder abschneiden | Standard an. Entfernt weiße Seitenränder, ca. 1 mm Rand bleibt stehen. |

Falls das Kopieren in die Zwischenablage blockiert wird (z. B. durch Browser- oder Firmenrichtlinien) oder der Browser keine Bilder kopieren kann, erscheint ein Hinweis – dann **Als PNG speichern** verwenden und die Datei im Zielprogramm einfügen.

## Entwicklung & Build

Voraussetzung: Node.js 24 (wie auf Vercel, `engines` in `package.json`; mindestens 22.18, weil das Build-Prüfskript eine .ts-Datei direkt importiert).

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # Typprüfung + Build + Prüfung → dist-web/
npm run build:web  # dasselbe (diesen Namen nutzt Vercel, siehe vercel.json)
```

Technik: Vite, TypeScript (ohne Framework), [pdf.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist`). Der pdf.js-Worker wird unverändert als eigene Datei ausgeliefert und als Modul-Worker gestartet; das passt zur Content-Security-Policy (`worker-src 'self'`, keine Blob-URLs).

| Datei | Zweck |
|---|---|
| `index.html` | Seitengerüst mit Platzhaltern `{{name}}` |
| `src/texte.ts` | **alle** Texte: Platzhalter in `index.html` (`HTML`) und Laufzeittexte (`T`) |
| `src/main.ts`, `src/pdf.ts`, `src/bild.ts` | Programm: Seiten rendern, Bilder erzeugen |
| `src/zuschnitt.ts` | Ränder abschneiden, Seiten zusammenfügen (nachgeladen) |
| `src/schwaerzen/` | Schwärzen, nachgeladen mit der ersten PDF: `text.ts` (Seitentext und Zuordnung zu Rechtecken über pdf-textaufbereitung), `vorschlaege.ts`, `modell.ts`, `editor.ts`, `index.ts` (Übersicht, Einbrennen), eigene Texte in `texte.ts` |
| `src/lizenzen.ts` | Quellen und Lizenzen der Wortlisten in der Fußzeile, geladen beim Aufklappen |
| `src/plattform-web.ts` | Worker-Start, Service Worker, Kopfleiste; `vite.config.ts` bindet die Datei als `#plattform` ein |
| `src/style.css`, `src/web.css` | Grundgestaltung bzw. Rahmen, Farben und Schriften wie www.dusberger.com |
| `src/gemeinsam/kopf/` | gemeinsame Kopfleiste (Kopie aus `../dusberger-com`, nicht von Hand ändern) |
| `src/fonts/` | Schriften Inter und Outfit mit Lizenztexten (SIL OFL 1.1) |
| `web/public/` | Manifest, Icons (eigenes Icon aus `../dusberger-com/docs/icons/pdf-zu-bild`, übernommen mit `npm run icons`) |
| `web/sw.js` | Vorlage des Service Workers; der Build setzt Dateiliste und Version ein |
| `vercel.json` | Vercel-Build-Einstellungen, Sicherheits-Header (CSP usw.) und Cache-Regeln |
| `scripts/check-build-web.mjs` | Prüfung nach dem Build (siehe [Bauen](#bauen)) |
| `scripts/interne-begriffe.mjs` | Sperrliste für Begriffe, die im Projekt nicht vorkommen sollen (nur SHA-256-Prüfsummen) |

## Tests

```bash
npm test        # baut zuerst (pretest), dann alle automatisierten Tests
```

Voraussetzung: Microsoft Edge ist installiert. Die Tests nutzen Playwright (`playwright-core`, devDependency) mit dem installierten Edge (`channel: 'msedge'`). Es wird kein Browser heruntergeladen. Laufzeit etwa 1 Minute. Die vier Gruppen laufen nebeneinander in eigenen Prozessen, eine einzelne startet `node tests/alle.mjs schwaerzen` (oder `web`, `feinheiten`, `wechsel`). Bei einem Fehlschlag endet `npm test` mit Exit-Code 1 und listet die fehlgeschlagenen Prüfungen.

**Sicherheit:** Edge läuft immer **headless**, es öffnet sich kein Fenster. Alle nativen Datei- und Ordnerdialoge (`showDirectoryPicker` für „Alle Seiten speichern“ usw.) sind durch Attrappen ersetzt, kein Test wartet auf Eingaben. Testdaten entstehen nur unter `tests/.tmp` (in `.gitignore`, wird bei jedem Lauf neu angelegt). Die Test-PDFs erzeugen die Tests selbst. Der headless-Edge nutzt eine eigene Zwischenablage, die Windows-Zwischenablage bleibt unberührt.

| Testgruppe (Datei) | Läuft über | Deckt ab |
|---|---|---|
| Web-Variante (`tests/web.test.mjs`) | `http://127.0.0.1/` (lokaler Server `tests/vercel-server.mjs` liefert `dist-web` unter „/“ aus und wendet die Header aus `vercel.json` mit `@vercel/routing-utils` an, wie Vercel) | Laden, Umwandeln, Speichern, Kopieren unter **aktiver CSP** (Verstöße → Fehlschlag), PDF mit JPEG-Foto, neutrale Texte (keine Begriffe der Sperrliste in `dist-web` und in den Quelltexten), Fußzeile/Lizenzen, Service Worker registriert, Offline-Laden und -Umwandeln, Update erst beim nächsten Öffnen, ein Feld zum Öffnen (kein Ordner-Bereich mehr, Aufräumen alter Ordner-Freigaben), Firefox/Safari nachgestellt (ohne Ordner-API, ohne `ClipboardItem`), Service Worker mit Scope „/“, Fußzeilen-Links auf https://www.dusberger.com/…, nur Anfragen nach eigenen Dateien, `vercel.json` (Build-Einstellungen, Header, Cache-Regeln, keine `.htaccess`), nur helles Erscheinungsbild, Kopfleiste |
| Auftrag 08 (`tests/feinheiten.test.mjs`) | `http://127.0.0.1/` (wie Web-Variante) | Aufklappmenü deckend (Alpha = 1, liegt über der Überschrift), Fußzeile am unteren Fensterrand bei kurzem Inhalt (ohne PDF, 1920×950; bündig auf 1 px bei 375×1600, 1280×900 und 1920×1080) und am Seitenende bei langem (frisch erzeugte Test-PDF mit 24 Seiten; 1920×950 und 390×844), Name „Dusberger“ bei 320–430 px ohne Abschneiden, geplante Werkzeuge grau mit Etikett „In Arbeit“, mitlaufende Kopfleiste (aus-/einblenden, helles Glas mit Trennlinie, offenes Menü, Fokus, kein Layout-Sprung, nichts liegt darüber), Knopf „Nach oben“ (Schwellwert, Fokus auf dem Logo-Link, Kontrast, unter Dialogen, verdeckt am Seitenende nichts), reduced motion, ohne JavaScript; Bilder `tests/.tmp/a08-*.png` |
| Schwärzen (`tests/schwaerzen.test.mjs`) | `http://127.0.0.1/` (wie Web-Variante) | Vorschläge in Test-PDFs mit erfundenen Angaben gegen Textkoordinaten und PNG-Pixel (100 und 200 dpi, mit und ohne abgeschnittene Ränder, gedrehte Seiten, veränderte Zeichen- und Wortabstände), Schwärzen mit Maus, Finger und Tastatur, alle Kopier- und Speicherwege, Zurücknehmen und Annehmen, unsichere Vorschläge, Tabellen, die nicht sicher gelesen werden konnten (`tests/dateien/wieLeerzeichen.pdf`), und Art des Dokuments, Bedienung bei 375 und 1280 px, Nachladen, Offline, Update, Lizenzen, schneller Dateiwechsel; Bilder `tests/.tmp/sw-*.png` |
| Wechsel (`tests/wechsel.test.mjs`) | `http://127.0.0.1/` (wie Web-Variante) | Schneller Wechsel zwischen PDFs: je 30 PDFs mit 0, 100 und 600 ms Abstand nach dem Ergebnis und alle 0, 20, 100 und 600 ms ohne Warten, dazu in der Seite gewählt (zugleich, alle 1, 5, 40 ms, auch nach einer langsam zu öffnenden PDF); immer die richtige Datei, nie eine Fehlermeldung einer alten Datei, Schwärzen-Zustand und Vorschläge nur aus der neuen |

**Nur manuell prüfbar** sind der echte Windows-Ordnerdialog bei „Alle Seiten speichern“ und Einfügen aus der echten Zwischenablage.

## Web-Fassung: Kopfleiste, Bauen, Veröffentlichen

**Kopfleiste:** Die Kopfleiste (Logo, „Dusberger · Tools“, „Werkzeuge ▾“, Quellcode, Über mich, Kontakt, Handy-Menü) kommt aus `src/gemeinsam/kopf/` – einer Kopie aus `../dusberger-com` (dort pflegen, mit `npm run kopf-verteilen` verteilen; hier nie von Hand ändern, `npm test` prüft die Prüfsumme). `vite.config.ts` setzt `kopfHtml({ sprache: "de", aktuell: "pdf-zu-bild" })` beim Build für `{{kopfleiste}}` ein, `src/web.css` bindet `kopf.css` ein, `src/plattform-web.ts` ruft `kopfStarten()` auf. Seit Auftrag 09 der Startseite gibt es nur noch das helle Erscheinungsbild (kein Schalter, kein `farbschema.js`); ein früher gespeicherter Wert „farbschema“ im localStorage wird beim Start gelöscht. Die Kopfleiste läuft beim Scrollen mit (beim Herunterscrollen ausgeblendet, beim Hochscrollen sofort wieder da); nach mehr als einer Fensterhöhe erscheint unten rechts der Knopf „Nach oben“ – beides aus dem Modul, ohne JavaScript bleibt die Kopfleiste normal oben. Seit Auftrag 13 kommen auch Fußzeile und Seitenrahmen aus dem Modul: `vite.config.ts` setzt `fussHtml({ aktuell: "pdf-zu-bild", lizenzen })` für `{{fuss}}` ein; `body.dk-seite` ist eine Flex-Spalte über mindestens die Fensterhöhe, `main.dk-inhalt.dk-haupt` füllt den Rest, damit die Fußzeile bei kurzem Inhalt am unteren Fensterrand steht. Breite (`--dk-breite`), Seitenränder, Seitentitel und Unterzeile sind in allen Werkzeugen gleich. An `html`/`body` gibt es kein `overflow` (sonst wirkt `position: sticky` nicht).

### Bauen

```bash
npm run build
```

Der Build prüft anschließend (`scripts/check-build-web.mjs`):
- keine externen Ressourcen und keine CDN-/Tracking-Verweise (einzige Ausnahme: die beiden Fußzeilen-Links auf Impressum und Datenschutz),
- keine Begriffe der Sperrliste (`scripts/interne-begriffe.mjs`) in irgendeiner Datei der Ausgabe (außer `assets/erkennung/`, dort stehen allgemeine Orts- und Einrichtungswörter) und in den Quelltexten des Projekts,
- der pdf.js-Worker liegt unverändert als eigene Datei vor,
- die Pflichtdateien sind vollständig, `sw.js` enthält die vollständige Dateiliste,
- es liegt **keine `.htaccess`** in `dist-web` (Abbruch, falls doch),
- der Code enthält kein `eval` und kein `new Function`,
- Erkennung und Wortlisten stecken nicht in den Startdateien und nicht in der Vorab-Liste des Service Workers,
- alle Quellen der Wortlisten stehen in der Lizenzanzeige, die Lizenztexte liegen unverändert in `lizenztexte/`.

### Inhalt von `dist-web/`

| Datei | Inhalt |
|---|---|
| `index.html` | die Seite |
| `assets/index-<hash>.js`, `assets/index-<hash>.css` | Programm und Gestaltung |
| `assets/pdf.worker.min-<hash>.js` | pdf.js-Worker (unverändert, als Modul-Worker gestartet) |
| `assets/schwaerzen-…`, `vorschlaege-…`, `zuschnitt-…`, `lizenzen-…` | nachgeladene Programmteile (vorab im Service Worker) |
| `assets/erkennung/` | Erkennung und Wortlisten (erst beim ersten Gebrauch geladen und zwischengespeichert) |
| `lizenztexte/` | Lizenztexte zu den Wortlisten |
| `sw.js` | Service Worker für die Offline-Nutzung |
| `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` | Web-App-Manifest und Icons (Installation als App; Schlüsselloch mit Abzeichen „Bild“) |

### Veröffentlichen auf Vercel

Die Header (CSP, HSTS usw.) und Cache-Regeln stehen in `vercel.json` im Projektwurzel. Vercel baut selbst mit `npm run build:web` und liefert `dist-web/` aus. Es gibt keine Middleware und keinen Passwortschutz, das Tool ist öffentlich.

Einmalige Einrichtung (noch nicht erfolgt):
1. In Vercel ein **neues Projekt** aus diesem Repository anlegen. Framework-Erkennung, Build-Befehl und Ausgabeordner übernimmt Vercel aus `vercel.json` (`framework: null`, `npm run build:web`, `dist-web`), Node.js 24 aus `package.json` (`engines`).
2. Unter **Settings → Domains** die Domain **pdf.dusberger.com** hinzufügen und beim DNS-Anbieter den angezeigten CNAME-Eintrag setzen.

Jedes weitere Update: committen und pushen, Vercel baut und veröffentlicht. Der Service Worker sorgt dafür, dass Nutzer die neue Version beim nächsten Öffnen bekommen.

Prüfen nach dem ersten Veröffentlichen:

```bash
curl -sI https://pdf.dusberger.com/                       # CSP, HSTS, X-Frame-Options, Cache-Control: no-cache
curl -sI https://pdf.dusberger.com/sw.js                  # Content-Type JavaScript, Cache-Control: no-cache
curl -sI https://pdf.dusberger.com/manifest.webmanifest   # Content-Type application/manifest+json, max-age=604800
curl -sI http://pdf.dusberger.com/                        # Weiterleitung auf https://
```

Den Worker-Dateinamen (`assets/pdf.worker.min-<hash>.js`) aus `dist-web/sw.js` ablesen und ebenso prüfen: JavaScript-Typ, `max-age=31536000, immutable`. Im Browser: F12 → Konsole zeigt keine CSP-Fehler, unter Anwendung → Service Worker steht Scope `https://pdf.dusberger.com/`.

### Impressum und Datenschutz

Die Fußzeile verlinkt auf **https://www.dusberger.com/impressum/** und **https://www.dusberger.com/datenschutz/** (Projekt dusberger-com). Die Datenschutzerklärung dort muss die Subdomain pdf.dusberger.com mit abdecken. Rechtstexte liefert dieses Projekt bewusst nicht. Hinweise, was inhaltlich hineingehört (ohne Rechtsberatung):
- **Impressum:** Anbieterkennzeichnung nach § 5 DDG, also Name, ladungsfähige Anschrift und E-Mail-Adresse.
- **Datenschutz:** Hosting bei Vercel, nämlich Server-Logs mit IP-Adresse, Zeitpunkt und abgerufener Datei, mit Speicherdauer laut Vercel. Außerdem gehört hinein:
  - **Keine Übertragung** der PDFs: Die Verarbeitung läuft ausschließlich im Browser.
  - **Keine Cookies, kein Tracking**, keine Inhalte Dritter.
  - **Lokale Speicherung im Browser:** Einstellungen und Klappzustand in `localStorage`; der Service-Worker-Cache mit den Programmdateien. Alles bleibt auf dem Gerät und kann über die Browser-Einstellungen gelöscht werden.

### Als App installieren (Nutzer)

- **Edge:** Seite öffnen → in der Adressleiste das Symbol „App verfügbar“ (oder ⋯ → Apps → „Diese Website als App installieren“).
- **Chrome:** Seite öffnen → in der Adressleiste das Installationssymbol (oder ⋮ → „Streamen, speichern und teilen“ → „Seite als App installieren …“).
- **Safari (macOS/iOS):** Teilen → „Zum Dock hinzufügen“ bzw. „Zum Home-Bildschirm“.

Nach dem ersten Besuch funktioniert das Tool auch **offline**. Updates werden im Hintergrund geladen und sind ab dem **nächsten Öffnen** aktiv. Eine laufende Sitzung wechselt nie mitten in der Arbeit die Version.

### Browser

Umwandeln, Speichern und Kopieren funktionieren in allen aktuellen Browsern. „Alle Seiten speichern“ fragt in Edge und Chrome nach einem Zielordner, in Firefox und Safari landen die Dateien einzeln im Download-Ordner. Kann ein Browser keine Bilder in die Zwischenablage kopieren, verweist das Tool auf „Als PNG speichern“.

## pdf.js-Version (wichtig)

`pdfjs-dist` ist in `package.json` **exakt auf 6.5.438 festgelegt** (ohne `^`). Updates nur bewusst durchführen und danach `npm test` ausführen; die Build-Prüfung stellt sicher, dass der Worker weiterhin unverändert als eigene Modul-Datei ausgeliefert wird und kein `eval` enthält (CSP ohne `'unsafe-eval'`).

## Lizenz und Haftung

Der eigene Quellcode dieses Werkzeugs steht unter der **MIT-Lizenz** (siehe [LICENSE](LICENSE)),
Copyright 2026 Thorsten Dusberger.

- Das Werkzeug wird **kostenlos** und **ohne Gewähr** bereitgestellt – ohne Zusicherung, dass es
  fehlerfrei ist oder für einen bestimmten Zweck taugt (siehe LICENSE).
- Es wird **nicht kommerziell** und außerhalb einer Geschäftstätigkeit bereitgestellt: keine
  Bezahlung, keine Werbung, kein Tracking, keine Gegenleistung in Form von Daten.
- Fremdbestandteile behalten ihre eigenen Lizenzen; die Texte stehen im Repository bzw. im
  npm-Paket und in der ausgelieferten Seite unter „Lizenzen“ (Fußzeile):
  - pdf.js (`pdfjs-dist`, © Mozilla Foundation) – Apache License 2.0. Der Lizenztext wird beim Build
    aus `node_modules/pdfjs-dist/LICENSE` vollständig in die Seite übernommen; der ausgelieferte
    Worker trägt zusätzlich den Lizenzhinweis von pdf.js.
  - Schriften Inter und Outfit – SIL Open Font License 1.1 (`src/fonts/OFL-*.txt`, beim
    Build ebenfalls in die Seite übernommen).
- Werkzeuge, die nur beim Entwickeln und Testen genutzt und nicht ausgeliefert werden (Vite,
  TypeScript, Playwright, `@vercel/routing-utils`), stehen unter ihren eigenen Lizenzen.
