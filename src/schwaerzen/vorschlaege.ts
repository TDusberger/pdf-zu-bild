// Personenbezogene Angaben in der Textebene finden und auf Rechtecke abbilden. Alles läuft im Browser;
// Erkennung und Wortlisten werden erst hier nachgeladen (eigene Dateien vom selben Server).
import type { PDFDocumentProxy } from "pdfjs-dist";
import { breitenMesser, glyphenbreiten, paareLesen } from "pdf-textaufbereitung";
import { seitentextBauen, stelleZuRechtecken, type Glyphenbreite, type Schriftstil, type Seitentext, type Textelement } from "./text";
import type { Fund, Modell } from "./modell";
import { LADEFEHLER, sicherheitVon, type Art } from "./texte";

/**
 * Nummern aus pdfjs.OPS, die glyphenbreiten und paareLesen (Unterschneidung) brauchen. Der Import der ganzen Tabelle
 * würde in der Startdatei landen; ein Test vergleicht die Werte.
 */
export const OPS = { save: 10, restore: 11, setFont: 37, setGState: 9, showText: 44, beginText: 31, setTextMatrix: 42, moveText: 40, setCharSpacing: 33, setWordSpacing: 34, setHScale: 35 };

/** Breite eines Zeichens in einer Ersatzschrift (1/1000 der Schriftgröße), wenn die Seite die Glyphe nicht zeichnet. */
function ersatzMesser(): (z: string) => number | undefined {
  const ctx = document.createElement("canvas").getContext("2d");
  if (ctx) ctx.font = "1000px Arial, sans-serif";
  return (z) => ctx?.measureText(z).width;
}

interface Seitendaten { nr: number; ab: number; text: Seitentext; stile: Record<string, Schriftstil>; breite: Glyphenbreite }

/**
 * Ermittelt die Vorschläge für das ganze Dokument. Die Seitentexte gehen zusammen in EINEN Aufruf: Die Erkennung
 * zählt Personen je Aufruf neu (person:1, person:2 …). Seitenweise wäre „person:1“ auf jeder Seite jemand anderes,
 * und ein auf Seite 1 eingeführter Name würde auf Seite 2 ohne Anrede nicht wiedererkannt.
 */
export async function vorschlaegeErmitteln(doc: PDFDocumentProxy, modell: Modell, melden: (text: string) => void, gilt: () => boolean, art: Art = "medizin"): Promise<void> {
  melden("Wortlisten werden geladen");
  let erkennung: typeof import("personendaten-erkennung");
  try {
    erkennung = await import("personendaten-erkennung");
    await erkennung.ladeWoerterbuecher();
  } catch (e) {
    console.error(e);
    throw new Error(LADEFEHLER);
  }

  const seiten: Seitendaten[] = [];
  const messe = ersatzMesser();
  const ohneText = new Set<number>(), mitFormular = new Set<number>();
  let gesamt = "";
  for (let nr = 1; nr <= doc.numPages; nr++) {
    if (!gilt()) return;
    melden(`Seite ${nr} von ${doc.numPages}`);
    const seite = await doc.getPage(nr);
    // Ausgefüllte Formularfelder und Textanmerkungen zeichnet pdf.js mit, sie stehen aber nicht in der Textebene
    const nichtDurchsucht = (await seite.getAnnotations()).some(
      (a) => a.subtype === "FreeText" || ((a.fieldType === "Tx" || a.fieldType === "Ch") && String(a.fieldValue ?? "").trim() !== ""),
    );
    if (nichtDurchsucht) mitFormular.add(nr);
    const inhalt = await seite.getTextContent();
    const elemente = inhalt.items.filter((i) => "str" in i) as Textelement[];
    if (!elemente.some((e) => e.str.trim())) {
      ohneText.add(nr);
      continue;
    }
    // Breite je Zeichen und verschobene Buchstabenpaare aus den Zeichenbefehlen trennen Tabellenzellen, die pdf.js
    // zusammengefasst hat; ohne die Paare zerfallen enge Tabellen aus Edge an falschen Stellen
    const befehle = await seite.getOperatorList();
    const breite = breitenMesser(glyphenbreiten(OPS, befehle), messe);
    const text = seitentextBauen(elemente, { breite, paare: paareLesen(OPS, befehle) });
    if (gesamt) gesamt += "\n\n";
    seiten.push({ nr, ab: gesamt.length, text, stile: inhalt.styles as Record<string, Schriftstil>, breite });
    gesamt += text.text;
  }

  melden("");
  await new Promise((r) => setTimeout(r, 30)); // Meldung anzeigen, bevor die Erkennung den Hauptthread belegt
  if (!gilt()) return;
  const neu: Fund[] = [];
  for (const f of erkennung.erkenneStufe1(gesamt, { kontext: art })) {
    for (const s of seiten) {
      if (f.ende <= s.ab || f.start >= s.ab + s.text.text.length) continue;
      const rechtecke = stelleZuRechtecken(s.text, f.start - s.ab, f.ende - s.ab, s.stile, s.breite);
      if (!rechtecke.length) continue;
      neu.push({ nr: s.nr, rechtecke, vorschlag: { typ: f.typ, begruendung: f.begruendung, entitaet: f.entitaet ?? `${f.typ}:${f.text}`, text: f.text.replace(/\s+/g, " "), sicherheit: sicherheitVon(f.sicherheit), stelle: f.start - s.ab } });
    }
  }
  // Tabellen, die nicht sicher gelesen werden konnten: die ganze Fläche (ein Rechteck um alle Zeilen des Blocks)
  const zweifel = seiten.flatMap((s) => s.text.zweifelhafteTabellen.flatMap((z) => {
    const r = stelleZuRechtecken(s.text, z.start, z.ende, s.stile, s.breite);
    if (!r.length) return [];
    const rechteck = { x1: Math.min(...r.map((x) => x.x1)), y1: Math.min(...r.map((x) => x.y1)), x2: Math.max(...r.map((x) => x.x2)), y2: Math.max(...r.map((x) => x.y2)) };
    return [{ nr: s.nr, start: z.start, ende: z.ende, rechteck }];
  }));
  modell.ohneText = ohneText;
  modell.mitFormular = mitFormular;
  modell.fundeSetzen(neu, art, zweifel);
}
