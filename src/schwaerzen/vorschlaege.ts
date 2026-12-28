// Personenbezogene Angaben in der Textebene finden und auf Rechtecke abbilden. Alles läuft im Browser;
// Erkennung und Wortlisten werden erst hier nachgeladen (eigene Dateien vom selben Server).
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { seitentextBauen, stelleZuRechtecken, type Glyphenbreite, type Schriftstil, type Seitentext, type Textelement } from "./text";
import type { Fund, Modell } from "./modell";
import { LADEFEHLER, type Art } from "./texte";

/** Nummern aus pdfjs.OPS. Der Import der ganzen Tabelle würde in der Startdatei landen; ein Test vergleicht die Werte. */
export const OPS = { save: 10, restore: 11, setFont: 37, setGState: 9, showText: 44 };

/** Breite je Zeichen aus den Glyphen, die die Seite wirklich zeichnet (genauer als mit einer Ersatzschrift zu messen). */
async function glyphenbreiten(seite: PDFPageProxy, breiten: Map<string, number>): Promise<void> {
  const { fnArray, argsArray } = await seite.getOperatorList();
  let schrift = "";
  const stapel: string[] = [];
  fnArray.forEach((fn, i) => {
    const args = argsArray[i];
    if (fn === OPS.save) stapel.push(schrift);
    else if (fn === OPS.restore) schrift = stapel.pop() ?? schrift;
    else if (fn === OPS.setFont) schrift = args[0];
    else if (fn === OPS.setGState) {
      for (const [k, v] of args[0] as [string, unknown][]) if (k === "Font") schrift = (v as string[])[0];
    } else if (fn === OPS.showText) {
      for (const g of args[0] as ({ unicode?: string; width?: number } | number)[]) {
        if (typeof g === "object" && g?.unicode && typeof g.width === "number") breiten.set(`${schrift}\n${g.unicode}`, g.width);
      }
    }
  });
}

function breitenMesser(breiten: Map<string, number>): Glyphenbreite {
  const ctx = document.createElement("canvas").getContext("2d");
  if (ctx) ctx.font = "1000px Arial, sans-serif";
  return (schrift, z) => breiten.get(`${schrift}\n${z}`) ?? ctx?.measureText(z).width;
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
    const breiten = new Map<string, number>();
    await glyphenbreiten(seite, breiten);
    const breite = breitenMesser(breiten);
    const text = seitentextBauen(elemente, breite); // Glyphenbreiten trennen Tabellenzellen, die pdf.js zusammengefasst hat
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
      neu.push({ nr: s.nr, rechtecke, vorschlag: { typ: f.typ, begruendung: f.begruendung, entitaet: f.entitaet ?? `${f.typ}:${f.text}`, text: f.text.replace(/\s+/g, " "), sicherheit: f.sicherheit ?? "unsicher", stelle: f.start - s.ab } });
    }
  }
  modell.ohneText = ohneText;
  modell.mitFormular = mitFormular;
  modell.fundeSetzen(neu, art);
}
