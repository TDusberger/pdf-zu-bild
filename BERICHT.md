# Bericht – personendaten-erkennung 1.4.0: Sicherheit der Vorschläge, Art des Dokuments

Stand: 28.12.2026 · `npm test` grün (**278 bestanden, 0 fehlgeschlagen**) · `npm run check` grün · nicht committet

## Kurzfassung

- **Paket:** personendaten-erkennung steht auf **v1.4.0**. Laut Paket gibt es keine Brüche, die Funde sind bei gleichem Aufruf dieselben. Neu sind das Feld `sicherheit` an jedem Fund und die Option `kontext`.
- **Unsichere Vorschläge** sind weiter angenommen wie alle anderen. Im Editor sind sie gelb umrandet und mit „Unsicher“ beschriftet. Der Tooltip nennt Begründung und Sicherheit, die Übersicht je Typ „davon X unsicher“. Der Knopf **Unsichere prüfen (n)** springt der Reihe nach zu ihnen. Es gibt keine Schwelle, und nichts wird automatisch abgewählt.
- **Art des Dokuments:** „Medizinisch (Vorgabe)“ oder „Allgemein“. Eine Änderung startet die Suche neu, deine Entscheidungen bleiben. In „Allgemein“ heißt der Typ PERSON nur „Person“. Gespeichert wird die Einstellung nicht.
- **Seitentext für leere Tabellenzellen:** nicht angefasst, `src/schwaerzen/text.ts` ist unverändert.

## 1. Paket

- **Installiert** mit `npm install github:TDusberger/personendaten-erkennung#v1.4.0`. `package.json` und `package-lock.json` zeigen auf v1.4.0 (Commit 471cd77), der Versionstest prüft 1.4.0.
- **Neuerungen laut README des Pakets:**
  - **Sicherheit:** Das Feld `sicherheit` hat die Werte „sicher“, „wahrscheinlich“ und „unsicher“. Die Stufe hängt allein von der Regel ab, sie ist keine berechnete Wahrscheinlichkeit.
    - **Unsicher** sind zum Beispiel ein Vorname allein, ein unbekanntes Wort nach einer Rolle („Vermieter …“), eine Nummer nach einem beliebigen „…nummer“-Etikett und eine nur vermutete Tabellenspalte.
  - **Kontext:** Die Option `kontext: 'medizin' | 'allgemein'` gibt es neu, Vorgabe ist `'medizin'`.
  - **Sitzungen:** `erstelleSitzung()` erkennt lange Texte in Stücken. pdf-zu-bild braucht das nicht, es übergibt alle Seiten in einem Aufruf.
  - **Laufzeit:** Sie wächst annähernd linear mit der Textlänge.
  - **Tabellen:** Ein Einzelwert in einer halbleeren Tabellenzeile wird jetzt gemeldet.
- **Neue Typen:** Es gibt keine. Der Laufzeittest für Bezeichnungen ist grün.
- **Enge Tabellen mit 1.4.0:** Die halbleere Zeile („Klara Birkenfeld“) erscheint jetzt als „Person (Patient, Betroffene)“; mit 1.3.1 war es „Person (andere)“. Nummern in Zeilen mit leeren letzten Zellen bleiben Patientennummern. Diese Zeile habe ich mit Absicht nicht nachgebessert (Punkt 4).

## 2. Sicherheit in den Vorschlägen

| Ort | unsicherer Vorschlag | übrige Vorschläge |
|---|---|---|
| Rechteck im Editor | gelber Rand innen (2 px), Aufschrift „Unsicher“; zurückgenommen: dunkelgelber Rand innen | orangefarbener Rand, „Vorschlag“ |
| Tooltip und Vorlesetext | z. B. „Vorschlag – Vorgangs-, Kunden- oder Rechnungsnummer: Nummer nach „Lagernummer“ (Sicherheit: unsicher)“ | gleich, mit „(Sicherheit: sicher)“ oder „(Sicherheit: wahrscheinlich)“ |
| Liste der Seite | gelber Streifen links, „Vorschlag, unsicher“ | „Vorschlag“ |
| Übersicht je Typ | „Vorgangs-, Kunden- oder Rechnungsnummer: 2 von 2 geschwärzt, davon 1 unsicher“; je Angabe „…, unsicher“ oder „davon 1 unsicher“ | ohne Zusatz |

