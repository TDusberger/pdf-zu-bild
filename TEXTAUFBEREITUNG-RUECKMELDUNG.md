# Rückmeldungen zu pdf-textaufbereitung (aus pdf-zu-bild)

Rückmeldungen von pdf-zu-bild zur Textaufbereitung stehen ab der Umstellung auf das Paket (v1.0.0, 31.12.2026) nur
hier, nicht mehr in BERICHT.md. pdf-zu-bild baut nichts nach, was das Paket anders macht. Alle Namen und Nummern in den
Beispielen sind erfunden.

## Nr. 1: Mehrzeilige Tabellenzellen – zweiter Teil eines Namens nur noch „unsicher“ (v1.0.0)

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
