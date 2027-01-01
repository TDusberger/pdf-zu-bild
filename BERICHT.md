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

## Nachtrag: Leere Tabellenzellen im Seitentext (Nr. 19 an der Ursache, 29.12.2026)

**Regel:** `seitentextBauen` in `src/schwaerzen/text.ts` folgt jetzt derselben Regel wie der Anonymisierer (`src/einlesen/zeilen.ts`, Commit c8769e6) und der Anonymitäts-Check (`src/format/spalten.ts`, Commit 9041267). Die Herkunft steht im Kommentar in `tabellenFinden`.
- **Tabulatoren für leere Zellen:** Sie gibt es nur in Tabellen mit Kopf, mindestens drei Spalten und mindestens zwei Zeilen darunter. Vor jeder Zelle steht dann ein Tabulator je Spalte davor (`⇥⇥4712003`), leere Zellen am Zeilenende entfallen.
- **Kopf wie dort:** jede Spalte belegt, höchstens 30 Zeichen und drei Wörter, keine langen Zahlen, kein „@“ und kein „:“ am Ende. Bisher galten bis zu 40 Zeichen ohne Grenze für die Wörter.
- **Feldzeile:** Eine Zeile wie „Summe:“ beendet eine Tabelle mit Kopf.
- **Tabulator in einer Zelle:** Läge ein Tabulator der Textebene in einer Zelle, ist es keine Tabelle. Bisher wurde er zum Leerzeichen, oder er schob in Tabellen mit Kopf die folgenden Zellen eine Spalte weiter.
- **Übrige Tabellen:** Sie ergeben den Text wie bisher. Was pdf-zu-bild schon vorher konnte, bleibt: Zellen teilen, die pdf.js zusammenfasst, und Zellen zusammensetzen, die Word Zelle für Zelle schreibt.

**Zeichengleich:** Alle 97 bisherigen Testseiten ergeben denselben Text wie vorher, Zeichen für Zeichen. Dazu gehören die Test-PDFs aus `tests/.tmp/fixtures` und die 17 PDFs aus LibreOffice (Word, Excel, Gegenproben ohne Tabelle). pdf-zu-bild setzte schon vorher einen Tabulator je Spalte. Die Regel schränkt dies nur ein, die bisherigen Tabellen erfüllen sie alle.

**Test** (Abschnitt „Leere Zellen“ in `tests/schwaerzen.test.mjs`, 4 Prüfungen):
- **Neue PDF:** Zwei Tabellen mit fünf Spalten (Name, Personalnummer, Fallnummer, Station, Bemerkung), einmal wie Word (11 pt, 10 pt Abstand, Rahmen) und einmal wie Excel (10 pt, 6 pt Abstand, Zahlen rechtsbündig, ohne Rahmen). Fünf der acht Zeilen haben nur eine oder zwei gefüllte Zellen, oft am Zeilenanfang leer.
- **Richtige Spalte, richtige Art:** Alle 30 Werte stehen in ihrer Spalte und werden als sicherer Vorschlag mit der Art ihrer Spalte gefunden, als Person (Patient, Betroffene), Personalnummer, Fallnummer oder Station. Ein Beispiel ist „3B“ allein in der Spalte Station.
- **Lage:** Jedes Rechteck ist genau das, das sich für sein Element allein ergibt, ohne die Tabulatoren davor. Im gespeicherten PNG (100 dpi) sind alle 9.408 Tintenpixel der Namen, Nummern und Stationen reines Schwarz.
- **Gegenproben aus Textelementen:** zwei Spalten, ein Tabulator in einer Zelle, eine Feldzeile, ein Kopf mit nur einer Zeile darunter. Dort gibt es keine Tabulatoren für leere Zellen. Bei Kopf und zwei Zeilen gibt es sie. Die alte Fassung ergibt in drei dieser fünf Fälle einen anderen Text, etwa `⇥4712202` bei zwei Spalten.

**Bekannte Grenze:** Ein Wert allein in der ersten Spalte bekommt weiter keinen Tabulator danach, wie in den anderen beiden Werkzeugen.

**Ergebnis:** `npm test` ergibt 298 bestanden und 0 fehlgeschlagen, `npm run check` ist grün. Die Startdateien sind gleich groß geblieben (Start-JavaScript 458.655 Byte), weil `text.ts` erst mit dem Schwärzen geladen wird.

## Nachtrag: personendaten-erkennung v1.4.2 (29.12.2026)

- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.4.2` hat package.json und die Sperrdatei auf 1.4.2 gesetzt (Commit a340069). Der Versionstest prüft jetzt 1.4.2. Die README nennt die Version.
- **Keine neuen Typen:** Die neuen Spaltenköpfe gehören zu bestehenden Typen oder haben keinen. Jeder Typ hat weiter eine Bezeichnung.
- **Nr. 20 wirkt hier:** In den engen Tabellen ist die Nummer in der Zeile mit leeren Zellen am Ende jetzt eine Personalnummer statt einer Patientennummer. Die Ausnahme im Test ist aufgehoben: Alle Nummern der zwölf Tabellen müssen den Typ ihrer Spalte haben.
- **Ergebnis:** `npm test` ergibt 298 bestanden und 0 fehlgeschlagen. Die Startdateien sind gleich groß geblieben, die nachgeladenen Wortlisten wachsen um rund 2 KB.

## Nachtrag: personendaten-erkennung v1.5.0 (30.12.2026)

- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.5.0` hat package.json und die Sperrdatei auf 1.5.0 gesetzt (Commit bc3b1c0). Der Versionstest prüft 1.5.0, die README nennt die Version.
- **Keine neuen Typen:** `ERSETZ_TYPEN` ist dieselbe Liste wie in 1.4.2. Der Test „jeder Typ hat eine Bezeichnung“ läuft unverändert und besteht.
- **Neue Wortliste `berufe-wikidata`** (Wikidata, CC0):
  - **Auslieferung:** lokal unter `assets/erkennung/`, nur nachgeladen. Sie steht in der Nachladeliste des Service Workers und ist nach dem ersten Gebrauch offline verfügbar.
  - **Lizenz:** Die Quelle erscheint von selbst in der Lizenzanzeige; `check-build-web.mjs` prüft das.
  - **Sicherheit:** kein fremder Host, CSP unverändert.
  - **Größe:**

    | | v1.4.2 | v1.5.0 |
    |---|--:|--:|
    | Erkennung und Wortlisten | 1.995.882 Byte (gepackt 804 KB) | 2.073.866 Byte (gepackt 833 KB) |
    | davon Berufeliste | – | 65.724 Byte (gepackt 25 KB) |
    | Lizenzanzeige (nachgeladen) | 8.134 Byte | 8.759 Byte |
    | `sw.js` | 4.064 Byte | 4.111 Byte |

    `index.html`, Start-JavaScript (458.655 Byte) und Start-CSS sind gleich groß geblieben.