- **Gelb liegt innen:** Der äußere Rand zeigt weiter die Auswahl an. Gelb steht nie allein, sondern immer mit dem Wort „Unsicher“.
- **„davon X unsicher“** zählt die unsicheren unter den geschwärzten Stellen. Nimmst du einen unsicheren Vorschlag zurück, sinkt die Zahl.
- **Unsichere prüfen (n):**
  - Der Knopf steht direkt unter der Beschreibung oben in der rechten Leiste und erscheint nur, wenn es unsichere Vorschläge gibt.
  - Er springt im **ganzen Dokument** in der Reihenfolge Seite und Stelle weiter und beginnt nach dem letzten wieder beim ersten. Auf einer anderen Seite öffnet er deren Editor. Diese Seite gilt dann als geöffnet, ihre Vorschläge sind angenommen, wie beim Blättern mit ‹ und ›.
  - Die Beschreibung beginnt mit „Unsichere Stelle 2 von 3.“, und der Fokus bleibt auf dem Knopf: Nochmals drücken springt weiter.
  - Die Leiste rollt dabei nach oben, damit Beschreibung und Knopf sichtbar bleiben. In einer ersten Fassung rollte sie zur Zeile in der Liste, dadurch waren beide verdeckt.
- **Die Hauptseite** zeigt alle Vorschläge weiter gleich, mit orangefarbenem Rand in der kleinen Vorschau. Der Auftrag nannte nur den Editor.

## 3. Art des Dokuments

- **Bedienung:** Ein Feld „Art des Dokuments“ steht in der rechten Leiste unter dem Erklärtext, mit „Medizinisch (Vorgabe)“ und „Allgemein“ zur Wahl. Ein Satz darunter erklärt „Allgemein“ (Miet-, Schul-, Kunden- und Rechtssachen).
- **Wirkung:** Eine Änderung startet sofort eine neue Suche mit `kontext: 'allgemein'` oder `'medizin'`. Läuft gerade eine Suche, folgt die neue danach.
  - **Entscheidungen bleiben:** Ein Vorschlag an derselben Stelle mit demselben Text behält seinen Stand, also zurückgenommen, verschoben oder vergrößert. Typ, Begründung und Sicherheit kommen aus der neuen Suche. Bisher gehörte der Typ zum Wiedererkennen; dann wäre ein zurückgenommener Name, der von PATIENT zu PERSON wechselt, wieder angenommen worden. Das gilt jetzt genauso für „Erneut suchen“.
  - **Kein Doppel:** Jeder bisherige Eintrag wird höchstens einmal übernommen.
- **Bezeichnung:** In „Allgemein“ heißt PERSON „Person“ statt „Person (andere)“, in Liste, Tooltip und Übersicht. Die anderen Personentypen kommen dort laut Paket nur bei eindeutigem Zusammenhang vor („Patientin“, „Dr. med.“, Verwandte) und behalten ihre Bezeichnung.
- **Nicht gespeichert:** Die Einstellung gilt bis zum Neuladen der Seite, auch für eine weitere PDF. Nach dem Neuladen ist wieder „Medizinisch“ gewählt. Der Test prüft, dass sich `localStorage`, `sessionStorage` und Cookies nicht ändern.

Beispiel aus dem neuen Test-PDF (erfundenes Übergabeprotokoll):

| Stelle | Medizinisch | Allgemein |
|---|---|---|
| „Herrn Konrad Ulmenhof“ | Person (Patient, Betroffene), wahrscheinlich | Person, wahrscheinlich |
| „Mieterin Rita Moll“ | Person (andere), wahrscheinlich | Person, wahrscheinlich |
| „Lagernummer 48213“ | Vorgangs-, Kunden- oder Rechnungsnummer, **unsicher** | gleich |
| „Kundennummer 772341“ | Vorgangs-, Kunden- oder Rechnungsnummer, sicher | gleich |
| „Vermieter Quorvald Brinkeslau“ (Seite 2) | Person (andere), **unsicher** | Person, **unsicher** |
| „Ansprechpartnerin ist Mareike.“ (Seite 2) | Person (andere), **unsicher** (Vorname allein) | Person, **unsicher** |

