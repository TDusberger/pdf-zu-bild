# Bericht – Bezeichnungen wie im Anonymitäts-Check, enge Tabellen, personendaten-erkennung 1.3.1

Stand: 28.12.2026 · `npm test` grün (**267 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Bezeichnungen:** ADRESSE heißt jetzt „Straße, Postfach“, AUFTRAGSNUMMER „Auftrags- oder Labornummer“. Die sechs Personentypen heißen wie im Anonymitäts-Check „Person (…)“. 33 der 40 Bezeichnungen waren schon gleich.
- **Enge Tabellen wurden vorher fast nie richtig erkannt.** In 19 Test-PDFs wie aus Word und Excel bekamen bei 6 und 10 pt keine Personal- oder Fallnummer den Typ ihrer Spalte. Jetzt bekommen alle ihn, bis auf eine Nummer je Tabelle, die in einer Zeile mit leeren letzten Zellen steht. Auch sie wird vorgeschlagen und geschwärzt, nur als Patientennummer.
- **personendaten-erkennung steht auf v1.3.1**, das Rückmeldung Nr. 18 behebt. Es gibt **keinen Platzhalter** für leere Zellen. Nach einer Zeile mit nur einer gefüllten Zelle werden die Nummern der folgenden Zeilen in allen zwölf Testtabellen mit ihrem Spaltentyp vorgeschlagen.
- **Fließtext bleibt unverändert.** Der Seitentext der 51 bisherigen Testseiten ist Zeichen für Zeichen gleich, ebenso bei Blocksatz, zweispaltigem Satz und einem Briefkopf in zwei Blöcken.

## 1. Bezeichnungen

Verglichen mit `src/texte.ts` (`ARTEN`) im Anonymitäts-Check, dort nur gelesen.

| Typ | pdf-zu-bild vorher | Anonymitäts-Check | pdf-zu-bild jetzt |
|---|---|---|---|
| PATIENT | Patient | Person (Patient, Betroffene) | wie Check |
| ANGEHOERIGER | Angehörige | Person (Angehörige) | wie Check |
| ARZT | Ärztlicher Dienst | Person (ärztlicher Dienst) | wie Check |
| PFLEGE | Pflege | Person (Pflege) | wie Check |
| PERSONAL | Weiteres Personal | Person (weiteres Personal) | wie Check |
| PERSON | Andere Person | Person (andere) | wie Check |
| ADRESSE | Straße | Straße, Postfach | wie Check |
| AUFTRAGSNUMMER | Auftragsnummer | Auftragsnummer | **Auftrags- oder Labornummer** |
| METADATEN | – | Versteckte Angaben (Metadaten) | – |

- **Personen:** Die Bezeichnungen des Checks sind besser. Im Lebenslauf ist die Hauptperson keine Patientin, „Pflege“ allein liest sich wie eine Angabe zur Pflege, und in der Übersicht je Typ stehen alle Personen alphabetisch beieinander.
- **AUFTRAGSNUMMER:** Laut Paket umfasst der Typ seit 1.3.0 auch Labor-, Proben- und Einsendenummern sowie Mandatsreferenzen. Hier weicht pdf-zu-bild jetzt vom Check ab. Vorschlag: Der Check übernimmt „Auftrags- oder Labornummer“.
- **METADATEN** ist ein eigener Typ des Checks für versteckte Angaben in Dateien. Für Bilder aus PDF-Seiten gibt es nichts Entsprechendes.

## 2. Enge Tabellen

### Wie geprüft

- **LibreOffice:** Mit Python habe ich erfundene .docx- und .xlsx-Dateien erzeugt und mit LibreOffice 26.8 in PDF umgewandelt. Es sind 13 Fassungen:
  - Abstände 6, 10 und 20 pt, jeweils mit und ohne Rahmenlinien.
  - Eine Word-Fassung mit schmaler Namensspalte, in der die Namen umbrechen.
  - In Excel stehen die Zahlen rechtsbündig.
  - Jede Tabelle hat eine leere mittlere Zelle, leere letzte Zellen, eine Zeile nur mit dem Namen und mehrzeilige Bemerkungen.

  Echte Exporte aus Microsoft Word und Excel waren nicht möglich; die Skripte liegen nur im Arbeitsordner, nicht im Projekt.
- **Edge:** Für `npm test` gibt es dieselben Fälle als neues Test-PDF aus dem Edge-Druck, 6 Seiten mit 12 Tabellen. So braucht der Testlauf kein LibreOffice.

### Ergebnis

Gezählt sind Personal- und Fallnummern, die mit dem Typ ihrer Spalte vorgeschlagen werden. Beide Spalten wurden mit personendaten-erkennung 1.3.1 gemessen. „Vorher“ ist das alte `text.ts`.

| PDF | vorher | jetzt |
|---|---|---|
| LibreOffice, Word und Excel, 6 und 10 pt, mit und ohne Rahmen (9 PDFs, auch die mit umbrechenden Namen) | je 0 von 7 | je 6 von 7 |
| LibreOffice, Word und Excel, 20 pt, mit und ohne Rahmen (4 PDFs) | je 6 von 7 | je 6 von 7 |
| Edge, Word und Excel, 6 und 10 pt (4 Seiten mit je 2 Tabellen) | je 0 von 12 | je 10 von 12 |
| Edge, Word und Excel, 20 pt (2 Seiten mit je 2 Tabellen) | je 4 von 12 | je 10 von 12 |

Die fehlende Nummer ist immer die Personalnummer in der Zeile, deren letzte Zellen leer sind (siehe Abschnitt 3). Sie wird als Patientennummer vorgeschlagen und geschwärzt.

### Ursachen

1. **Lücke kleiner als ein Tabulator.** Bisher trennte nur eine Lücke von mehr als 1,5 Schriftgrößen eine Spalte ab. Bei 6 pt Abstand und 11 pt Schrift sind es höchstens 0,7. Aus „Ludwig Brandstätter 483920“ wurde ein Feld.
2. **pdf.js fasst enge Zellen zusammen.** Bei 6 pt liefert pdf.js „Ludwig Brandstätter 481037“ oder „Personalnummer Fallnummer Bemerkung“ als ein Element.
3. **Zellenweise geschriebene Tabellen.** Word und Edge schreiben eine umbrochene Zelle ganz, bevor die nächste kommt, also „Ludwig“, „Brandstätter“ und dann zurück nach oben zu „483920“. Daraus wurden drei Zeilen.
4. **Leere Zellen** standen ohne Tabulator davor. Die Zelle rechts davon rückte dann eine Spalte nach links.

### Änderung in `src/schwaerzen/text.ts`

- **Spalten über mehrere Zeilen:**
  - Eine Spaltengrenze ist ein waagrechter Bereich, der in aufeinanderfolgenden Zeilen frei bleibt.
  - In mindestens zwei Zeilen muss links und rechts davon Text stehen, mindestens einmal mit einer deutlichen Lücke.
  - Die Zellen auf beiden Seiten müssen bündig stehen, mit gleichem Anfang oder gleichem Ende, wie bei rechtsbündigen Zahlen.
  - Eine Zeile, die eine Grenze überdeckt, beendet die Tabelle; das ist typischerweise Fließtext.
- **Zusammengefasste Elemente teilen:** Beginnt ein Wort darin dort, wo in anderen Zeilen eine Spalte beginnt oder endet, und erklärt die Lücke dort die ganze Mehrbreite gegenüber den Glyphen, wird das Element geteilt. Die Glyphenbreiten misst `vorschlaege.ts` schon für die Rechtecke; dort wird die Seite jetzt zuerst vermessen, dann der Text gebaut.
- **Zellenweise geschriebene Zeilen zusammenfassen:** Die Zeilen einer Zelle werden mit Leerzeichen verbunden, zum Beispiel „Ludwig Brandstätter⇥483920⇥4711882⇥Kontrolle in sechs Wochen“. Das wird nur übernommen, wenn dabei eine Tabelle herauskommt.
- **Tabulatoren nach Spalten:** In Tabellen mit erkennbarem Kopf steht vor jeder Zelle ein Tabulator je Spalte davor, auch über leere Zellen hinweg, zum Beispiel „Paula Eschenbach⇥⇥4711004⇥Visite am Montag“. Leere Zellen am Zeilenende entfallen. Platzhalter gibt es nicht.
- **Rahmenlinien** nutze ich nicht. Die Fassungen mit und ohne Rahmen ergeben denselben Text, die Ausrichtung der Zellen reicht.

### Gegenproben

- **Bisherige Test-PDFs:** Der Seitentext aller 51 Seiten ist alt und neu gleich. Dazu gehören Entlassungsbericht, Lebenslauf, Arztbrief, die bisherige Tabelle, die von Hand geschriebenen PDFs mit Zeichen- und Wortabstand und gedrehter Seite sowie das 24-seitige Dokument.
- **Dokumente ohne Tabelle aus LibreOffice:** Blocksatz unter einem zweiblockigen Briefkopf und zweispaltiger Blocksatz sind unverändert.
  - Bevor ich das Bündigkeitskriterium und die Regel für geteilte Elemente ergänzt hatte, entstanden dort falsche Tabulatoren, zum Beispiel „Herr Ludwig⇥Brandstätter“. Diese Fälle haben die Regeln geformt.
- **Formular „Bezeichnung⇥Wert“:** Eine Zeile ändert sich, aus „Fallnummer: 4711882“ wird „Fallnummer:⇥4711882“, wie in den Zeilen darüber. Formulare zählen nicht als Tabelle mit Kopf, weil ihre erste Zeile Werte enthält.

## 3. Leere Zellen mit personendaten-erkennung 1.3.1

- **Installiert:** `npm install github:TDusberger/personendaten-erkennung#v1.3.1` (Commit 04f76c1). `package.json` und `package-lock.json` zeigen auf v1.3.1, der Versionstest prüft 1.3.1.
- **Kein Platzhalter:** Den „–“ für leere Zellen aus meiner ersten Fassung habe ich wieder entfernt. Ein Test prüft, dass im Seitentext der zwölf Testtabellen keiner steht.

Ergebnis für die Zeilen der zwölf Testtabellen (`npm test`, Abschnitt „Enge Tabellen“); die Nummern sind die der ersten Tabelle, die anderen verhalten sich gleich:

| Zeile | Text, wie er an das Paket geht | Vorschlag |
|---|---|---|
| 1, alle Zellen gefüllt | `Ludwig Brandstätter⇥480037⇥4711001⇥Kontrolle in sechs Wochen` | Person (Patient, Betroffene), Personalnummer, Fallnummer |
| 2, letzte Zellen leer | `Henrike Falkenrath⇥480074` | Person (Patient, Betroffene); die Nummer als **Patientennummer** („Nummer nach dem Namen (Etikett, Armband)“) |
| 3, nur eine Zelle gefüllt | `Klara Birkenfeld` | **Person (andere)** statt Person (Patient, Betroffene), Begründung „Vorname aus Wörterbuch mit Nachnamen, der zugleich ein Ortsname ist“ |
| 4, Mitte leer, nach der halbleeren Zeile | `Paula Eschenbach⇥⇥4711004⇥Visite am Montag` | Person (Patient, Betroffene), Fallnummer |
| 5, alle gefüllt, Name umbrochen | `Yasemin Oberreit⇥480185⇥4711005` | Person (Patient, Betroffene), Personalnummer, Fallnummer |

- **Nr. 18 ist behoben:** Nach der halbleeren Zeile werden die Nummern der Zeilen 4 und 5 in allen zwölf Tabellen mit dem Typ ihrer Spalte vorgeschlagen.
- **Grenze laut Paket:** Der Wert der halbleeren Zeile wird keiner Spalte zugeordnet. In den Vorschlägen erscheint „Klara Birkenfeld“ deshalb als „Person (andere)“ mit der Begründung aus dem Wörterbuch, nicht als „Person (Patient, Betroffene)“ mit „Name in einer Tabellenzeile nach ‚Name‘“. Geschwärzt wird der Name trotzdem. Eine halbleere Zeile mit einer einzelnen Nummer statt eines Namens würde nur vorgeschlagen, wenn das Paket die Nummer auch ohne Spalte erkennt.
- **Weiter offen im Paket:** Sind die letzten Zellen einer Zeile leer, nimmt das Paket die Nummer nach dem Namen als Patientennummer („Etikett, Armband“), auch mit Tabulator am Ende (`Henrike Falkenrath⇥481074⇥`). Mit leerer Mitte stimmt es in den Testtabellen. In einer kleinen Probe, in der die Zeile mit leerer Mitte direkt unter dem Kopf steht (`Ludwig Brandstätter⇥⇥4711882`), wurde die Fallnummer dagegen ebenfalls zur Patientennummer. Beides wäre eine neue Rückmeldung; die Datei `ERKENNUNG-RUECKMELDUNG.md` im Check habe ich nicht geändert.

**Lage der Schwärzungen:** Geprüft wird weiter zweifach:

- **In Node** für alle 258 Elemente der 12 Tabellen: Jedes Element steht an seiner Stelle im Text, und sein Rechteck deckt seine Textkoordinaten ab, ohne breiter zu sein.
- **Im gespeicherten Bild (100 dpi):** Alle Tintenpixel der Namen und Nummern sind reines Schwarz, auch die der Zeilen 2 und 3.

## Grenzen

- **Eine Tabellenzeile, in der nur eine Zelle gefüllt ist und deren Inhalt umbricht** („Klara“ / „Birkenfeld“), zählt als zwei Zeilen. Ohne Rahmenlinien ist das nicht von zwei Zeilen mit je einem Namen zu unterscheiden. In der Word-Fassung mit umbrechenden Namen wird „Klara Birkenfeld“ deshalb nicht vorgeschlagen, die Nummern aber schon.
- **Kopfzeilen, die mitten im Wort umbrechen** („Personalnum“ / „mer“), erkennt das Paket nicht als Kopf; die Werte bekommen dann keinen Spaltentyp. Das kommt nur bei sehr schmalen Spalten vor.
- **Geprüft** ist mit LibreOffice und Edge, nicht mit Microsoft Word und Excel selbst.

## Größe

Gemessen in `dist-web`, in Byte.

| Datei | vorher | jetzt |
|---|---|---|
| `index.html` | 36.517 | 36.517 |
| Start-JavaScript | 458.282 | 458.282 |
| Start-CSS | 20.933 | 20.933 |
| `schwaerzen-…js` (nachgeladen) | 24.114 | 24.195 |
| `vorschlaege-…js` (nachgeladen, enthält `text.ts`) | 3.919 | 8.884 |

## Tests

`tests/schwaerzen.test.mjs` hat jetzt 117 statt 113 Prüfungen. Neu sind:

- **Bezeichnungen:** „Straße, Postfach“, „Auftrags- oder Labornummer“ und „Person (…)“.
- **Enge Tabellen, Typen:** Die Nummern der 12 Tabellen bekommen den Typ ihrer Spalte, auch nach der halbleeren Zeile und bei leerer Mitte. In Zeile 2 genügt ein Vorschlag als Nummer, in Zeile 3 einer als Person; beide Typen gibt der Testlauf aus.
- **Enge Tabellen, Lage:** Es steht kein Platzhalter im Text, und kein Element und kein Rechteck ist verschoben.
- **Enge Tabellen, Bild:** Im PNG sind alle Namen und Nummern schwarz.

Angepasst sind die Prüfungen, die die alten Personenbezeichnungen nannten, und der Versionstest (1.3.1). Mit der alten `text.ts` scheitern die neuen Tabellentests. Die Web-Gruppen sind unverändert grün (89 und 61).