- **Vergleich mit v1.4.2 auf den Schwärzen-Testdateien:**
  - **Geprüft:** neun Test-PDFs (Druck-PDF, Lebenslauf, Arztbrief, Tabelle, enge Tabellen, leere Zellen, Mietsache, Seite ohne Funde, Hand-PDF), beide Arten des Dokuments, je ein Aufruf je Dokument wie im Browser.
  - **Ergebnis:** In beiden Fassungen sind es 494 Funde, in Typ, Text, Sicherheit und Rechtecken gleich. Es gibt also keine neuen Vorschläge und keine neuen falschen Treffer.
- **Neue Testseite für 1.5.0** (erfundene Verlaufsnotiz, Abschnitt „Neu in 1.5.0“, 4 Prüfungen):
  - **Funde:** 11 Stellen in beiden Arten des Dokuments, mit v1.4.2 waren es auf demselben Text 4. Mit Sicherheit:
    - Beruf: „Gärtnermeisterin“ wahrscheinlich, „Orgelbauerin“ sicher (wie bisher);
    - Arbeitgeber „Spedition Ostermann“: wahrscheinlich;
    - Einrichtungen „Residenz Am Lindenpark“ und „Radiologie am Markt Speyer“: wahrscheinlich;
    - Station „G 3 B“, Durchwahl „4471“ und Probennummer „LB 2207-118“: sicher;
    - „Mitte Januar 2027“ und Initialen „K.M.“: wahrscheinlich; „K.M.“ ist medizinisch Patient, allgemein Person;
    - „Marlene Quastberg“: unsicher (wie bisher).
  - **Keine falschen Treffer** bei „Nichtraucher“, „Raucher“, „Diabetiker“, „im Haus der Tochter“, „Mitte des Monats“ und „auf der 7“.
  - **Lage:** Jedes Rechteck liegt auf seiner Zeile und nur über der Stelle, auch bei Stellen mit Leerzeichen. Im gespeicherten PNG (100 dpi) sind alle Tintenpixel der Stellen reines Schwarz.
- **Beobachtung für das Paket:** Bricht die Zeile direkt nach „zuletzt“ um („…, zuletzt⏎Gärtnermeisterin.“), findet 1.5.0 den Beruf nicht; in derselben Zeile schon. pdf-zu-bild übernimmt Umbrüche am Rand in den Seitentext. Deshalb tritt das in PDFs auf, und die Testzeile ist so kurz, dass sie nicht umbricht. Ob das Paket Umbrüche hier überbrücken soll oder pdf-zu-bild Randumbrüche zusammenfügen soll wie der Anonymisierer, ist offen. Ich habe nichts davon nachgebaut.
- **Ergebnis:** `npm test` ergibt 302 bestanden und 0 fehlgeschlagen, `npm run check` ist grün.

## Nachtrag: personendaten-erkennung v1.5.2 (30.12.2026)

- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.5.2` hat `package.json` und die Sperrdatei direkt auf 1.5.2 gesetzt (Commit 9195b22). Der Versionstest prüft jetzt 1.5.2, die README nennt die Version.
- **Typen und Wortlisten:** Die 40 Typen und die Quellen sind dieselben wie in 1.5.0, jeder Typ hat weiter eine Bezeichnung. Neue Wortlisten gibt es nicht; geändert hat sich nur die von Hand gepflegte Berufsliste. Service Worker und Lizenzanzeige bleiben deshalb unverändert, `npm run check` prüft beides und ist grün.

  | | v1.5.0 | v1.5.2 |
  |---|--:|--:|
  | Erkennung und Wortlisten (nachgeladen) | 2.073.866 Byte | 2.088.531 Byte |
  | davon Berufeliste aus Wikidata | 65.724 Byte | 65.724 Byte |

  `index.html`, Start-JavaScript (458.655 Byte), Start-CSS, `sw.js` und Lizenzanzeige sind gleich groß geblieben.
- **Vergleich mit v1.5.0 auf allen zehn Schwärzen-Testdateien**, beide Arten des Dokuments, je ein Aufruf je Dokument wie im Browser (522 Funde gegen 524):
  - **Weg:** „Nichtraucher“ nach „verheiratet, 2 Kinder,“ im Arztbrief, bisher eine unsichere Angehörige. Das war ein falscher Treffer; der Arztbrief-Test prüft jetzt auch, dass er nicht wiederkommt.
  - **Neu:** „Lageristin“ nach „früher“ und „Gärtnermeisterin“ nach dem Umbruch hinter „zuletzt“, beide Beruf, wahrscheinlich. Beide sind richtig. Ihre Rechtecke liegen auf ihrer Zeile und nur über der Stelle.
  - **Sonst gleich:** Alle übrigen 520 Funde sind in Typ, Text, Sicherheit und Rechtecken unverändert; keine Sicherheit hat sich geändert.
- **„zuletzt⏎Beruf“:** Die erste Zeile der Verlaufsnotiz ist jetzt so lang, dass sie im PDF genau nach „zuletzt“ umbricht. Ein neuer Test prüft, dass der Seitentext wirklich „zuletzt⏎Gärtnermeisterin.“ enthält. Der Beruf wird in beiden Arten gefunden, und im gespeicherten PNG ist er vollständig schwarz. „Lageristin“ steht jetzt ebenfalls in der Liste der erwarteten Stellen.
- **Ergebnis:** `npm test` ergibt 303 bestanden und 0 fehlgeschlagen, `npm run check` ist grün.

## Nachtrag: Sehr enge Tabellenspalten wie im Anonymisierer (30.12.2026)

- **Übernommen** aus dem Anonymisierer (Auftrag 31, Commit f880b30) in [src/schwaerzen/text.ts](src/schwaerzen/text.ts), Herkunft jeweils im Kommentar:
  - `zellenTrennen` mit den Anpassungen von dort: Eine Spaltengrenze bestätigen nur Zeilen desselben Blocks, Zeilen im Blocksatz bestätigen keine Spalte, und eine Lücke an einer Spaltengrenze darf schmaler als ein Leerzeichen sein (0,5 pt Toleranz statt 1 pt).
  - `spaltenanfang`: Eine Lücke im Tabellenkopf ab 0,1 Schriftgrößen gilt als Spaltengrenze, wenn mindestens zwei weitere Zeilen desselben Blocks dort einen Zellanfang oder ein rechtsbündiges Ende haben.
- **Zwei Abweichungen vom Anonymisierer**, beide auf den Testseiten nötig:
  - **Blocksatz:** Dort trennt jede Lücke über einer Schriftgröße eine Zeile in Abschnitte. In der zweispaltigen Gegenprobe aus LibreOffice sind die Wortlücken im Blocksatz aber 11,5 pt breit bei 11 pt Schrift. Die Zeile zählte dann nicht als Blocksatz, bestätigte eine Spalte, und aus der Zeile darunter wurde „03.02.2026 in⇥der Ambulanz vorgestellt.“. Hier gilt jetzt jede Folge von mindestens drei Stücken mit gleich breiten Lücken bis zu zwei Schriftgrößen als Blocksatz; eine anders breite Lücke (Spaltenzwischenraum) beendet die Folge.
  - **Negativer Nachlauf:** Bei 2 pt in Excel-Art sind im Kopf „Personalnummer Fallnummer Bemerkung“ beide Lücken schmaler als ein Leerzeichen. Der erste Durchgang rechnet die ganze Minderbreite dem Schnitt vor „Bemerkung“ zu; das vordere Stück ist dann 1,3 pt zu schmal, und im zweiten Durchgang war kein Schnitt mehr zulässig. Ein solcher negativer Nachlauf gilt jetzt als Spielraum nach unten, das letzte Stück ist mindestens so breit wie seine Glyphen.
- **Neue Test-PDF** `schwaerzen-sehr-eng.pdf` (gedruckt mit Edge): die engen Tabellen wie bisher, mit 2, 4, 6 und 12 pt Abstand, wie Word und wie Excel, mit und ohne Rahmenlinien, also 16 Tabellen.

  | Abstand | vorher | jetzt |
  |---|---|---|
  | 2 pt | keine Tabelle erkannt, Nummern ohne Vorschlag oder als Patientennummer | alle 4 Tabellen richtig |
  | 4 pt | mit Rahmen richtig, ohne Rahmen keine Tabelle | alle 4 Tabellen richtig |
  | 6 und 12 pt | richtig | richtig |

  Neue Prüfungen:
  - **Vorschläge:** In allen 16 Tabellen sind Art und Sicherheit je Zelle gleich. Personal- und Fallnummern sind sicher und haben die Art ihrer Spalte, die Namen sind Patient.
  - **Lage:** Jedes Rechteck sitzt auf seinem Textstück und reicht in keine Nachbarzelle derselben Zeile; das gilt jetzt auch für die bisherigen engen Tabellen. Im gespeicherten PNG sind alle Namen und Nummern rein schwarz.
  - **spaltenanfang:** Künstliche Textstücke mit Kopflücken von 0,12 Schriftgrößen. Mit zwei bestätigenden Zeilen (Anfänge oder rechtsbündige Enden) entstehen Spalten und Tabulatoren für leere Zellen, ohne Bestätigung nicht. Auf den PDF-Seiten ändert spaltenanfang nichts, weil ihre Kopflücken schon mindestens 0,15 Schriftgrößen breit sind.
- **Bisherige Seiten zeichengleich:** 102 bisherige Seiten aus 49 PDFs ergeben Zeichen für Zeichen denselben Seitentext wie vorher. Dazu gehören alle Test-PDFs, die 17 LibreOffice-PDFs aus Word und Excel samt Gegenproben und 12 weitere LibreOffice-PDFs mit 2, 4 und 12 pt. Die LibreOffice-Tabellen waren schon vorher bei 2 pt richtig, weil LibreOffice jede Zelle als eigenes Textstück schreibt.
- **Größe:** Die Startdateien sind gleich groß geblieben. Der nachgeladene Teil mit den Vorschlägen wächst von 9.241 auf 10.871 Byte.
- **Ergebnis:** `npm test` ergibt 308 bestanden und 0 fehlgeschlagen, `npm run check` ist grün.

## Nachtrag: pdf-textaufbereitung v1.0.0 und personendaten-erkennung v1.5.4 (31.12.2026)

- **Vergleichsstand vor dem Umbau:** Seitentext und Vorschläge (Typ, Text, Sicherheit, Begründung, Rechtecke) in beiden Arten des Dokuments, je ein Aufruf je Dokument wie im Browser. Erfasst sind alle 22 PDFs, die die Tests erzeugen, darunter die engen und sehr engen Tabellen, sowie 29 LibreOffice-PDFs aus Word und Excel samt Gegenproben: 51 PDFs, 110 Seiten, 2.492 Funde.
- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.5.4` (Commit 1fc6e76) und `npm install github:TDusberger/pdf-textaufbereitung#v1.0.0` (Commit 39bcac7), beide ausdrücklich. Versionstests für beide Pakete.
- **personendaten-erkennung 1.5.4 allein** (mit der alten Aufbereitung) ändert auf allen 51 PDFs nichts: 2.492 Funde, alle gleich. Die 40 Typen, die Quellen und die Wortlisten sind dieselben wie in 1.5.2, nur der Regelcode ist neu. Der nachgeladene Teil zur Erkennung wächst von 2.088.531 auf 2.092.276 Byte.
- **pdf-textaufbereitung** lädt nichts nach. Der Code steckt im nachgeladenen Teil zum Schwärzen, den der Service Worker schon kennt. Neu sind der Lizenzhinweis (MIT) in „Lizenzen“ und der Lizenztext unter `/lizenztexte/`; `npm run check` prüft beides.
- **Umbau:**
  - [src/schwaerzen/text.ts](src/schwaerzen/text.ts) ist nur noch eine dünne Schicht über `textebeneBauen` und `stelleZuRechtecken` aus dem Paket, mit `spaltenOhneKopf: true`.
  - [vorschlaege.ts](src/schwaerzen/vorschlaege.ts) liest Glyphenbreiten und Buchstabenpaare über `glyphenbreiten`, `breitenMesser` und `paareLesen(OPS, befehle)` aus derselben Befehlsliste. Die eigene Tabelle `OPS` hat dafür sechs Nummern mehr, und der Test vergleicht alle elf mit pdf.js.