## 4. Nicht angefasst

`src/schwaerzen/text.ts` ist gegenüber dem letzten Commit unverändert, also auch der Seitentext für leere Tabellenzellen. Die Tests für enge Tabellen laufen unverändert durch.

## Tests

`tests/schwaerzen.test.mjs` hat jetzt 128 statt 117 Prüfungen. Neu ist der Abschnitt „Sicherheit“ mit einem zweiseitigen Test-PDF (`MIETE` in `tests/schwaerzen-pdf.mjs`, alle Angaben erfunden). Er prüft:

- **Nichts abgewählt:** Alle Vorschläge sind angenommen, auch die unsicheren.
- **Markierung:** Rechteck mit gelbem Rand, Aufschrift „Unsicher“, Tooltip mit Begründung und Sicherheit. Die übrigen Rechtecke haben „(Sicherheit: sicher)“ oder „(Sicherheit: wahrscheinlich)“ und keinen gelben Rand.
- **Liste und Übersicht:** Die Zeile zeigt „Vorschlag, unsicher“. „davon 1 unsicher“ steht nur bei dem Typ, der einen unsicheren Vorschlag hat.
- **Unsichere prüfen (3):** Der Knopf springt viermal über Seite 1 → 2 → 2 → 1 und trifft jedes Mal das richtige Rechteck. Der Fokus bleibt auf dem Knopf, und die angesprungene Seite 2 ist geöffnet.
- **Art des Dokuments:** „Medizinisch“ ist vorgewählt. „Allgemein“ benennt die Typen neu, und ein zurückgenommener Name bleibt zurückgenommen.
- **Nicht gespeichert:** Es wird nichts gespeichert, und nach dem Neuladen ist wieder „Medizinisch“ gewählt.

Angepasst habe ich den Versionstest (1.4.0). `npm test` lief nach der letzten Änderung dreimal grün. Bildschirmfotos: `tests/.tmp/sw-unsicher.png` (Hauptseite) und `tests/.tmp/sw-unsicher-editor.png` (Editor).

## Größe

Gemessen in `dist-web`, in Byte. Die Spalte „vorher“ ist ein Build von HEAD in einem eigenen Arbeitsbaum.

| Datei | vorher | jetzt |
|---|---|---|
| `index.html` | 35.953 | 35.953 |
| Start-JavaScript | 458.282 | 458.282 |
| Start-CSS | 20.933 | 20.933 |
| `sw.js` | 4.064 | 4.064 |
| `schwaerzen-…js` (nachgeladen) | 24.195 | 27.113 |
| `schwaerzen-…css` (nachgeladen) | 5.059 | 5.698 |
| `vorschlaege-…js` (nachgeladen) | 8.884 | 8.946 |

`index.html` habe ich ohne Windows-Zeilenenden verglichen; bis auf die Namen der Dateien ist sie gleich. Auch im Start-JavaScript ändern sich nur die Namen der nachgeladenen Dateien.

**Ein Ausreißer:** Ein einziger Build war 901.869 Byte groß, etwa doppelt so viel; `npm run check` meldete dabei 4.369 statt 3.936 KB. An den Quellen hatte sich seit dem Build davor nichts geändert. Direkt davor hatte ich zum Vergleich HEAD in einem Arbeitsbaum gebaut, in den ich `node_modules` kopiert hatte. Die Ursache habe ich nicht gefunden. Vier Builds danach und der letzte `npm test` ergaben wieder genau 458.282 Byte. Die Größe der Startdatei prüft bisher kein Test. Vor dem Veröffentlichen lohnt ein Blick auf `dist-web/assets/index-*.js`.

## Nachtrag: Wechsel zwischen PDFs (28.12.2026)

