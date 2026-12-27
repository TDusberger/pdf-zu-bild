# Bericht – personendaten-erkennung auf v1.2.0 angehoben

Stand: 21.12.2026 · `npm test` grün (**326 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Das Paket steht auf v1.2.0** (Commit 9f87795). Ein bloßes `npm install` nach der Änderung in `package.json` hat die Sperrdatei nicht angepasst und v1.0.0 behalten. Erst `npm install github:TDusberger/personendaten-erkennung#v1.2.0` hat beide Dateien angepasst.
- **Einziger neuer Typ ist `PERSONENMERKMAL`.** Er heißt „Persönliches Merkmal“, in der Liste der Seite wie in der Übersicht je Typ. Die Liste der Anzeigenamen ist jetzt als `Record<ErsetzTyp, string>` geschrieben. Fehlt ein Typ des Pakets, scheitert `tsc` und damit `npm test`. Ich habe das mit einer Gegenprobe geprüft.
- **Im Lebenslauf findet v1.2.0 jetzt Institut, Hochschule, Schule, Familienstand und Staatsangehörigkeit.** Berufe wie „Oberärztin“ bleiben weiter stehen.
- **Arztbrief-Gegentest bestanden.** „Klinik für Innere Medizin“, „Institut für Pathologie“, „Rückenschule“ und „verheiratet, 2 Kinder“ werden nicht vorgeschlagen. Allerdings wird „Nichtraucher“ als Angehörige vorgeschlagen, das war schon in v1.0.0 so.
- **„Erneut suchen“ lädt nach einem Ladefehler wirklich neu.** Die Meldung verlangt kein Neuladen der Seite mehr.
- **Die Startdateien wachsen nicht.** Die nachgeladenen Wortlisten wachsen um 129 KB (gepackt 58 KB), vor allem durch die neue Liste der Arzneimittelnamen.

## Neue Typen

Ich habe `ERSETZ_TYPEN` aus v1.0.0 und v1.2.0 verglichen. Hinzugekommen ist nur `PERSONENMERKMAL`, entfallen ist kein Typ. Die Übersicht je Typ nutzt dieselben Anzeigenamen. Der Lebenslauf-Test prüft dort „Persönliches Merkmal: 2 von 2 geschwärzt“.

Der Typ ist nur zur Übersetzungszeit eingebunden (`import type`). In den ausgelieferten Dateien ändert sich dadurch nichts.

## Gesperrte Schrift und Lage der Rechtecke

An der Rückrechnung von Textstellen auf Rechtecke habe ich nichts geändert. Die bestehenden Abdeckungstests (Pixelvergleich mit Zeichenabstand, Wortabstand, Schriftbreite, gedrehten Seiten und Blocksatz) bestehen unverändert. Zusätzlich habe ich für alle Funde von v1.2.0 in den Texten dieses Berichts geprüft, dass `text.slice(start, ende)` genau den Fundtext ergibt, auch bei „H e n r i k e   F a l k e n r a t h“. Es gab keine Abweichung.

Nicht geprüft: ein echtes PDF, dessen Textebene gesperrte Buchstaben mit Leerzeichen enthält. Die Test-PDFs aus dem Edge-Druck sperren über den Zeichenabstand, dort stehen keine Leerzeichen im Text.

## Ladefehler

| | Text |
|---|---|
| vorher | „… Bitte die Seite neu laden und es erneut versuchen; hilft das nicht, alle Fenster dieses Werkzeugs schließen und es neu öffnen. …“ |
| jetzt | „Die Wortlisten konnten nicht geladen werden. Für den ersten Gebrauch ist eine Internetverbindung nötig. Bitte die Verbindung prüfen und „Erneut suchen“ wählen. Schwärzen von Hand geht weiterhin.“ |

In pdf-zu-bild war dafür kein weiterer Code nötig: „Erneut suchen“ ruft `ladeWoerterbuecher()` schon bei jeder Suche auf, und v1.2.0 lädt nach einem Fehler neu. Der Test sperrt nur die Wortlisten, nicht die Erkennung selbst. Er prüft also genau den neuen Weg im Paket. Danach gibt er das Netz frei und wählt „Erneut suchen“. Ergebnis: Die geöffnete Seite wird geschwärzt, Meldung und „fehlgeschlagen“ verschwinden, ohne dass die Seite neu geladen wird. Edge merkt sich fehlgeschlagene Importe also nicht dauerhaft. Gegen v1.0.0 habe ich diesen Test nicht laufen lassen.

## Lebenslauf: v1.0.0 gegen v1.2.0

Gleicher Text wie im Browser, aus dem Test-PDF gelesen und von beiden Fassungen ausgewertet. Vorschläge: 30 → 33.

| Angabe | v1.0.0 | v1.2.0 |
|---|---|---|
| Name (Überschrift, „Dr. med.“-Zeile, Unterschrift) | gefunden | gefunden |
| Anschrift, Telefon, Mobil, E-Mail | gefunden | gefunden |
| Geburtsdatum, Geburtsort | gefunden | gefunden |
| Krankenhaus Lahnblick, Klinik am Schlosspark | gefunden | gefunden |
| Institut Rosenhain | **übersehen**, nur der Ort | gefunden |
| Philipps-Universität Marburg | **nur der Ort** | gefunden |
| Elisabethschule Marburg | **nur der Ort** | gefunden |
| Familienstand „verheiratet, zwei Kinder“ | **übersehen** | gefunden (Persönliches Merkmal) |
| Staatsangehörigkeit „deutsch“ | **übersehen** | gefunden (Persönliches Merkmal) |
| Zeiträume, Datum der Unterschrift, Referenz | gefunden | gefunden |
| Fachärztin, Oberärztin, Assistenzärztin | **übersehen** | **übersehen** |

## Schreibweisen der Überschrift

Wie im letzten Bericht: Name als erste Zeile, darunter Anschrift, Telefon, eine Stelle im Werdegang und Ort mit Datum. In den Zeilen mit E-Mail steht die Adresse unter der Telefonnummer und der Name zusätzlich als Unterschrift am Ende.

| Überschrift | E-Mail im Text | v1.0.0 | v1.2.0 |
|---|---|---|---|
| `Lebenslauf Henrike Falkenrath` | nein | gefunden | gefunden |
| `Falkenrath, Henrike` | nein | gefunden | gefunden |
| `HENRIKE FALKENRATH` | nein | **übersehen** | gefunden |
| `H e n r i k e   F a l k e n r a t h` (gesperrt) | nein | **übersehen** | gefunden |
| `Henrike` / `Falkenrath` auf zwei Zeilen | nein | **übersehen** | gefunden |
| `Yelva Quandtmoor` (seltener Name) | nein | **übersehen** | **übersehen** |
| `Yelva Quandtmoor` | yelva.quandtmoor@… | **übersehen**, Unterschrift auch | **übersehen**, Unterschrift auch |
| `YELVA QUANDTMOOR` | yelva.quandtmoor@… | **übersehen**, Unterschrift auch | **übersehen**, Unterschrift auch |
| `Y e l v a   Q u a n d t m o o r` | yelva.quandtmoor@… | **übersehen**, Unterschrift auch | **übersehen**, Unterschrift auch |
| `Yelva` / `Quandtmoor` auf zwei Zeilen | yelva.quandtmoor@… | **übersehen**, Unterschrift auch | gefunden, Unterschrift auch |

Ein seltener Name wird also trotz E-Mail-Adresse nicht gefunden. Die neue Regel im Paket nimmt einen Namen aus der Adresse nur, wenn mindestens ein Teil in einer Namensliste steht. Gegenprobe: Mit `Henrike Quandtmoor` und henrike.quandtmoor@… findet v1.2.0 den Namen auch in Großbuchstaben als Ganzes, v1.0.0 nur in zwei Stücken. Wenn Vor- und Nachname selten sind, findet v1.2.0 den Namen nur dann, wenn er über zwei Zeilen am Dokumentanfang steht.

## Gegentest Arztbrief

Neues erfundenes Test-PDF im Stil eines Arztbriefs, geprüft im Browser über den Editor (`tests/schwaerzen.test.mjs`, Abschnitt „Arztbrief“) und mit beiden Fassungen direkt.

| Stelle | v1.0.0 | v1.2.0 |
|---|---|---|
| „Klinik für Innere Medizin“ (Briefkopf und Text) | stehen gelassen | stehen gelassen |
| „Institut für Pathologie“ | stehen gelassen | stehen gelassen |
| „Rückenschule“ | stehen gelassen | stehen gelassen |
| Sozialanamnese „verheiratet, 2 Kinder“ | stehen gelassen | stehen gelassen |
| „Nichtraucher“ direkt nach „2 Kinder“ | **vorgeschlagen** als Angehörige („Name nach ‚Kinder‘“) | **vorgeschlagen**, ebenso |
| Patient, Geburtsdatum, Aufenthalt, Anschrift der Klinik, unterschreibender Arzt | vorgeschlagen | vorgeschlagen |

Der Test scheitert, wenn eine der vier verlangten Stellen oder ein „Persönliches Merkmal“ vorgeschlagen wird. „Nichtraucher“ prüft er nicht, das gehört ins Paket.

## Größe

Gemessen in `dist-web`, gepackt mit gzip Stufe 9.

| Datei | v1.0.0 | v1.2.0 |
|---|---|---|
| Erkennung (`assets/erkennung/dist-…js`) | 268.381 (107.702) | 290.955 (117.163) |
| Arzneimittelnamen (neu) | – | 106.739 (48.668) |
| übrige Wortlisten | unverändert | unverändert |
| **Erkennung und Wortlisten zusammen** | **1.841.574 (738.140)** | **1.970.887 (796.269)** |
| Lizenzanzeige (nachgeladen) | 7.535 | 8.169 |
| `index.html` | 43.146 | 43.146 |
| Start-JavaScript | 471.883 | 471.883 |
| Start-CSS | 26.259 | 26.259 |
| `sw.js` | 4.005 | 4.049 |

Angaben in Byte, gepackt in Klammern. Die Startdateien bleiben gleich groß; gepackt ist das Start-JavaScript 2 Byte größer, weil sich die Namen nachgeladener Dateien geändert haben. `sw.js` wächst um 44 Byte, weil die neue Wortliste in seiner Liste der nachzuladenden Dateien steht; ohne sie ginge die Suche offline nicht. Die Angabe „rund 0,8 MB“ im Editor und in der README stimmt weiterhin, gepackt sind es 0,80 MB.

## Lizenzen

Neue Quelle im Paket: „Arzneimittel- und Wirkstoffnamen“ aus Wikidata unter CC0, ohne eigene Lizenztextdatei. Die Lizenzanzeige liest `QUELLEN` direkt aus dem Paket und zeigt die Quelle ohne Änderung an. `scripts/check-build-web.mjs` prüft jedes Feld jeder Quelle und jede Datei in `lizenztexte/` gegen das Paket; die Prüfung ist mit der neuen Quelle grün. An `check-build-web.mjs` war deshalb nichts zu ändern.

## Vorschläge für das Paket personendaten-erkennung

In pdf-zu-bild ist nichts davon nachgebaut.

1. **„Nichtraucher“ nach „Kinder“** wird als Name einer angehörigen Person vorgeschlagen. In Sozialanamnesen ist diese Reihenfolge üblich.
2. **Seltener Vor- und Nachname mit E-Mail-Adresse:** Der Name gilt nicht, weil kein Teil in einer Namensliste steht. Denkbar wäre, den Namen zu übernehmen, wenn genau diese Wörter am Dokumentanfang oder als Unterschrift stehen.
3. **Berufe und Funktionen** („Fachärztin für Innere Medizin“, „Oberärztin“) bleiben im Lebenslauf stehen.

## Tests

`tests/schwaerzen.test.mjs` hat jetzt 117 statt 114 Prüfungen. Neu sind:

- „Persönliches Merkmal“ im Lebenslauf und in der Übersicht je Typ,
- der Arztbrief-Gegentest,
- „Erneut suchen“ nach einem Ladefehler.

Dazu prüft `tsc` die Vollständigkeit der Anzeigenamen. Die anderen Gruppen sind unverändert grün (107 und 102).

Nebenbei: `npm install` meldet zwei Schwachstellen in `path-to-regexp`, über `@vercel/routing-utils`. Das ist nur eine Testhilfe und war vor dem Anheben schon so; ich habe dort nichts geändert.

---

# Bericht – Schwärzen: Vorschläge erst je Seite, Warnung bei gemischten Seiten

Stand: 21.12.2026 · `npm test` grün (**323 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Vorschläge gelten erst auf Seiten, deren Editor offen war.** Gesucht wird weiter einmal im ganzen Dokument. Eine Seite, die nie im Editor war, bleibt im gespeicherten Bild Pixel für Pixel unverändert.
- **Warnung bei gemischten Seiten:** „Auswahl kopieren“, „Auswahl speichern“ und „Alle Seiten speichern“ fragen nach, wenn nur ein Teil der betroffenen Seiten geschwärzt ist. „Abbrechen“ ist vorausgewählt, Esc bricht ab.
- **Der Stand über den Seiten nennt die Seiten,** zum Beispiel „Seiten 2 und 4 sind geschwärzt (9 Stellen), Seiten 1 und 3 nicht. …“
- **Bitte beachten:** Auch Blättern mit ‹ und › öffnet den Editor einer Seite. Deren Vorschläge gelten dann.

Die Berichte darunter beschreiben noch Vorschläge, die sofort auf allen Seiten gelten. Das ist überholt.

## Verhalten im Einzelnen

- **Fertig und Esc** wirken gleich, nichts geht verloren. Ein X gibt es im Editor nicht.
- **„Erneut suchen“** erhält die Entscheidungen auf geöffneten Seiten. Auf den übrigen Seiten wirkt das Ergebnis erst beim Öffnen.
- **Zurücknehmen je Angabe oder je Typ** wirkt auf die bereits geöffneten Seiten. Eine Seite, die erst danach geöffnet wird, beginnt wie vorgegeben mit allen Vorschlägen angenommen. Die Knöpfe heißen deshalb jetzt „Auf allen geöffneten Seiten zurücknehmen“ und „Alle geöffneten Seiten, nach Art der Angabe“.
- **Der Erklärtext im Editor** beginnt mit dem Satz „Vorschläge gelten erst auf den Seiten, die Sie hier geöffnet haben.“
- **Editor während der ersten Suche geschlossen:** Die Vorschläge dieser Seite gelten, sobald die Suche fertig ist. Eine Meldung nennt dann den Stand.
- **Andere PDF während der Warnung** (auf das Fenster gezogen): Die Rückfrage schließt sich, nichts wird gespeichert.

## Texte über den Seiten

| Fall | Text |
|---|---|
| Teils geschwärzt | „Seite 1 ist geschwärzt (12 Stellen), Seiten 2 und 3 nicht. Beim Kopieren und Speichern werden die Schwärzungen übernommen. Bitte jede Seite prüfen.“ |
| Alle geschwärzt | „Alle 4 Seiten sind geschwärzt (8 Stellen). Beim Kopieren …“ |
| Keine geschwärzt | „Keine Seite ist geschwärzt. Bitte jede Seite prüfen.“ |
| Nichts gefunden, nichts von Hand | wie bisher „Keine Personendaten gefunden – bitte trotzdem jede Seite prüfen.“ |
| PDF mit einer Seite | „Die Seite ist geschwärzt (30 Stellen). …“ |

Drei und mehr Seiten hintereinander werden zusammengefasst („Seiten 1 bis 12 und 14“), damit Stand und Warnung bei langen Dokumenten lesbar bleiben.

## Tests

Die Gruppe Schwärzen hat jetzt 114 statt 87 Prüfungen. Neu:

- **Je Seite:** Seite 2 ist vor und nach der Suche im PNG gleich und bekommt ihren Vorschlag erst beim Öffnen. Esc behält den Stand.
- **Warnung:** alle drei Wege mit keiner, einigen und allen Seiten geschwärzt, dazu einzelne Seite und Auswahl nur aus ungeschwärzten Seiten. Esc und „Abbrechen“ speichern und kopieren nichts.
- **Bedienung:** Warnung in hell und dunkel bei 375 und 1280 px.

## Startdateien

Das JavaScript wächst um 45 Byte (gepackt 34) auf 471.883, weil die drei Knöpfe die Rückfrage aufrufen. HTML und CSS sind unverändert. Der Dialog selbst wird nachgeladen.

---

# Bericht – Schwärzen: Beschriftung und Hinweis auf der Hauptseite

Stand: 21.12.2026 · `npm test` grün (**296 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Knopf an jeder Seite:** ohne Schwärzungen „Schwärzen“, sonst „6 Schwärzungen – bearbeiten“, in der Einzahl „1 Schwärzung – bearbeiten“. Gezählt werden wie bisher die geltenden Schwärzungen dieser Seite.
- **Stand über den Seiten:** Nach der ersten Suche steht dauerhaft unter „Prüfen Sie die Ergebnisse …“ zum Beispiel „Auf 4 Seiten wurden 22 Stellen geschwärzt. Kopieren und Speichern übernehmen die Schwärzungen. Bitte jede Seite prüfen.“ Die Zahlen folgen jeder Änderung.
- **Ohne Funde** steht dort „Keine Personendaten gefunden – bitte trotzdem jede Seite prüfen.“

## Ergänzte Fälle

Für drei Fälle gab der Auftrag keinen Text vor. „Keine Personendaten gefunden“ wäre in den ersten beiden falsch.

| Fall | Text |
|---|---|
| Alle Vorschläge zurückgenommen, nichts von Hand | „Zurzeit ist nichts geschwärzt. Bitte jede Seite prüfen.“ |
| Suche fehlgeschlagen | „Die Suche nach Personendaten ist fehlgeschlagen.“, danach der Stand der Schwärzungen |
| Nur eine Stelle | „Auf 1 Seite wurde 1 Stelle geschwärzt. …“ |

Die Zahl der Stellen enthält auch Rechtecke von Hand. Sie ist die Summe der Zahlen an den Knöpfen und kann deshalb von der Zahl der Vorschläge im Editor abweichen. Beim Laden einer neuen PDF verschwindet der Text bis zur nächsten Suche.

## Tests

`tests/schwaerzen.test.mjs` hat jetzt 87 statt 76 Prüfungen. Neu sind die Texte in allen genannten Fällen und die Hauptseite in hell und dunkel bei 375 und 1280 px: Kontrast ab 4,5:1, nichts abgeschnitten, kein waagrechtes Scrollen. Die Startdateien sind in Byte unverändert. Die README nennt die neue Beschriftung.

---

# Bericht – Schwärzen: Vorschläge automatisch, Editor-Leiste, rechter Rand

Stand: 21.12.2026 · `npm test` grün (**285 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Die Vorschläge kommen jetzt von selbst.** Beim ersten Öffnen des Editors wird das ganze Dokument durchsucht. Der Kasten auf der Hauptseite ist weg; beim Laden der PDF wird nicht gesucht.
- **Der rechte Rand ist behoben.** Der Editor war um die Breite der Bildlaufleiste (15 px) breiter als das Fenster. „Fertig“ steht jetzt 24 px rechts neben „Einfügen“.
- **Beim Test-Lebenslauf werden Name, Anschrift, Telefon, E-Mail, Geburtsdatum und zwei von drei Arbeitgebern gefunden.** Übersehen werden vor allem Hochschule, Schule und ein Institut.
- **Größte Lücke im Paket:** Ein seltener Name, der ohne Titel und ohne „Name:“ dasteht, wird nirgends im Dokument gefunden. Solche Namen bitte von Hand schwärzen.

Der Bericht darunter („Schwärzen mit Vorschlägen …“) beschreibt noch den Knopf „Personendaten vorschlagen“ auf der Hauptseite. Dieser Teil ist überholt.

## Neuer Ablauf im Editor

- **Leiste:** Titel, Seite vor und zurück, Zoom, Stand der Suche, „Erneut suchen“, „Aufziehen“, „Einfügen“, „Fertig“.
- **Stand:** Während der Suche steht dort „Personendaten werden gesucht …“ mit der gerade gelesenen Seite, danach zum Beispiel „13 Vorschläge im Dokument, 12 auf dieser Seite“. Zurückgenommene Vorschläge werden zusätzlich genannt.
- **„Erneut suchen“ erhält Entscheidungen.** Zurückgenommene oder verschobene Vorschläge und Rechtecke von Hand bleiben, wie sie sind.
- **Rechts:** oben der Erklärtext, darunter „Ganzes Dokument, nach Art der Angabe“ zum Aufklappen, dann die Liste der Seite. Die Übersicht je Typ stand bisher im Kasten auf der Hauptseite; so bleibt „Alle zurücknehmen“ für das ganze Dokument erhalten.
- **Kopieren und Speichern warten,** solange die Suche läuft. So entsteht kein Bild, in dem Vorschläge noch fehlen. Wer den Editor vorher schließt, sieht Stand und Ergebnis auf der Hauptseite.
- **Ladefehler** erscheinen im Editor. Schwärzen von Hand geht weiter.

Wer eine Seite speichert, ohne den Editor je geöffnet zu haben, bekommt ein Bild ohne Schwärzungen. Das folgt aus der Vorgabe, beim Laden nicht zu suchen, und steht so in der README.

## Ursache am rechten Rand

Der Editor hatte `width: 100vw`. Dieser Wert zählt die Bildlaufleiste der Seite mit.

| Fensterbreite | sichtbar | rechte Kante „Fertig“ vorher | jetzt |
|---|---|---|---|
| 1280 px | 1265 px | 1268 px (3 px verdeckt) | 1041 px |
| 2560 px | 2545 px | 2548 px (3 px verdeckt) | 1041 px |

Der Editor ist jetzt 100 % breit, und die Seite dahinter zeigt keine Bildlaufleiste, solange er offen ist. Die bisherigen Tests konnten den Fehler nicht sehen, weil Playwright Bildlaufleisten ausblendet. Die neuen Tests laufen mit sichtbaren Leisten bei 375, 1280, 1920 und 2560 px. Mit dem alten CSS schlagen sie fehl.

## Lebenslauf-Prüfung

Das Test-PDF ist ein erfundener Lebenslauf aus dem Edge-Druck, geprüft über den Editor. Die Erkennung macht 30 Vorschläge.

| Angabe | Ergebnis |
|---|---|
| Name allein als Überschrift, „Dr. med. Henrike Falkenrath“, Unterschrift | gefunden |
| Ahornstraße 27, 35037 Marburg | gefunden |
| Telefon, Mobil, E-Mail | gefunden |
| Geburtsdatum, Geburtsort | gefunden |
| Krankenhaus Lahnblick, Klinik am Schlosspark, jeweils mit Ort | gefunden |
| Zeiträume (04/2019, 2011 – 2012 usw.), Datum der Unterschrift | gefunden; „heute“ bleibt stehen |
| Referenz „Prof. Dr. Joachim Wendelstein“ | gefunden |
| Arbeitgeber „Institut Rosenhain“ | **übersehen**, nur der Ort Gießen gefunden |
| „Philipps-Universität Marburg“, „Elisabethschule Marburg“ | **nur der Ort** gefunden, „Philipps-Universität“ und „Elisabethschule“ bleiben lesbar |
| Familienstand und Kinder, Staatsangehörigkeit | **übersehen** |
| Fachärztin für Innere Medizin, Oberärztin und andere Funktionen | **übersehen** |

Der Name wird leicht gefunden, weil „Henrike“ ein verbreiteter Vorname ist. Andere Schreibweisen habe ich direkt mit dem Paket geprüft, als erste Zeile vor Anschrift und Telefon:

| Überschrift | Ergebnis |
|---|---|
| `Lebenslauf Henrike Falkenrath`, `Falkenrath, Henrike` | gefunden |
| `HENRIKE FALKENRATH` | **übersehen**; gefunden, wenn der Name an anderer Stelle mit „Dr. med.“ steht |
| `H e n r i k e  F a l k e n r a t h` (gesperrt) | **übersehen** |
| Vor- und Nachname auf zwei Zeilen | **übersehen** |
| `Yelva Quandtmoor` (seltener Name) | **übersehen**; gefunden mit „Dr. med.“ oder „Name:“ davor |

Vorschläge für das Paket personendaten-erkennung, in pdf-zu-bild ist nichts davon nachgebaut:

1. **Name aus der E-Mail-Adresse ableiten.** `yelva.quandtmoor@example.org` steht im Dokument, trotzdem bleibt „Yelva Quandtmoor“ in Überschrift und Unterschrift stehen.
2. **Namen in Großbuchstaben, gesperrt und über zwei Zeilen** in der ersten Zeile erkennen.
3. **Bildungseinrichtungen und Institute** als Einrichtung erkennen: „Philipps-Universität“, „Elisabethschule“, „Institut Rosenhain“.
4. **Felder „Familienstand“ und „Staatsangehörigkeit“** auswerten, falls gewünscht.

## Größe der Startdateien

Unverändert in Byte: `index.html` 43.146, JavaScript 471.838, CSS 26.259. Gepackt ist nur das JavaScript 2 Byte größer (140.871), weil sich die Namen der nachgeladenen Dateien geändert haben.

## Tests

`tests/schwaerzen.test.mjs` hat jetzt 76 statt 62 Prüfungen. Neu sind der Ablauf beim ersten Öffnen, „Erneut suchen“, das Schließen während der Suche, der Ladefehler im Editor, Ränder und Abstand bei vier Breiten sowie der Lebenslauf. Der Testlauf gibt alle Funde im Lebenslauf aus. Übersehenes gilt dort nicht als Fehler, damit ein besseres Paket den Test nicht bricht.

Nicht geprüft: echte Handys. Die Bedienung mit dem Finger ist in Edge nachgestellt.

---

# Bericht – Schwärzen mit Vorschlägen aus personendaten-erkennung

Stand: 21.12.2026 · `npm test` grün (**271 bestanden, 0 fehlgeschlagen**) · nicht committet

## Kurzfassung

- **Schwärzen funktioniert von Hand und mit Vorschlägen.** Beides wird beim Kopieren und Speichern deckend schwarz in die Bildpunkte eingebrannt. In allen Test-PDFs ist jeder Bildpunkt der erfundenen Angaben reines Schwarz.
- **Die Startdateien sind praktisch gleich groß:** gepackt +32 Byte (0,02 %). Die Wortlisten (743 KB gepackt) kommen erst mit dem Knopf „Personendaten vorschlagen“.
- **Eine Abweichung vom Auftrag:** Die Erkennung läuft einmal über den Text aller Seiten statt je Seite. Nur so ist dieselbe Person auf allen Seiten dieselbe Angabe.
- **Nicht durchsucht werden Formularfelder und Textanmerkungen.** Sie sind im Bild sichtbar, stehen aber nicht in der Textebene. Betroffene Seiten bekommen einen Hinweis.
- **Nebenbei behoben:** Beim schnellen Wechsel der PDF schlug das Öffnen gelegentlich fehl. Der Fehler bestand schon vorher.

## Größe der Startdateien

| Datei | vorher (gepackt) | nachher (gepackt) |
|---|---|---|
| `index.html` | 43.146 (10.846) | 43.146 (10.846) |
| `index-….js` | 471.616 (140.837) | 471.838 (140.869) |
| `index-….css` | 26.259 (6.450) | 26.259 (6.450) |

Angaben in Byte, gepackt mit gzip. Die 32 Byte stammen aus der Fehlerbehebung beim PDF-Wechsel. Damit die Einhängepunkte sonst nichts kosten:

- Zuschneiden und Zusammenfügen liegen in einem nachgeladenen Teil (`src/zuschnitt.ts`).
- Vites Helfer zum Vorladen ist durch eine Zeile ersetzt. Er war hier ohne Wirkung.
- Die fünf benötigten Nummern aus der pdf.js-Tabelle `OPS` stehen als Konstanten im Code. Ein Test vergleicht sie mit der installierten Version.

| Nachgeladen | Wann | gepackt |
|---|---|---|
| Schwärzen, Zuschnitt, Lizenzanzeige | mit der ersten PDF bzw. bei Gebrauch | 15 KB |
| Erkennung und Wortlisten (9 Dateien) | beim ersten „Personendaten vorschlagen“ | 743 KB |

## Entscheidungen

**Ein Aufruf für das ganze Dokument.** `erkenneStufe1` zählt Personen je Aufruf neu. Seitenweise wäre `person:1` auf jeder Seite jemand anderes. Außerdem würde ein Name, der auf Seite 1 eingeführt ist, auf Seite 2 ohne Anrede nicht erkannt. Die Seitentexte werden deshalb mit einer Leerzeile verbunden und die Funde auf die Seiten zurückgerechnet. 100 Seiten brauchen etwa 1,1 s, gemessen in Node.

**Genaue Lage im Textelement.** Ein Textelement ist oft eine ganze Zeile. Die Breite der Zeichen kommt aus den Glyphen, die die Seite wirklich zeichnet, nicht aus einer Ersatzschrift. Bei verändertem Zeichen- oder Wortabstand deckt das Rechteck alle in Frage kommenden Lagen ab.

**Service Worker.** Wortlisten und Lizenztexte werden erst beim ersten Gebrauch zwischengespeichert. Anders entschieden ist es für die kleinen Programmteile (15 KB): Sie liegen vorab im Cache, damit Schwärzen von Hand auch offline immer geht. Bei einem Update wandern unveränderte Wortlisten in den neuen Cache.

**Vorschläge zurücknehmen statt löschen.** Entf und „Alle Schwärzungen der Seite entfernen“ löschen Rechtecke von Hand. Vorschläge bleiben als gestrichelter Rahmen stehen und lassen sich wieder annehmen.

**Sperrliste.** Die Wortlisten enthalten zwangsläufig allgemeine Orts- und Einrichtungswörter, die auch auf der Sperrliste interner Begriffe stehen. Ausgenommen ist nur `assets/erkennung/`. Alle anderen Dateien werden geprüft wie bisher.

**Lizenzen.** Die Quellenangaben erscheinen beim Aufklappen von „Lizenzen“. Die Texte liegen unter `/lizenztexte/`, dazu die MIT-Lizenz des Pakets. `check-build-web.mjs` prüft Angaben und Dateien. Die CSP ist unverändert; `vercel.json` hat nur eine Cache-Regel für `/lizenztexte/` mehr.

## Behobener Fehler beim PDF-Wechsel

pdf.js lehnt ein neues Dokument ab, solange das vorige noch abgebaut wird. `pdfLaden` wartete darauf nicht. Im alten Build scheiterte beim schnellen Wechsel in zwei Läufen je 1 von 20 Versuchen, jetzt keiner. `src/pdf.ts` wartet nun auf den Abbau, höchstens 3 Sekunden.

## Tests

Neu ist `tests/schwaerzen.test.mjs` mit 62 Prüfungen:

- **Abdeckung nach Koordinaten:** Ein zweites PDF enthält nur die Angaben als Text. Seine Koordinaten, unabhängig mit pdf.js gelesen, müssen innerhalb der Rechtecke liegen.
- **Abdeckung nach Bildpunkten:** Ein drittes PDF zeigt nur die Angaben. Jeder seiner Tintenpixel muss im geschwärzten PNG reines Schwarz sein, bei 100 und 200 dpi. Mit abgeschnittenen Rändern muss das Bild Pixel für Pixel der Ausschnitt des vollen Bildes sein.
- **Nicht zu viel:** Vom übrigen Text sind 7 von 9.755 Tintenpixeln überdeckt.
- **Sonderfälle:** um 90° und 270° gedrehte Seiten, veränderter Zeichen- und Wortabstand, gestauchte Schrift, Seite ohne Textebene, Formularfeld.
- **Bedienung:** Maus, Finger und Tastatur, hell und dunkel bei 375 und 1280 px, Ziele ab 44 px, Kontrast ab 4,5:1.
- **Netz:** keine CSP-Verstöße, keine Anfragen nach außen, offline nach dem ersten Gebrauch, Meldung bei nicht erreichbaren Wortlisten.

`npm test` führt die drei Gruppen jetzt nebeneinander aus und dauert etwa 30 s. Eine Neuinstallation mit `npm ci` ohne SSH-Zugang samt Build gelingt ebenfalls. In `tests/web.test.mjs` sind drei Prüfungen angepasst: Zahl der Programmdateien, Ausnahme für `assets/erkennung/`, Fußzeilentext ohne Lizenzliste.

## Grenzen und offene Punkte

1. **Nicht auf echten Geräten geprüft.** Die Fingerbedienung ist in Edge nachgestellt. Vor der Veröffentlichung bitte auf iPhone und Android ausprobieren, vor allem Zwei-Finger-Zoom im Editor.
2. **Reihenfolge der Textebene.** Manche Formulare speichern erst alle Beschriftungen und dann alle Werte. Dann steht „Name:“ nicht neben dem Namen, und die Erkennung findet weniger.
3. **Formularfelder durchsuchen** wäre ein sinnvoller nächster Schritt; pdf.js liefert Wert und Lage der Felder.
4. **Paket personendaten-erkennung:** Scheitert das Laden der Wortlisten einmal, merkt sich `ladeWoerterbuecher()` den Fehler bis zum Neuladen der Seite. Die Meldung sagt das. Besser wäre, im Paket den gemerkten Versuch nach einem Fehler zu verwerfen.
5. **Update während der Nutzung:** Wer nach einer Veröffentlichung noch die alte Fassung offen hat und die Wortlisten nie geladen hatte, kann eine Ladefehlermeldung bekommen. Abhilfe ist, alle Fenster zu schließen und das Werkzeug neu zu öffnen.

---

# Bericht – Fußzeile bei kurzem Inhalt nicht am unteren Fensterrand

Stand: 21.12.2026 · `npm test` grün (**209 bestanden, 0 fehlgeschlagen**) · nicht committet

## Ergebnis

**Der Fehler steckt nicht im aktuellen Quelltext. Auf pdf.dusberger.com läuft ein älterer Build.** Dessen CSS enthält die Regeln für `body` und `main` noch nicht. Mit dem Stand im Repository (d0c598e) schließt die Fußzeile bündig ab. Am CSS wurde deshalb nichts geändert. Behoben ist der Fehler auf der Seite erst, wenn der aktuelle Stand veröffentlicht ist.

## Messung

Edge, ohne PDF, Service Worker blockiert, Werte in px. Hell und dunkel ergeben bei diesen Größen dieselben Werte.

| | lokal 1280×900 | live 1280×900 | lokal 1920×1080 | live 1920×1080 |
|---|---|---|---|---|
| Höhe `html` und `body` | 900 | 712,4 | 1080 | 713,3 |
| Höhe Kopfleiste (`.dk-kopf`) | 100 | 100 | 100 | 100 |
| Höhe Seitenkopf (`.kopf`) | 155,4 | 155,4 | 156,3 | 156,3 |
| Höhe `main` | 504,6 | 317 | 683,7 | 317 |
| Unterkante `.fuss` | 900 | 712,4 | 1080 | 713,3 |
| **Abstand zum Fensterrand** | **0** | **187,6** | **0** | **366,7** |
| `body`: `display` / `min-height` | flex / 900 px | block / 0 | flex / 1080 px | block / 0 |

Der Abstand hängt von der Fensterhöhe ab. Die gemeldeten rund 100 px passen zu einem Fenster von etwa 810 px Höhe.

## Ursache

- Live wird `assets/index-D1RWn-9W.css` ausgeliefert, der aktuelle Build erzeugt `assets/index-KZbuWuxO.css`.
- Im Live-Stand fehlen auch die mitlaufende Kopfleiste, der Knopf „Nach oben“ und der Link „Quellcode (MIT)“.
- Der alte Stand kommt vom Server, nicht aus dem Service Worker: Ein Abruf mit `curl` liefert dieselben alten Dateien.
- Der aktuelle Stand liegt auf GitHub (`origin/master` = d0c598e), und Vercel hat ihn laut GitHub-Status am 20.12.2026 um 19:28 UTC erfolgreich gebaut. Die Domain zeigt trotzdem noch auf einen älteren Build; `/assets/index-KZbuWuxO.css` liefert dort 404. Auch `pdf-zu-bild.vercel.app` liefert den alten Stand.
- Vermutung, von hier aus nicht prüfbar: Das Deployment ist nur eine Vorschau (z. B. weil der Production Branch nicht `master` ist), oder die Produktion ist nach einem Rollback auf einen älteren Stand festgelegt.

Die vermuteten Ursachen treffen nicht zu: Kopfleiste, `main` und Fußzeile sind direkte Kinder von `body`, die Kopfleiste liegt im Seitenfluss (`position: sticky`), und `kopf.css` überschreibt die Regeln nicht.

## Geändert

- `tests/feinheiten.test.mjs`: neue Prüfung, dass die Fußzeile ohne PDF bündig abschließt (Toleranz 1 px), in hell und dunkel bei 375×1600, 1280×900 und 1920×1080. Bei 375 px Breite ist das Fenster so hoch, weil der Inhalt dort schon ohne PDF gut 900 px braucht. In üblichen Handyhöhen steht die Fußzeile deshalb am Seitenende.
- `README.md`: Testbeschreibung ergänzt.
- `src/` ist unverändert, auch `src/gemeinsam/kopf`.

**Gegenprobe:** Ohne die Flex-Regel für `body` im Build schlagen alle sechs neuen Fälle fehl, mit denselben Abständen wie live (187,6 und 366,7 px). Danach wurde der Build wiederhergestellt.

**Langer Inhalt:** Mit 24-seitigem PDF steht die Fußzeile am Seitenende, und die mitlaufende Kopfleiste funktioniert. Das prüfen die vorhandenen Tests.

## Offen

1. Im Vercel-Projekt das Deployment zu d0c598e öffnen: Steht dort „Preview“ oder „Production“? Dann den Production Branch auf `master` prüfen und das Deployment zur Produktion machen („Promote to Production“).
2. Danach kontrollieren, dass `https://pdf.dusberger.com/` nicht mehr auf `index-D1RWn-9W.css` verweist. Wer die Seite schon besucht hat, bekommt die neue Version wegen des Service Workers erst, nachdem alle Tabs der Seite geschlossen und neu geöffnet wurden.

---

# Ergebnisbericht – Web-Variante auf Vercel (https://pdf.dusberger.com/)

Stand: 28.11.2026 · `npm run build:web` grün · Web-Gruppe in `npm test` grün (**50 bestanden, 0 fehlgeschlagen**)

> Historischer Bericht. Für die Veröffentlichung am 20.12.2026 auf die Teile gekürzt, die dieses Repository betreffen; der aktuelle Stand steht im README.

## Kurzfassung

- Die Web-Variante liegt jetzt an der Wurzel „/“ und ist für ein **eigenes Vercel-Projekt** auf der Subdomain **pdf.dusberger.com** vorbereitet. Bisher war sie für `dusberger.com/pdf-zu-bild/` auf Strato gedacht.
- **Apache ist entfernt.** Die `.htaccess` gibt es nicht mehr. Header und Cache-Regeln stehen in `vercel.json`. Die Build-Prüfung bricht ab, falls wieder eine `.htaccess` in `dist-web` landet.
- **Die Tests laufen über einen Vercel-nahen Testserver.** Er wendet `vercel.json` mit `@vercel/routing-utils` an, wie im Projekt dusberger-com. Alle bisherigen Prüfungen sind sinngemäß erhalten, neue sind dazugekommen. Die Web-Gruppe hat jetzt 50 statt 41 Prüfungen.
- **Nichts ist deployt**, es ist kein Vercel-Projekt angelegt und nichts committet. Außerhalb von `C:\Projekte\pdf-zu-bild` wurde nichts geändert; dusberger-com wurde nur gelesen.

## Was geändert wurde

### 1. Web-Build auf die Wurzel umgestellt

| Datei | Änderung |
|---|---|
| `vite.config.ts` | Web-Variante mit `base: "/"` statt `"/pdf-zu-bild/"`. |
| `src/plattform-web.ts` | Die Registrierung nutzt weiterhin `import.meta.env.BASE_URL`, das ergibt jetzt `/sw.js` mit Scope `/`. Nur der Kommentar ist angepasst. |
| `web/sw.js` | `BASIS` wird weiter aus der eigenen Adresse abgeleitet und ist jetzt `https://pdf.dusberger.com/`. Precache-Liste, Navigations-Fallback auf `/index.html` und Versionswechsel bleiben gleich. Geändert sind nur Kommentare. Der Cache-Name `pdf-zu-bild-<version>` ist ein interner Name und keine Adresse; er bleibt. |
| `web/public/manifest.webmanifest` | `"id": "/"`, `"start_url": "/"`, `"scope": "/"` (bisher relativ `./`). |
| Precache-Liste | Sie wird beim Build erzeugt und enthält 8 Dateien ohne Pfadpräfix, also `index.html`, `assets/…` usw. Der Service Worker setzt sie vor `BASIS`. Keine Änderung nötig. |
| `src/variante.ts` | Die Fußzeile verlinkt absolut auf `https://www.dusberger.com/impressum/` und `https://www.dusberger.com/datenschutz/`. Nur die Web-Texte sind geändert. |
| `README.md` | Die Strato-Anleitung ist ersetzt durch „Veröffentlichen auf Vercel“ (Einrichtung, Domain, `curl`-Prüfbefehle). Außerdem angepasst: Datenschutz-Hinweis mit Vercel als Hoster, Testbeschreibung, Dateiübersicht und Node-Version. |

### 2. Apache entfernt, `vercel.json` angelegt

- `web/public/.htaccess` ist gelöscht (`git rm`).
- `scripts/check-build-web.mjs`:
  - `.htaccess` ist keine Pflichtdatei mehr. Jede `.htaccess` irgendwo in `dist-web` führt zum Abbruch. Ich habe das mit zwei eingeschleusten Dateien geprüft (Wurzel und `assets/`): Der Build bricht wie erwartet ab.
  - Die Prüfung auf externe Ressourcen erlaubt jetzt genau die zwei Fußzeilen-Links, und nur als `<a>`. Ein veränderter Link (`…/impressumX/`) wird weiterhin als Fehler gemeldet.
- `package.json`:
  - `engines.node: "24.x"`
  - Testabhängigkeit `@vercel/routing-utils@^6.6.1`, dieselbe Version wie in dusberger-com
- **`vercel.json`** im Projektwurzel enthält `framework: null`, `buildCommand: "npm run build:web"` und `outputDirectory: "dist-web"`.

**Header für alle Pfade (`/(.*)`):**

| Header | Wert | Herkunft |
|---|---|---|
| Content-Security-Policy | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'` | unverändert aus der `.htaccess` |
| X-Content-Type-Options | `nosniff` | unverändert |
| Referrer-Policy | `no-referrer` | unverändert |
| Permissions-Policy | wie bisher, u. a. `camera=()`, `clipboard-read=()`, `clipboard-write=(self)` | unverändert |
| Cross-Origin-Opener-Policy | `same-origin` | unverändert |
| X-Frame-Options | `DENY` | **neu** |
| Strict-Transport-Security | `max-age=31536000` | **neu**, ohne `includeSubDomains`/`preload`, wie dusberger-com |

**Cache-Regeln:**

| Pfad | Cache-Control |
|---|---|
| `/`, `/index.html`, `/sw.js` | `no-cache` |
| `/assets/*` (Dateinamen mit Inhalts-Hash) | `public, max-age=31536000, immutable` |
| `/icon.svg`, `/icon-192.png`, `/icon-512.png`, `/manifest.webmanifest` | `public, max-age=604800` (1 Woche) |

- **`/` als eigene Regel:** Das Muster `/:datei(index\.html|sw\.js)?` hätte `/` nicht erfasst. `@vercel/routing-utils` übersetzt es in `^(?:/(…))?$`, dort gehört der Schrägstrich zur optionalen Gruppe. Das habe ich mit der Bibliothek nachgeprüft. `/` steht deshalb als eigene Regel in der Datei.
- **Manifest:** Bisher war es `no-cache`, jetzt gilt wie vorgegeben 1 Woche. Für Updates ist das unkritisch: Der Service Worker lädt beim Installieren alle Dateien mit `cache: "reload"`, also am HTTP-Cache vorbei.
- **Weggefallen ohne Ersatz:**
  - **HTTPS-Weiterleitung:** Vercel leitet http selbst auf https um.
  - **`Options -Indexes`:** Vercel zeigt keine Verzeichnislisten.
  - **`DirectoryIndex`:** Vercel liefert für `/` die `index.html` aus.

**MIME-Typen werden nicht in `vercel.json` gesetzt.** Vercel leitet `Content-Type` selbst aus der Dateiendung ab. Es gibt hier nur gängige Endungen: `.html`, `.js`, `.css`, `.png`, `.svg`, `.webmanifest`.
- **Worker:** Vercel liefert `.js` mit einem JavaScript-Typ aus. Der Worker heißt beim Build schon immer `.js`, nicht `.mjs`, damit jeder Server den Typ kennt. Wegen `nosniff` muss der Typ ein JavaScript-Typ sein; `text/javascript` und `application/javascript` sind beide gültig.
- **Manifest:** Für `.webmanifest` liefert Vercel nach meinem Kenntnisstand `application/manifest+json`. Chromium liest das Manifest auch bei anderem Typ.
- **Warum kein eigener Eintrag:** Ein eigener `Content-Type`-Eintrag würde nur doppeln, was die Plattform macht. Er könnte bei Fehlern außerdem den Zeichensatz verfälschen.
- **Was der Test sichert:** Ein Test stellt sicher, dass `vercel.json` keinen `Content-Type` enthält. Ob Vercel die Typen wirklich so ausliefert, ist erst dort prüfbar (siehe offene Punkte). Falls nicht, genügt eine zusätzliche Header-Regel für die betroffene Endung.

Es gibt **keine Middleware, keine Funktionen und keinen Passwortschutz**. Ein Test prüft, dass `middleware.ts`/`.js` und `api/` fehlen und `vercel.json` keine `redirects`/`rewrites`/`functions`/`routes` enthält.

### 3. Tests

- **Neu: `tests/vercel-server.mjs`**, nach Vorbild von `dusberger-com/tests/server.mjs`, ohne Middleware. `vercel.json` wird mit `@vercel/routing-utils.getTransformedRoutes` in Routen übersetzt und auf jede Anfrage angewandt. Danach kommt das Dateisystem: `/` liefert `index.html`, eine vorhandene Datei liefert 200, alles andere 404. Alle Antworten werden mit Pfad und Status protokolliert.
- **`tests/web.test.mjs`** nutzt diesen Server und liefert `dist-web` unter `/` aus.
- **Unterwegs gefunden:** Mit Scope „/“ fängt der Service Worker **jede** Navigation auf dem Origin ab. Dazu gehörte auch die Prüfseite des Tests, über die die Zwischenablage ausgelesen wird. Die Prüfseite bekam dadurch die gecachte `index.html` samt `clipboard-read=()`, und der Test brach ab. Die Prüfseite läuft deshalb jetzt auf einem eigenen Mini-Server mit anderem Port, also anderer Origin, ohne Header und außerhalb des Service Workers.
- **Folge für die echte Seite:** Auf pdf.dusberger.com zeigt nach dem ersten Besuch auch eine unbekannte Adresse wie `/irgendwas` das Tool aus dem Cache. Vorher galt das für alles unter `/pdf-zu-bild/`. Ich halte das für unkritisch, weil auf der Subdomain nichts anderes liegt.

## Testergebnisse

| Testgruppe | Läuft über | Bestanden | Fehlgeschlagen |
|---|---|---|---|
| **Web-Variante** | localhost, `dist-web` unter `/`, Header aus `vercel.json` (`@vercel/routing-utils`) | **50** | 0 |

**Was die Web-Gruppe prüft:**

- **Inhalt von dist-web:**
  - keine internen Begriffe
  - **keine `.htaccess`** in `web/public` und `dist-web` (neu)
  - Manifest mit `id`/`start_url`/`scope` „/“ (neu)
- **`vercel.json`:**
  - Build-Einstellungen und `engines.node` 24.x
  - öffentlich: keine Middleware, Funktionen oder Weiterleitungen
  - CSP **zeichengenau wie bisher**, ohne `unsafe-*`/`data:`/`blob:`/fremde Quellen
  - nosniff, no-referrer, Permissions-Policy inklusive `clipboard-read=()`/`clipboard-write=(self)`
  - COOP, **X-Frame-Options DENY, HSTS** (neu)
  - Sicherheits-Header auf allen 10 Adressen
  - Cache-Regeln: `/`, `index.html` und `sw.js` no-cache; die 3 Assets immutable; Icons und Manifest 1 Woche
  - jede Datei hat eine Cache-Regel, kein `Content-Type` in `vercel.json`
- **Laden und Bedienen unter aktiver CSP:**
  - Die Antwort trägt CSP, HSTS, X-Frame-Options und no-cache.
  - Über HTTP haben `sw.js`, Worker und Manifest die richtigen Cache-Header, eine unbekannte Adresse liefert 404.
  - Texte und Einrichtung sind neutral.
  - **Die Fußzeilen-Links zeigen auf `https://www.dusberger.com/impressum/` und `…/datenschutz/`** (neu).
  - Lizenzen stimmen.
  - Ein 3-seitiges PDF wird umgewandelt, PNG speichern funktioniert.
  - Kopieren legt `image/png` in die Zwischenablage; die App selbst darf nicht lesen.
- **Service Worker:**
  - **registriert als `/sw.js` mit Scope „/“** (neu)
  - Der Cache enthält genau die 8 eigenen Dateien.
  - **Offline** (Server getrennt und Browser offline): Die Seite lädt, das PDF wird umgewandelt, keine Anfrage erreicht den Server.
  - **Update:** Die neue Version wartet, die laufende Sitzung bleibt auch nach dem Neuladen bei der alten. Nach Schließen und erneutem Öffnen ist die neue Version aktiv und der alte Cache gelöscht.
- **CSP-Verstöße:** Ereignis, Konsole, Worker und Skriptfehler werden in drei Browser-Kontexten überwacht. Ergebnis: **0 Verstöße**.
- **Ordnerlisten mit Attrappe:** verbinden, Bezeichnung per Enter unter `form-action 'none'`, Öffnen per Klick, **PDF mit JPEG-Foto**.
- **Firefox/Safari nachgestellt** (ohne Ordner-API und `ClipboardItem`): Bereich ausgeblendet, Ablage in voller Breite, Hinweis sichtbar, Kopier-Hinweis auf Speichern, beide Download-Wege funktionieren.
- **Netzwerk:**
  - Der Server sieht nur Anfragen nach `/`, `sw.js` und den Dateien der Precache-Liste, keine 404, also z. B. auch kein `/favicon.ico`. Diese Prüfung ersetzt „keine Anfragen außerhalb von `/pdf-zu-bild/`“, das an der Wurzel nichts mehr aussagt.
  - Der Browser fragt keine anderen Adressen an. Die Fußzeilen-Links werden nicht angeklickt und erzeugen keine Anfrage.

**Gegenüber den bisherigen 41 Prüfungen weggefallen sind:**
- die Apache-spezifischen `.htaccess`-Prüfungen „HTTPS-Weiterleitung“ und „AddType .js/.mjs“. Auf Vercel macht beides die Plattform; es steht unter den offenen Punkten.
- die Prüfung „keine Anfragen außerhalb von `/pdf-zu-bild/`“. Sie ist durch die Netzwerk-Prüfung oben ersetzt.

Alle übrigen Prüfungen bestehen weiter, teils mit an die Wurzel angepassten Erwartungen.

## Offene Punkte – erst auf Vercel bzw. in echten Browsern prüfbar

1. **Header kommen an:** Dass Vercel die Header aus `vercel.json` so ausliefert wie `@vercel/routing-utils` sie übersetzt, ist nur am echten Deployment prüfbar. Prüfbefehle stehen im README, Abschnitt „Veröffentlichen auf Vercel“ (`curl -sI` auf `/`, `/sw.js`, Worker, Manifest).
2. **MIME-Typen von Vercel:** Erwartet wird ein JavaScript-Typ für `sw.js` und den Worker sowie `application/manifest+json` für das Manifest. Falls nicht, eine Header-Regel für die Endung ergänzen.
3. **HTTPS-Weiterleitung und HSTS:** `http://pdf.dusberger.com/` sollte von Vercel auf https umgeleitet werden. HSTS greift erst nach dem ersten https-Besuch.
4. **CDN-Cache:** Ob Vercels Edge-Cache `no-cache` für `/` und `/sw.js` beachtet, sodass Updates sofort ankommen, zeigt sich nach dem zweiten Deployment. Der Service Worker liefert die neue Version beim nächsten Öffnen.
5. **Einrichtung bei Vercel und DNS:** Projekt anlegen, Domain `pdf.dusberger.com` hinzufügen, CNAME beim DNS-Anbieter setzen. Das ist bewusst nicht erledigt.
6. **Datenschutz:** Die Erklärung auf dusberger.com muss die Subdomain und Vercel als Hoster für dieses Tool abdecken (siehe README). Rechtstexte habe ich nicht verändert.
7. **Alte Adresse:** Falls die Web-Variante jemals unter `dusberger.com/pdf-zu-bild/` hochgeladen wurde, laut letztem Bericht nicht, bliebe dort ein Service Worker mit altem Scope bei bisherigen Besuchern. Dann wäre eine Weiterleitung von dort auf die Subdomain sinnvoll.
8. **Weiterhin offen von vorher:**
   - dauerhafte Ordnerfreigabe („Bei jedem Besuch zulassen“) über https
   - Kopieren in echtem Firefox und Safari
   - Angebot zur App-Installation in Edge/Chrome
9. **`npm audit`** meldet 2 „high“ für `path-to-regexp` in `@vercel/routing-utils`. Die Bibliothek ist nur Testabhängigkeit, wird nicht ausgeliefert und nur auf die eigene `vercel.json` angewandt. Im Projekt dusberger-com ist das genauso.
10. Die Änderungen sind **nicht committet**.