- **Vergleich nachher** (nur durch die Aufbereitung): 44 von 110 Seiten haben einen anderen Text, die Funde steigen von 2.492 auf 2.620. Bei den Funden, die es vorher und nachher gibt, hat sich weder ein Typ noch eine Sicherheit geändert. Einzeln mit Ursache:
  1. **Mehrzeilige Zellen** (`zellenZusammenfassen` ist nicht im Paket):
     - **Text:** Ein in seiner Zelle umbrochener Name steht jetzt auf zwei Zeilen, zum Beispiel `Yasemin⇥481185⇥4711105⏎Oberreit`.
     - **Vorschläge:** Je Art fallen 64 Vorschläge weg und werden durch je zwei ersetzt. Das sind 58-mal „Yasemin Oberreit“ in den engen und sehr engen Tabellen und je 2-mal „Ludwig Brandstätter“, „Konrad Ulmenhof“ und „Henrike Falkenrath“ in der Word-Tabelle aus LibreOffice mit schmaler Namensspalte.
     - **Sicherheit:** Der zweite Teil ist sicher, wenn in seiner Zeile andere Zellen weiterlaufen („Brandstätter“, „Ulmenhof“). Steht er allein in der Zeile, ist er nur unsicher: „Oberreit“ 58-mal und „Falkenrath“ 2-mal je Art.
     - **Abdeckung:** Kein Wort verliert seine Schwärzung, jedes Rechteck sitzt auf seiner Zeile.
     - **Rückmeldung:** Das steht als Nr. 1 in [TEXTAUFBEREITUNG-RUECKMELDUNG.md](TEXTAUFBEREITUNG-RUECKMELDUNG.md), nachgebaut ist nichts.
  2. **Blocksatz:** In der zweispaltigen Gegenprobe und im Fließtext unter dem Briefkopf hat die alte Fassung Blocksatz-Zeilen an den gedehnten Wortlücken in Stücke geteilt. Der Text blieb dabei gleich, aber die Teilungsstellen lagen falsch. Das Paket lässt diese Zeilen ganz.
     - **Verschoben:** 51 Rechtecke je Art, um bis zu 4,87 pt.
     - **Abdeckung:** Vorher ließen 23 Funde bis zu 1,56 pt einer Glyphe frei, etwa das „D“ von „Dr. med. Joachim Wendelstein“ und die „0“ von „03.02.2026“. Jetzt ist keiner davon offen.
  3. **Geteilte Zellstücke in engen Edge-Tabellen:** Das Paket gibt einem geteilten Stück die Breite seiner Glyphen, ohne die Lücke vor der nächsten Zelle. 20 Rechtecke je Art enden deshalb bis zu 3,42 pt früher, nämlich am letzten Buchstaben statt mitten in der Lücke, zum Beispiel „Ludwig Brandstätter“. Bedeckt bleibt alles.
  4. **Nur Text, Vorschläge gleich:**
     - In den 12 Excel-Tabellen aus LibreOffice steht die Bemerkungsspalte jetzt in ihrer Tabellenzeile (`Ludwig Brandstätter⇥483920⇥4711882⇥Kontrolle in`), bisher am Ende der Tabelle.
     - Im Briefkopf stehen die zwei Blöcke jetzt nebeneinander mit Tabulator.
     - Im Formular steht wieder `Fallnummer: 4711882` statt mit Tabulator, wie vor dem Nachtrag zu engen Tabellen. Der Vorschlag Fallnummer bleibt.
- **Prüfung an den Glyphen:** Die Lage jeder Glyphe habe ich aus den Zeichenbefehlen berechnet, wie pdf.js sie zeichnet. Damit lassen sich alle Funde vorher und nachher prüfen, auch auf den LibreOffice-PDFs ohne „nur“-Fassung.
  - **Nachher** ist jeder Fund ganz bedeckt. Die einzige Ausnahme sind 0,13 pt Vorbreite am „r“ von „Ludwig Brandstätter“ in einer sehr engen Tabelle; das Rechteck dort ist unverändert und im PNG-Test rein schwarz.
  - **Glyphen der alten Funde:** Jede Glyphe, die vorher unter einem Rechteck lag, liegt auch nachher unter einem.
  - **Fremde Glyphen:** Rechtecke reichen weiter nur in Satzzeichen direkt am Wort. Das war vorher an 57 Stellen so, jetzt an 53.
