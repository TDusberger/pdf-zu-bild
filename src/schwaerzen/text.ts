// Seitentext aus der Textebene des PDFs zusammensetzen und Textstellen auf Rechtecke abbilden.
// Die Aufbereitung (Zeilen, Spalten, Tabellen, zusammengefasste und mehrzeilige Zellen, Unterschneidung) kommt aus dem
// Paket pdf-textaufbereitung, das Anonymisierer, Anonymitäts-Check und pdf-zu-bild gemeinsam nutzen. Rückmeldungen
// dazu stehen in TEXTAUFBEREITUNG-RUECKMELDUNG.md, nicht hier.
// Ohne DOM und ohne pdf.js-Import. Alle Koordinaten sind PDF-Seitenkoordinaten (Punkt, Ursprung unten links).
import {
  stelleZuRechtecken as rechteckeImPaket, textebeneBauen,
  type Ebenenelement, type Glyphen, type Glyphenbreite, type Schriftstil, type Textebene,
} from "pdf-textaufbereitung";

export type { Glyphen, Glyphenbreite, Rechteck, Schriftstil, ZweifelhafteTabelle } from "pdf-textaufbereitung";
/** Der benutzte Teil eines Textelements aus getTextContent(). */
export type Textelement = Ebenenelement;
/** Seitentext, die Zuordnung Textposition → Textelement und die zweifelhaften Tabellen (Stellen im Seitentext). */
export type Seitentext = Textebene;

/**
 * Setzt die Textelemente einer Seite zu einem Text zusammen. glyphen (Breite je Zeichen und verschobene Buchstabenpaare
 * aus den Zeichenbefehlen der Seite) braucht es, um Tabellenzellen zu trennen, die pdf.js zusammengefasst hat.
 * - spaltenOhneKopf ist das bisherige Verhalten von pdf-zu-bild: Auch Blöcke mit bestätigten Spalten ohne Kopfzeile
 *   bekommen einen Tabulator zwischen den Zellen. Ohne die Option gingen auf den Testdateien Wörter verloren.
 * - zellenZusammenfassen (seit 1.1.0): Die zweite Zeile einer Zelle („Yasemin⏎Oberreit“) kommt in ihre Tabellenzeile.
 * - zweifelhafteTabellen: Blöcke, die das Paket nicht sicher lesen konnte (art „kopf“: Tabellenkopf, dessen Spalten
 *   sich nicht trennen ließen; art „fortsetzung“: Tabelle ohne Kopf am Seitenanfang). Seit 1.1.1 meldet das Paket sie
 *   auch mit spaltenOhneKopf vollständig (TEXTAUFBEREITUNG-RUECKMELDUNG.md, Nr. 2).
 */
export function seitentextBauen(elemente: Textelement[], glyphen?: Glyphen): Seitentext {
  return textebeneBauen(elemente, glyphen, { spaltenOhneKopf: true, zellenZusammenfassen: true });
}

/** Bildet die Textstelle start..ende (Indizes im Seitentext) auf Rechtecke ab, je Zeile eines. */
export function stelleZuRechtecken(seite: Seitentext, start: number, ende: number, stile: Record<string, Schriftstil>, breite: Glyphenbreite) {
  return rechteckeImPaket(seite, start, ende, stile, breite);
}
