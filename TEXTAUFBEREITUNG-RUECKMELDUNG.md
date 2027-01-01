# Rückmeldungen zu pdf-textaufbereitung (aus pdf-zu-bild)

Rückmeldungen von pdf-zu-bild zur Textaufbereitung stehen ab der Umstellung auf das Paket (v1.0.0, 31.12.2026) nur
hier, nicht mehr in BERICHT.md. pdf-zu-bild baut nichts nach, was das Paket anders macht. Alle Namen und Nummern in den
Beispielen sind erfunden.

**Seit 01.01.2027 (personendaten-erkennung 1.6.2, pdf-textaufbereitung 1.1.1) sind Erkennung und Textaufbereitung in
pdf-zu-bild eingefroren.** pdf-zu-bild baut nichts nach und überbrückt nichts. Neue Auffälligkeiten stehen hier ohne
Erwartung auf Umsetzung; gesichtet werden sie erst nach einem Pilot mit echten Dokumenten. Gehen nachweislich
Personendaten unbemerkt durch (weder vorgeschlagen noch gelb noch in einer zweifelhaften Tabelle), steht das ganz oben
im jeweiligen Nachtrag in BERICHT.md unter „Unbemerkt durchgegangen“.

## Übersicht

| Nr. | Thema | Stand |
|---|---|---|
| 1 | Mehrzeilige Tabellenzellen: zweiter Teil eines Namens nur noch „unsicher“ | **erledigt mit v1.1.0** (`zellenZusammenfassen: true`), mit einer Einschränkung |
| 2 | Zweifelhafte Tabellen fehlen oder sind zu kurz mit `spaltenOhneKopf: true` | **erledigt mit v1.1.1**, Überbrückung in pdf-zu-bild zurückgebaut |

## Nr. 2: Zweifelhafte Tabellen fehlen oder sind zu kurz mit `spaltenOhneKopf: true` (v1.1.0)

**Erledigt mit v1.1.1 (geprüft am 01.01.2027).** Mit `spaltenOhneKopf: true, zellenZusammenfassen: true`, wie
pdf-zu-bild liest, liefert das Paket jetzt dieselben Blöcke wie mit der strengen Regel:

| PDF | v1.1.0 mit `spaltenOhneKopf` | v1.1.1 mit `spaltenOhneKopf` |
|---|---|---|
| `wieLeerzeichen.pdf` | kein Block | Block 0–202, ganze Tabelle (`art: 'kopf'`) |
| `telefonRechts.pdf` | kein Block bzw. 0–181 | Block 0–202, ganze Tabelle (`art: 'kopf'`) |

Der zweite Aufruf in `src/schwaerzen/text.ts` ist entfernt. Auf allen 53 Vergleichs-PDFs sind Seitentext, Vorschläge,
Rechtecke und Blöcke danach gleich wie vorher mit Überbrückung. Ein Test prüft beide PDFs in Node (Block gleich dem
der strengen Regel) und im Browser (Speichern gesperrt, „Ganzen Block schwärzen“ deckt „Ottokar Wiesengrund“ bzw.
die letzte Zeile „Konrad Ulmenhof“ ganz ab).

### Ursprüngliche Rückmeldung

**Lage:** `zweifelhaft(zeilen, alle)` in `zeilen.ts` sucht den Kopf und die Zahlenzeilen darunter nur außerhalb **aller**
erkannten Tabellen, auch der Tabellen ohne Kopf. Mit `spaltenOhneKopf: true` (so ruft pdf-zu-bild `textebeneBauen` auf)
gelten Zeilen unter dem Kopf, deren Spalten sich bestätigen, als Tabelle ohne Kopf. Damit endet der Block vor ihnen, oder
er hat weniger als zwei Zahlenzeilen und entfällt ganz.

**Beispiele** (Test-PDFs des Pakets, `test/pdf/check/`; Seitentext in beiden Aufrufen gleich):

| PDF | ohne `spaltenOhneKopf` | mit `spaltenOhneKopf` |
|---|---|---|
| `wieLeerzeichen.pdf` | Block 0–202, ganze Tabelle | **kein Block** |
| `telefonRechts.pdf` | Block 0–202, ganze Tabelle | Block 0–181, ohne die letzte Zeile `Konrad Ulmenhof⇥4⇥11⇥4711883 030 23125124` |

In beiden Tabellen wird „Ottokar Wiesengrund“ nicht vorgeschlagen. Ohne Block erführe niemand davon.

**Überbrückung in pdf-zu-bild** (`src/schwaerzen/text.ts`, bis das Paket das behebt): Ein zweiter Aufruf ohne
`spaltenOhneKopf` liefert die Blöcke. Sie werden über die Textelemente auf den Text des ersten Aufrufs übertragen, und
überlappende Blöcke werden zu ihrer Gesamtausdehnung vereinigt. Der Text selbst bleibt der des ersten Aufrufs. Dabei fiel
auf: Geteilte Stücke in `stuecke` tragen kein `ursprung`, anders als in der Rückgabe von `trenneZellen`. pdf-zu-bild ordnet
sie deshalb über Schrift, Grundlinie und Lage im Originalstück zu.