- **Neue Prüfung:** In den engen und sehr engen Tabellen wird jeder Teil eines umbrochenen Namens als Person vorgeschlagen. Die Meldung nennt die Sicherheit („Yasemin“ sicher, „Oberreit“ unsicher).
- **Größe:** `index.html`, Start-JavaScript (458.655 Byte) und Start-CSS sind gleich groß geblieben. Der nachgeladene Teil mit den Vorschlägen wächst von 10.871 auf 17.184 Byte, die Lizenzanzeige (nur beim Aufklappen) von 8.759 auf 8.959 Byte. `sw.js` wächst um 47 Byte, weil der neue Lizenztext in der Dateiliste steht.
- **Rückmeldungen zur Textaufbereitung** stehen ab jetzt nur noch in [TEXTAUFBEREITUNG-RUECKMELDUNG.md](TEXTAUFBEREITUNG-RUECKMELDUNG.md).
- **Ergebnis:** `npm test` ergibt 311 bestanden und 0 fehlgeschlagen, `npm run check` ist grün.

## Nachtrag: personendaten-erkennung v1.6.1 und pdf-textaufbereitung v1.1.0 (01.01.2027)

Umbrochene Namen in Tabellenzellen sind wieder je ein sicherer Vorschlag. Auf allen 51 Vergleichs-PDFs ging dabei kein Vorschlag verloren, und keine Glyphe, die vorher geschwärzt war, ist jetzt offen. Tabellen, die nicht sicher gelesen werden konnten, zeigt der Editor jetzt violett mit Warnung und zwei Entscheidungen; bis jede solche Tabelle entschieden ist, lässt sich ihre Seite weder kopieren noch speichern. `npm test` ergibt 325 bestanden und 0 fehlgeschlagen, `npm run check` ist grün, nichts ist committet.

- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.6.1 github:TDusberger/pdf-textaufbereitung#v1.1.0`, ausdrücklich (Commits b31df65 und 1de8fd8). Die Versionstests prüfen 1.6.1 und 1.1.0.
- **Vergleichsstand** vor dem Umbau wie beim letzten Mal: 51 PDFs (22 Test-PDFs, 29 LibreOffice-PDFs samt Gegenproben), 110 Seiten, beide Arten des Dokuments, Seitentext und Vorschläge mit Typ, Sicherheit und Rechtecken. Das waren 2.620 Funde, derselbe Stand wie am Ende des letzten Nachtrags.
- **personendaten-erkennung 1.6.1 allein** ändert auf allen 51 PDFs nichts: 2.620 Funde, alle gleich.
- **pdf-textaufbereitung 1.1.0 mit `zellenZusammenfassen: true`:** 30 Seiten haben einen anderen Text, nur in `schwaerzen-eng`, `schwaerzen-sehr-eng` (je mit „nur“-Fassung) und den zwei Word-Tabellen aus LibreOffice mit schmaler Namensspalte. Einzeln:
  - **Zusammengefasst:** Je Art werden 128 Teilvorschläge wieder zu 64 Vorschlägen: „Yasemin Oberreit“ 58-mal, „Henrike Falkenrath“, „Ludwig Brandstätter“ und „Konrad Ulmenhof“ je 2-mal. Alle 64 sind sicher; vorher war der zweite Teil bei „Oberreit“ und „Falkenrath“ nur unsicher. Die Rechtecke sind genau dieselben wie vorher, nur in einem Vorschlag, eines je Seitenzeile.
  - **Sonst gleich:** Die übrigen 2.364 Funde haben denselben Typ, dieselbe Sicherheit und dieselben Rechtecke.
  - **Gegen die frühere eigene Aufbereitung** (vor der Umstellung auf das Paket): kein verlorener, neuer oder anders eingestufter Vorschlag. Anders liegen nur die 142 Rechtecke, die der letzte Nachtrag erklärt (Blocksatz, geteilte Zellstücke).
  - **Einschränkung:** Eine Bemerkung, die Edge erst nach der nächsten Zelle weiterschreibt, bleibt eine eigene Zeile (`Kontrolle in⏎⇥⇥⇥sechs Wochen`). Das war in der früheren eigenen Aufbereitung genauso, und auf den Testdateien steht dort keine Personenangabe.
- **Prüfung an den Glyphen** wiederholt, mit der Lage jeder Glyphe wie pdf.js sie zeichnet:
  - **Alte Funde gegen neue Rechtecke:** Jede Glyphe, die vorher unter einem Rechteck lag, liegt auch nachher darunter.
  - **Nur teilweise bedeckt** ist weiter nur der bekannte Fall: 0,13 pt Vorbreite am „r“ von „Ludwig Brandstätter“ in der sehr engen Tabelle, vorher wie nachher, im PNG-Test rein schwarz.
  - **Satzzeichen am Wort:** Rechtecke reichen an genau denselben Stellen wie vorher in ein Komma oder einen Punkt direkt am Wort.
