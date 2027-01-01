// Seitentext aus der Textebene des PDFs zusammensetzen und Textstellen auf Rechtecke abbilden.
// Die Aufbereitung (Zeilen, Spalten, Tabellen, zusammengefasste und mehrzeilige Zellen, Unterschneidung) kommt aus dem
// Paket pdf-textaufbereitung, das Anonymisierer, Anonymitäts-Check und pdf-zu-bild gemeinsam nutzen. Rückmeldungen
// dazu stehen in TEXTAUFBEREITUNG-RUECKMELDUNG.md, nicht hier.
// Ohne DOM und ohne pdf.js-Import. Alle Koordinaten sind PDF-Seitenkoordinaten (Punkt, Ursprung unten links).
import {
  stelleZuRechtecken as rechteckeImPaket, textebeneBauen,
  type Ebenenelement, type Glyphen, type Glyphenbreite, type Schriftstil, type Textebene, type ZweifelhafteTabelle,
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
 * - zweifelhafteTabellen: Blöcke mit Tabellenkopf, deren Spalten sich nicht trennen ließen. Mit spaltenOhneKopf meldet
 *   das Paket sie nicht oder zu kurz, wenn Zeilen unter dem Kopf als Tabelle ohne Kopf gelten
 *   (TEXTAUFBEREITUNG-RUECKMELDUNG.md, Nr. 2). Bis das Paket das behebt, kommen sie zusätzlich aus einem zweiten Aufruf
 *   mit der strengen Regel und werden über die Textelemente auf diesen Text übertragen. Der Text selbst kommt immer aus
 *   dem ersten Aufruf.
 */
export function seitentextBauen(elemente: Textelement[], glyphen?: Glyphen): Seitentext {
  const te = textebeneBauen(elemente, glyphen, { spaltenOhneKopf: true, zellenZusammenfassen: true });
  const streng = textebeneBauen(elemente, glyphen, { zellenZusammenfassen: true });
  // Überlappende Blöcke beider Aufrufe zu einem: Mit spaltenOhneKopf endet ein Block auch vor Zeilen, die als Tabelle gelten
  const alle = [...te.zweifelhafteTabellen, ...streng.zweifelhafteTabellen.flatMap((z) => uebertragen(streng, te, z))].sort((a, b) => a.start - b.start);
  const zweifelhafteTabellen: ZweifelhafteTabelle[] = [];
  for (const z of alle) {
    const letzter = zweifelhafteTabellen.at(-1);
    if (letzter && z.start < letzter.ende) letzter.ende = Math.max(letzter.ende, z.ende);
    else zweifelhafteTabellen.push({ ...z });
  }
  return { ...te, zweifelhafteTabellen };
}

/** Liegt das Stück e innerhalb von o? Geteilte Stücke sind neue Objekte: gleiche Schrift und Grundlinie, Anfang in o, Text aus o. */
function teilVon(e: Textelement, o: Textelement): boolean {
  const [a, b, , , x, y] = e.transform, [c, d, , , ox, oy] = o.transform;
  return e.fontName === o.fontName && a === c && b === d && Math.abs(y - oy) < 0.01 && x >= ox - 0.01 && x <= ox + o.width + 0.01 && o.str.includes(e.str);
}

/** Bereich einer Textebene in eine andere derselben Seite übertragen, über die Textelemente. */
function uebertragen(von: Textebene, nach: Textebene, z: ZweifelhafteTabelle): ZweifelhafteTabelle[] {
  const drin = von.stuecke.filter((s) => s.start >= z.start && s.start < z.ende).map((s) => s.element);
  const menge = new Set(drin);
  const treffer = nach.stuecke.filter((s) => menge.has(s.element) || drin.some((o) => teilVon(s.element, o) || teilVon(o, s.element)));
  if (!treffer.length) return [];
  return [{ start: Math.min(...treffer.map((s) => s.start)), ende: Math.max(...treffer.map((s) => s.start + s.element.str.length)), grund: z.grund }];
}

/** Bildet die Textstelle start..ende (Indizes im Seitentext) auf Rechtecke ab, je Zeile eines. */
export function stelleZuRechtecken(seite: Seitentext, start: number, ende: number, stile: Record<string, Schriftstil>, breite: Glyphenbreite) {
  return rechteckeImPaket(seite, start, ende, stile, breite);
}
