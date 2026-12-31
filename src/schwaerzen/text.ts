// Seitentext aus der Textebene des PDFs zusammensetzen und Textstellen auf Rechtecke abbilden.
// Die Aufbereitung (Zeilen, Spalten, Tabellen, zusammengefasste Zellen, Unterschneidung) kommt aus dem Paket
// pdf-textaufbereitung, das Anonymisierer, Anonymitäts-Check und pdf-zu-bild gemeinsam nutzen. Rückmeldungen dazu
// stehen in TEXTAUFBEREITUNG-RUECKMELDUNG.md, nicht hier.
// Ohne DOM und ohne pdf.js-Import. Alle Koordinaten sind PDF-Seitenkoordinaten (Punkt, Ursprung unten links).
import { stelleZuRechtecken as rechteckeImPaket, textebeneBauen, type Ebenenelement, type Glyphen, type Glyphenbreite, type Schriftstil, type Textebene } from "pdf-textaufbereitung";

export type { Glyphen, Glyphenbreite, Rechteck, Schriftstil } from "pdf-textaufbereitung";
/** Der benutzte Teil eines Textelements aus getTextContent(). */
export type Textelement = Ebenenelement;
/** Seitentext und die Zuordnung Textposition → Textelement. */
export type Seitentext = Textebene;

/**
 * Setzt die Textelemente einer Seite zu einem Text zusammen. glyphen (Breite je Zeichen und verschobene Buchstabenpaare
 * aus den Zeichenbefehlen der Seite) braucht es, um Tabellenzellen zu trennen, die pdf.js zusammengefasst hat.
 * spaltenOhneKopf ist das bisherige Verhalten von pdf-zu-bild: Auch Blöcke mit bestätigten Spalten ohne Kopfzeile
 * bekommen einen Tabulator zwischen den Zellen. Ohne die Option gingen auf den Testdateien Wörter für die Schwärzung
 * verloren.
 */
export function seitentextBauen(elemente: Textelement[], glyphen?: Glyphen): Seitentext {
  return textebeneBauen(elemente, glyphen, { spaltenOhneKopf: true });
}

/** Bildet die Textstelle start..ende (Indizes im Seitentext) auf Rechtecke ab, je Zeile eines. */
export function stelleZuRechtecken(seite: Seitentext, start: number, ende: number, stile: Record<string, Schriftstil>, breite: Glyphenbreite) {
  return rechteckeImPaket(seite, start, ende, stile, breite);
}