- **Zweifelhafte Tabellen** (`zweifelhafteTabellen`):
  - **Im Editor:** Die Fläche ist violett markiert, anders als der gelbe Rand unsicherer Vorschläge und der orangefarbene der übrigen. Ganz oben in der Leiste steht „Diese Tabelle konnte nicht sicher gelesen werden. Namen darin können fehlen. Bitte prüfen.“ mit **Ganzen Block schwärzen** und **Geprüft, so lassen**. Danach bleibt die Karte mit dem Stand und **Entscheidung ändern**. „Ganzen Block schwärzen“ legt ein Rechteck über die ganze Fläche; es lässt sich wie eines von Hand verschieben oder löschen, gelöscht ist der Block wieder offen.
  - **Kopieren und Speichern:** Alle Wege sind gesperrt, solange auf den betroffenen Seiten ein Block offen ist, auch die Knöpfe an der einzelnen Kachel. Die Kachel sagt „Tabelle noch nicht geprüft – …“. Ein Klick meldet, was fehlt („Noch nicht möglich: Eine Tabelle auf Seite 1 ist nicht geprüft. …“), öffnet den Editor beim Block und setzt den Fokus auf „Ganzen Block schwärzen“. Die Sperre gilt auch für Seiten, deren Editor nie offen war.
  - **„Unsichere prüfen“** zählt offene Blöcke mit und springt nach Seite und Stelle zu ihnen.
  - **Texte** auf Deutsch und Englisch, ohne Fachbegriffe. pdf-zu-bild ist eine deutsche Seite; die englische Fassung greift, wenn die Seite als englisch ausgezeichnet ist.
  - **Lücke im Paket, überbrückt:** Mit `spaltenOhneKopf: true` meldet das Paket den Block in `wieLeerzeichen.pdf` gar nicht und in `telefonRechts.pdf` ohne die letzte Zeile. Es nimmt alle Tabellen aus, auch die ohne Kopf, zu denen die Zeilen unter dem Kopf dann zählen. [text.ts](src/schwaerzen/text.ts) holt die Blöcke zusätzlich aus einem zweiten Aufruf mit der strengen Regel und überträgt sie über die Textelemente; der Text bleibt der des ersten Aufrufs. Die Lücke steht als Nr. 2 in [TEXTAUFBEREITUNG-RUECKMELDUNG.md](TEXTAUFBEREITUNG-RUECKMELDUNG.md).
  - **Auf den 51 Vergleichs-PDFs** gibt es keinen Block; Text und Vorschläge sind mit der Überbrückung unverändert.
- **Test mit `wieLeerzeichen.pdf`:** Die Datei stammt aus den Tests des Anonymitäts-Checks, liegt auch im Paket unter `test/pdf/check/` und jetzt in `tests/dateien/`; alle Angaben darin sind erfunden. Geprüft wird:
  - der Block über die ganze Tabelle, mit „Ottokar Wiesengrund“, den die Erkennung dort nicht vorschlägt;
  - Karte, Farbe und Knöpfe im Editor und der Sprung von „Unsichere prüfen“;
  - die Sperre von Speichern, „Alle Seiten speichern“ und Kopieren, ohne Download;
  - nach „Ganzen Block schwärzen“: im PNG mit 100 dpi ist „Ottokar Wiesengrund“ ganz schwarz, vorher stand dort Schrift;
  - „Entscheidung ändern“, die englischen Texte und „Geprüft, so lassen“ (Speichern geht, der Name bleibt lesbar).

  Ein weiterer Test stellt sicher, dass keine der übrigen Test-PDFs einen Block ergibt.
- **Neue Stufe `passwort-kontext:unbestaetigt`:** Sie kommt aus dem Paket als `sicherheit: "unsicher"` mit der Begründung „Ein Wort nach „Passwort ist“ – vielleicht ein Passwort“. Neu ist, dass pdf-zu-bild jede Stufe außer „sicher“ und „wahrscheinlich“ als unsicher behandelt, auch eine künftige: vorausgewählt, gelb markiert, nie weggelassen. Bisher wäre eine unbekannte Stufe ohne gelben Rand durchgegangen. Neue Test-PDF `schwaerzen-passwort.pdf` mit „Das Passwort ist Nordlicht.“.
- **Neu in der Erkennung seit 1.6.0: zwei nachgeladene Fachwortlisten**, medizinische Fachwörter aus Wikidata (CC0) und aus Wiktionary (CC BY-SA 4.0), dazu eigene Markerkürzel. Laut Paket nutzt die Erkennung selbst sie nicht, `ladeWoerterbuecher()` lädt sie aber mit.
  - **Lokal und offline:** Sie werden als eigene Dateien vom selben Server ausgeliefert, stehen für den Offline-Betrieb in `sw.js` und mit ihren Quellen in „Lizenzen“. `npm run check` bestätigt beides, es gibt keine fremden Hosts, die CSP ist unverändert.
  - **Größe:** Die nachgeladene Erkennung wächst von 2.092.276 auf 2.588.883 Byte, gepackt auf rund 1,05 MB. Davon entfallen 209 KB gepackt auf die zwei neuen Listen. Der Editor sagt deshalb jetzt „rund 1 MB“ statt „rund 0,8 MB“, die README ebenso.
- **Größe der eigenen Dateien:**

  | Datei | vorher | jetzt |
  |---|--:|--:|
  | `index.html`, Start-CSS | 35.953, 20.933 | unverändert |
  | Start-JavaScript | 458.655 | 458.666 |
  | `sw.js` | 4.158 | 4.264 |
  | Schwärzen (JS, CSS) | 27.113, 5.698 | 32.823, 6.521 |
  | Vorschläge | 17.184 | 21.522 |
  | Lizenzanzeige | 8.959 | 11.082 |

  Die 11 Byte mehr im Start-JavaScript kommen daher, dass die Knöpfe an der einzelnen Kachel ihre Seite jetzt an die Prüfung vor dem Speichern übergeben; sonst wären sie nicht gesperrt. `sw.js` nennt die zwei neuen Wortlisten, die Lizenzanzeige ihre Quellen.