**Vorschlag:** `zweifelhaft(zeilen, mitKopf)` statt `zweifelhaft(zeilen, alle)`, also nur Tabellen mit Kopf ausnehmen.
Eine Tabelle ohne Kopf direkt unter einem Kopf aus Spaltenbezeichnungen ist gerade der Fall, in dem der Kopf nicht
getrennt werden konnte. Dazu `ursprung` auch in `stuecke` mitgeben. Dann kann der zweite Aufruf in pdf-zu-bild entfallen.

## Nr. 1: Mehrzeilige Tabellenzellen – zweiter Teil eines Namens nur noch „unsicher“ (v1.0.0)

**Erledigt mit v1.1.0** (geprüft am 01.01.2027): pdf-zu-bild übergibt `zellenZusammenfassen: true`. Auf allen 51
Vergleichs-PDFs sind die 64 umbrochenen Namen je Art des Dokuments wieder je ein sicherer Vorschlag („Yasemin Oberreit“
58-mal, „Henrike Falkenrath“, „Ludwig Brandstätter“ und „Konrad Ulmenhof“ je zweimal). Die Rechtecke sind genau dieselben
wie vorher, nur in einem Vorschlag: eines je Seitenzeile. Gegenüber der früheren eigenen Aufbereitung von pdf-zu-bild
gibt es keinen verlorenen, neuen oder anders eingestuften Vorschlag.

**Einschränkung** (README des Pakets, Grenzen): Eine Bemerkung, die Edge erst nach der nächsten Zelle weiterschreibt,
bleibt eine eigene Zeile: `Ludwig Brandstätter⇥480037⇥4711001⇥Kontrolle in⏎⇥⇥⇥sechs Wochen`. Das war in der früheren
eigenen Aufbereitung genauso. Auf den Testdateien stehen in solchen Bemerkungen keine Personenangaben, es geht also kein
Vorschlag verloren. Bräche dort ein Name um, würden beide Teile einzeln vorgeschlagen, der zweite vielleicht nur als
unsicher.

### Ursprüngliche Rückmeldung

**Lage:** `zellenZusammenfassen` aus pdf-zu-bild ist nicht im Paket (README, Grenzen). Ein Name, der in seiner Zelle
umbricht, steht im Seitentext auf zwei Zeilen. Word, Edge und LibreOffice (aus .docx) schreiben eine solche Zelle ganz,
bevor die nächste Zelle der Zeile kommt.

**Beispiel** (Edge, enge Tabelle, Kopf „Name⇥Personalnummer⇥Fallnummer⇥Bemerkung“):

| | Seitentext | Vorschläge (personendaten-erkennung 1.5.4) |
|---|---|---|
| bisher (pdf-zu-bild) | `Yasemin Oberreit⇥481185⇥4711105` | „Yasemin Oberreit“ PATIENT, sicher |
| v1.0.0 | `Yasemin⇥481185⇥4711105⏎Oberreit` | „Yasemin“ PATIENT, sicher; „Oberreit“ PATIENT, **unsicher** („Name in einer Tabellenzeile ohne Spaltenzuordnung, vermutlich „Name““) |

Der zweite Teil bleibt sicher, wenn in seiner Zeile andere Zellen weiterlaufen. In der Word-Tabelle aus LibreOffice
mit schmaler Namensspalte ergibt `Ludwig⇥483920⇥4711882⇥Kontrolle in⏎Brandstätter⇥⇥⇥sechs` beide Teile sicher.
`Henrike⇥519034⏎Falkenrath` ergibt dagegen „Falkenrath“ unsicher.

**Wirkung in pdf-zu-bild:**
- **Abdeckung:** Es geht kein Wort verloren. Jeder Teil wird vorgeschlagen, ist vorausgewählt und wird geschwärzt.
  Die Rechtecke sitzen je Zeile auf ihrem Teil, im gespeicherten PNG ist der Name ganz schwarz.
- **Sicherheit:** Aus einem sicheren Vorschlag werden zwei, und der zweite ist als unsicher markiert (gelber Rand im
  Editor, zählt bei „Unsichere prüfen“).
- **Zahl:** Auf den Testdateien betrifft das 60 Namen je Art des Dokuments. 58 davon sind „Yasemin⏎Oberreit“ in den
  engen und sehr engen Edge-Tabellen, 2 sind „Henrike⏎Falkenrath“ in der Word-Tabelle aus LibreOffice.

**Vorschlag:** In `textebeneBauen` eine Option, die Fortsetzungszeilen einer Zelle der Tabellenzeile zuordnet. Das
könnte wie `zellenZusammenfassen` aus pdf-zu-bild funktionieren: ein Sprung zurück auf die Grundlinie einer der letzten
Zeilen, rechts neben allem dazwischen, beginnt dieselbe Tabellenzeile. Die Zeilen einer Zelle werden mit Leerzeichen
verbunden. Alternativ könnte die Erkennung einen Namensteil direkt unter einer Namenszelle derselben Spalte zuordnen.
Wer die Zusammenfassung braucht, kann sie laut Paketbericht auf `tabellenMitArt(...)` aufsetzen. pdf-zu-bild tut
das nicht, um nichts nachzubauen.