Angeregt durch den Nachtrag „Wechsel zwischen PDFs“ im Bericht des Anonymitäts-Checks. Übernommen habe ich die dortige Lösung, der Check selbst wurde nur gelesen. `npm test`: **294 bestanden, 0 fehlgeschlagen**, dreimal hintereinander. Nichts ist committet.

**Änderung**
- **`pdfOeffnen()` in `src/pdf.ts`:** Es ist immer nur eine PDF offen. Die nächste wartet, bis die vorige ganz geschlossen ist; bisher wartete sie höchstens 3 s und nur auf schon geöffnete PDFs.
  - **Abbruchsignal:** Jede Datei bekommt ein eigenes. Es schließt die PDF, auch mitten im Öffnen; das Ergebnis ist dann `null`.
  - **Hängender Worker:** Antwortet er beim Schließen 5 s lang nicht, kommt ein frischer. Die Zeitgrenze von 20 s und die Behandlung eines abgestürzten Workers bleiben.
- **`pdfLaden()` in `src/main.ts`:**
  - Die Funktion löst das Abbruchsignal der vorigen Datei aus, bevor sie die neue öffnet.
  - Fehler und Ergebnisse einer alten Datei verwirft sie, statt sie bei der neuen zu melden.

**Test:** Die neue Gruppe `tests/wechsel.test.mjs` hat 16 Prüfungen und nutzt erfundene PDFs mit Name und Fallnummer.
- **Wie im Check:** je 30 PDFs mit 0, 100 und 600 ms Abstand nach dem Ergebnis, außerdem alle 0, 20, 100 und 600 ms ohne Warten.
- **Zusätzlich in der Seite gewählt:**
  - 30 PDFs im selben Augenblick und im Abstand von 1 und 5 ms.
  - Eine 29 MB große, langsam zu öffnende PDF, danach 30 schnelle im Abstand von 5 und 40 ms.
  - Die langsame PDF und gleich danach eine schnelle.
- **Schwärzen-Zustand:** Er wird zweimal geprüft.
  - Nach Suche, Rechteck von Hand und Zurücknehmen enthält die nächste PDF nichts davon, weder in der Seitenübersicht noch im Editor.
  - Beim Wechsel während einer noch laufenden Suche landen deren Ergebnis und Meldung nicht bei der neuen PDF.
  - Die Vorschläge stammen jeweils nur aus der neuen Datei.
- **Beschädigte PDF:** Ihre Meldung erscheint, die nächste PDF geht auf. Wird gleich danach eine gute gewählt, erscheint die Meldung der beschädigten nicht.

**Gegenprobe gegen die alte Fassung** (HEAD, im eigenen Arbeitsbaum gebaut, zweimal):
- **Lücke 2 nachgewiesen:** In beiden Läufen scheitert 1 von 16 Prüfungen. Werden eine beschädigte und eine gute PDF im selben Augenblick gewählt, erscheint bei der guten „Das PDF konnte nicht geöffnet werden: Invalid PDF structure.“.
- **Lücke 1 nicht auslösbar**, auch mit der langsamen PDF nicht. Grund in pdf.js 6.5.438: Dokumente am selben Worker teilen sich ein Worker-Objekt, und dessen Abbau beendet den Worker selbst nicht, die anderen Dokumente arbeiten weiter. Gefährlich ist nur ein neues Öffnen genau während eines Abbaus („the worker is being destroyed“). Die alte Fassung wartete davor auf schon begonnene Abbauten, nicht aber auf PDFs, die noch im Öffnen waren. Dieses Zeitfenster ist jetzt geschlossen, weil immer nur eine PDF offen ist. Mit einem Test belegen konnte ich es nicht.

**Größe:** Die Start-JavaScript-Datei wächst um 373 Byte (458.282 → 458.655), weil `pdf.ts` und `main.ts` zum Startcode gehören. `index.html` und Start-CSS sind unverändert.

**Laufzeit:** `npm test` dauert mit der vierten Gruppe weiter rund 50 s. Die neue Gruppe öffnet höchstens fünf Seiten zugleich und legt ihre Testdateien unter `tests/.tmp/fixtures/wechsel` an, darunter die 29 MB große langsame PDF.