- **Ausreißer beim Bauen, wieder aufgetreten:** Nach `npm test` aus der Git-Bash war die Start-JavaScript-Datei zweimal 902.253 Byte groß; pdf.js steckte darin doppelt. Es reichte, den Zeitstempel einer Quelldatei zu ändern. Aus PowerShell ergab derselbe Stand immer 458.666 Byte, und danach auch die Git-Bash wieder. Ein Versuch mit einem anderen Pfad für den Alias `#plattform` blieb ohne klares Ergebnis, weil die Gegenprobe den Fehler nicht mehr zeigte; [vite.config.ts](vite.config.ts) ist unverändert. Der ausgelieferte Stand in `dist-web` ist der normale mit 458.666 Byte. Vercel baut unter Linux und sollte nicht betroffen sein. Eine Prüfung in `npm run check`, dass pdf.js nur einmal in der Startdatei steht, würde einen solchen Build abfangen.
- **Ergebnis:** `npm test` ergibt 325 bestanden und 0 fehlgeschlagen (Web 89, Feinheiten 61, Schwärzen 159, Wechsel 16), `npm run check` ist grün.

## Nachtrag: Schutz gegen doppeltes pdf.js im Build (01.01.2027)

**Ergebnis:** `npm run check` schlägt jetzt fehl, wenn pdf.js mehr als einmal im Start-JavaScript steckt oder das Start-JavaScript größer als 520.000 Byte ist. An einer künstlich verdoppelten Kopie schlagen beide Prüfungen an, am sauberen Build keine. Die Ursache des doppelten pdf.js ist weiter offen.

- **Prüfung** (Punkt 9 in [scripts/check-build-web.mjs](scripts/check-build-web.mjs)):
  - **Merkmal:** Gezählt wird die Fehlermeldung „does not match the Worker version“. Sie steht in jeder Kopie von pdf.js genau einmal und bleibt beim Verkleinern erhalten. Geprüft werden alle JavaScript-Dateien, die `index.html` beim Start lädt. Erwartet wird genau 1; 0 schlägt also auch an.
  - **Obergrenze:** 520.000 Byte für das Start-JavaScript, normal sind es 458.666 Byte. Die Meldung nennt die Größe, die Grenze und die Datei.
  - **Zum Testen der Prüfung:** Das Skript nimmt wahlweise einen anderen Ordner als `dist-web` an (`node scripts/check-build-web.mjs <Ordner>`).
- **Künstlicher Fall:** In einer Kopie von `dist-web` habe ich die Startdatei zweimal hintereinandergehängt (917.332 Byte). Die Prüfung endet mit Exit-Code 1 und meldet „pdf.js steckt 2-mal im Start-JavaScript“ sowie die Überschreitung der Grenze. Eine zweite Kopie mit nur 70.000 Byte Füllkommentar (528.670 Byte) meldet nur die Größe.
- **Sauberer Build:** `npm test` mit 325 bestanden, 0 fehlgeschlagen, danach `npm run check` grün: „pdf.js einmal in der Startdatei (458.666 Byte)“.
- **Ursache:** nicht gefunden, die Suche habe ich nach kurzer Zeit beendet.
  - **Bekannt:** Nur pdf.js ist doppelt, der übrige Startcode nicht. Die Quellkarte nennt `pdf.mjs` unter einem einzigen Pfad.
  - **Nachgestellt:** Von zwölf Builds aus der Git-Bash heute waren die ersten beiden doppelt (902.253 Byte), die zehn folgenden normal, auch nach `touch` einer Datei.
  - **Ausgeschlossen:** Am Groß- oder Kleinbuchstaben des Laufwerks liegt es nicht; Builds mit `C:\` und `c:\` waren gleich groß.
  - **Folgerung:** Der Fehler tritt offenbar nur zeitweise auf. Die neue Prüfung fängt ihn ab, weil `npm run build` und `npm test` sie nach jedem Build ausführen.

## Nachtrag: personendaten-erkennung v1.6.2 und pdf-textaufbereitung v1.1.1, danach eingefroren (01.01.2027)

**Ergebnis:** Auf allen 53 Vergleichs-PDFs sind Seitentext, Vorschläge, Rechtecke und zweifelhafte Blöcke nach der Umstellung genau gleich wie vorher, in beiden Arten des Dokuments. Die Überbrückung für zweifelhafte Tabellen ist ohne Verlust zurückgebaut, weil das Paket die vollständigen Blöcke jetzt selbst liefert. Die beiden Fachwortlisten, die nur `ladeFachlexikon()` lädt, sind nicht mehr im Build; der erste Download der Wortlisten sinkt von rund 1,06 MB auf rund 0,85 MB (gepackt).

**Unbemerkt durchgegangen:** nichts. In `wieLeerzeichen.pdf` und `telefonRechts.pdf` werden „Ottokar Wiesengrund“ und die Fallnummern nicht vorgeschlagen, sie liegen aber im markierten Block, der das Speichern sperrt. Die bekannte Stelle am „r“ von „Ludwig Brandstätter“ (0,13 pt nicht bedeckt, siehe frühere Nachträge) ist ein Vorschlag und unverändert.

**Ab jetzt gilt:** Erkennung und Textaufbereitung sind in pdf-zu-bild eingefroren, ohne eigene Nachbauten oder Überbrückungen. Auffälligkeiten stehen nur noch in [TEXTAUFBEREITUNG-RUECKMELDUNG.md](TEXTAUFBEREITUNG-RUECKMELDUNG.md), ohne Erwartung auf Umsetzung. Die Datei sagt das jetzt auch oben.

- **Umstellung:** `npm install github:TDusberger/personendaten-erkennung#v1.6.2 github:TDusberger/pdf-textaufbereitung#v1.1.1` hat [package.json](package.json) und die Sperrdatei direkt gesetzt (Commits b6a74e5 und 7fe2534). Die Versionstests prüfen 1.6.2 und 1.1.1, die [README.md](README.md) nennt beide.
- **Vergleich:** Vorher mit 1.6.1/1.1.0 samt Überbrückung, nachher mit 1.6.2/1.1.1 ohne Überbrückung. Verglichen wurden 53 PDFs: die 51 aus den letzten Umbauten (Test-PDFs, LibreOffice-PDFs aus Word und Excel samt Gegenproben) sowie `wieLeerzeichen.pdf` und `telefonRechts.pdf`.

  | | vorher | nachher |
  |---|--:|--:|
  | Seiten mit anderem Text | – | 0 von 112 |
  | Funde (beide Arten) | 2.520 | 2.520, davon 0 weg, 0 neu, 0 mit anderem Typ, anderer Sicherheit oder anderen Rechtecken |
  | zweifelhafte Blöcke | 2 (je 0–202) | 2 (je 0–202), gleich |

  Es gibt also keine Abweichung, die eine Ursache bräuchte. Die neuen Fälle des Pakets (Name neben senkrecht mittigen Zellen, Tabelle ohne Kopf am Seitenanfang) kommen in diesen PDFs nicht vor.
- **Glyphenprüfung:** Die Lage jeder Glyphe, wie pdf.js sie zeichnet, gegen die Rechtecke: vorher und nachher Zeile für Zeile dieselbe Ausgabe. Keine vorher bedeckte Glyphe wird frei. Nur teilweise bedeckt bleibt die bekannte Stelle (zweimal, in `schwaerzen-sehr-eng.pdf` und der Fassung „nur“). Die 62 Überstände in Nachbarglyphen sind dieselben.
- **Rückbau der Überbrückung:** In [text.ts](src/schwaerzen/text.ts) ist der zweite Aufruf mit der strengen Regel entfernt, samt der Zuordnung über Schrift und Grundlinie. `seitentextBauen` ruft jetzt nur noch `textebeneBauen(…, { spaltenOhneKopf: true, zellenZusammenfassen: true })` auf.
  - **Direkt aus dem Paket:** Beide PDFs bekommen den Block 0–202 (`art: 'kopf'`), gleich dem Block der strengen Regel. Mit 1.1.0 fehlte er ohne Überbrückung bei `wieLeerzeichen.pdf` ganz und endete bei `telefonRechts.pdf` vor der letzten Zeile.
  - **Test:** Node prüft das für beide PDFs (`telefonRechts.pdf` liegt jetzt neben `wieLeerzeichen.pdf` in `tests/dateien/`, beide aus den Test-PDFs des Pakets). Im Browser ist bei `telefonRechts.pdf` das Speichern gesperrt, und nach „Ganzen Block schwärzen“ ist die letzte Zeile „Konrad Ulmenhof“ im PNG ganz schwarz. Der bisherige Test mit `wieLeerzeichen.pdf` läuft unverändert weiter.
  - Nr. 2 steht in der Rückmeldedatei als erledigt.
- **Tabelle ohne Kopf am Seitenanfang** (neu im Paket, `art: 'fortsetzung'`): Sie erscheint im Editor wie jede zweifelhafte Tabelle, mit derselben Warnung, denselben zwei Entscheidungen und derselben Sperre. Eine eigene Beschriftung habe ich nicht eingebaut. Die [README.md](README.md) nennt den Fall.
- **Fachwortlisten:**
  - **Ursache:** `ladeFachlexikon()` habe ich nicht eingebaut. Trotzdem blieben die beiden Listen zunächst im Build, weil [vorschlaege.ts](src/schwaerzen/vorschlaege.ts) das ganze Paket nachlud und der Bundler dann alle Exporte behält, auch `ladeFachlexikon()` mit seinen Listen.
  - **Lösung:** Das neue Modul [erkennung.ts](src/schwaerzen/erkennung.ts) gibt nur `ladeWoerterbuecher` und `erkenneStufe1` weiter, und `vorschlaege.ts` lädt dieses nach. In [vite.config.ts](vite.config.ts) landet sein Stück im Ordner der Erkennung, sodass es weiter erst beim ersten Gebrauch geladen wird.
  - **sw.js** führt die Listen von selbst nicht mehr.
  - **Lizenzanzeige:** Sie zeigt die zwei Quellen („Medizinisch-biologische Fachwörter: …“ aus Wikidata und „… mit Beugungsformen“ aus Wiktionary) nicht mehr, über die Auswahl in [quellen.ts](src/quellen.ts). Die Kürzel-Liste der Marker bleibt, weil die Erkennung sie fest einbindet.
  - **Build-Prüfung** in [check-build-web.mjs](scripts/check-build-web.mjs): Sie verlangt nur noch die ausgelieferten Quellen und schlägt fehl, wenn eine der beiden Listen wieder im Build auftaucht; an einer Testkopie geprüft. Dass die beiden Quellen nicht angezeigt werden, prüft der Browsertest. Der Dateitext allein taugt dafür nicht, weil die Quellenliste des Pakets vollständig als Daten in der Lizenzdatei steckt.

  | | vorher | nachher |
  |---|--:|--:|
  | Erkennung und Wortlisten, ungepackt | 2.589.958 Byte | 2.095.205 Byte |
  | dasselbe, gepackt (gzip -9, je Datei) | rund 1.057.000 Byte | 845.430 Byte |
  | davon Fachwortlisten Wikidata und Wiktionary | 431.601 + 60.986 Byte | – |
  | Start-JavaScript | 458.666 Byte | 458.666 Byte |
  | `index.html`, Start-CSS | 35.953, 20.933 Byte | unverändert |
  | `sw.js` | 4.264 Byte | 4.163 Byte |
  | Lizenzanzeige (nachgeladen) | 11.082 Byte | 11.241 Byte |
  | Vorschläge (nachgeladen) | 21.522 Byte | 21.626 Byte |

  Im Editor und in der README steht jetzt „rund 0,8 MB“ statt „rund 1 MB“.
- **Prüfungen:** `npm test` mit 329 bestanden, 0 fehlgeschlagen (web 89, feinheiten 61, schwaerzen 163, wechsel 16). `npm run check` ist grün, auch die neue Prüfung „pdf.js einmal in der Startdatei (458.666 Byte)“. Die Sperrliste für interne Begriffe ergibt keine Treffer, CSP und `vercel.json` sind unverändert.
