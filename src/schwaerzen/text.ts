// Seitentext aus der Textebene des PDFs zusammensetzen und Textstellen auf Rechtecke abbilden.
// Ohne DOM und ohne pdf.js-Import. Alle Koordinaten sind PDF-Seitenkoordinaten (Punkt, Ursprung unten links).

/** Der benutzte Teil eines Textelements aus getTextContent(). */
export interface Textelement {
  str: string;
  dir: string;
  width: number;
  height: number;
  transform: number[];
  fontName: string;
  hasEOL: boolean;
}
export interface Schriftstil { ascent: number; descent: number; vertical: boolean }
/** Achsenparalleles Rechteck in PDF-Seitenkoordinaten, x1 < x2 und y1 < y2. */
export interface Rechteck { x1: number; y1: number; x2: number; y2: number }
/** Glyphenbreite in 1/1000 der Schriftgröße; undefined = unbekannt. */
export type Glyphenbreite = (schrift: string, zeichen: string) => number | undefined;

/** Zuordnung Textposition → Textelement. */
export interface Stueck {
  start: number; // Index im Seitentext
  zeile: number;
  element: Textelement;
}
export interface Seitentext { text: string; stuecke: Stueck[] }

const LEER = /^\s*$/;

interface Lage { x: number; y: number; hoehe: number; weite: number; rx: number; ry: number; ox: number; oy: number }
/** Ursprung, Schriftgröße senkrecht (hoehe) und waagrecht (weite, anders bei gestauchter Schrift), Schreibrichtung (rx, ry) und Richtung „oben“ (ox, oy) eines Elements. */
function lage(e: Textelement): Lage {
  const [a, b, c, d, x, y] = e.transform;
  const r = Math.hypot(a, b) || 1;
  const o = Math.hypot(c, d);
  return { x, y, hoehe: o || e.height || r, weite: r, rx: a / r, ry: b / r, ox: o ? c / o : -b / r, oy: o ? d / o : a / r };
}

/**
 * Setzt die Textelemente zu einem Text zusammen: Zeilenumbruch bei neuer Zeile (hasEOL oder Sprung quer zur
 * Schreibrichtung bzw. zurück), Tabulator bei großer Lücke in der Zeile (Formularfelder, Tabellen), sonst Leerzeichen.
 */
export function seitentextBauen(elemente: Textelement[]): Seitentext {
  let text = "";
  let zeile = 0;
  let umbruch = false; // hasEOL gesehen
  let leer = false; // Leerraum-Element gesehen
  let vorher: { l: Lage; breite: number } | null = null;
  const stuecke: Stueck[] = [];
  for (const e of elemente) {
    if (LEER.test(e.str)) {
      leer ||= e.str !== "";
      umbruch ||= e.hasEOL;
      continue;
    }
    const l = lage(e);
    if (vorher) {
      const dx = l.x - (vorher.l.x + vorher.l.rx * vorher.breite);
      const dy = l.y - (vorher.l.y + vorher.l.ry * vorher.breite);
      const laengs = dx * vorher.l.rx + dy * vorher.l.ry;
      const quer = Math.abs(dx * vorher.l.ry - dy * vorher.l.rx);
      const h = Math.max(l.hoehe, vorher.l.hoehe);
      const gedreht = l.rx * vorher.l.rx + l.ry * vorher.l.ry < 0.99;
      if (umbruch || gedreht || quer > 0.5 * h || laengs < -0.5 * h) {
        text += "\n";
        zeile++;
      } else if (laengs > (/:\s*$/.test(text) ? 1 : 1.5) * h) {
        text += "\t"; // nach „Name:“ reicht eine kleinere Lücke
      } else if ((leer || laengs > 0.2 * h) && !/\s$/.test(text) && !/^\s/.test(e.str)) {
        text += " ";
      }
    }
    stuecke.push({ start: text.length, zeile, element: e });
    text += e.str;
    vorher = { l, breite: e.width };
    umbruch = e.hasEOL;
    leer = false;
  }
  return { text, stuecke };
}

/**
 * Anfang und Ende der Zeichen von..bis innerhalb eines Elements, entlang der Schreibrichtung.
 * Weicht die Elementbreite von der Summe der Glyphenbreiten ab, hat das PDF Schriftbreite, Zeichen- oder
 * Wortabstand verändert. Was davon, ist nicht bekannt – genommen wird der Bereich, der alle drei Fälle abdeckt.
 */
function bereichImElement(e: Textelement, von: number, bis: number, weite: number, breite: Glyphenbreite): [number, number] {
  if (e.dir !== "ltr") return [0, e.width]; // linksläufig oder senkrecht: ganzes Element
  const messen = (s: string) => {
    let summe = 0, anzahl = 0, leer = 0;
    for (const z of s) {
      summe += ((breite(e.fontName, z) ?? 500) / 1000) * weite;
      anzahl++;
      if (/\s/.test(z)) leer++;
    }
    return { summe, anzahl, leer };
  };
  const ganz = messen(e.str), a = messen(e.str.slice(0, von)), b = messen(e.str.slice(0, bis));
  const rest = e.width - ganz.summe;
  const lagen = (m: typeof ganz) => [
    m.summe * (e.width / (ganz.summe || 1)), // Schriftbreite
    m.summe + (rest * m.anzahl) / (ganz.anzahl || 1), // Zeichenabstand
    ...(ganz.leer ? [m.summe + (rest * m.leer) / ganz.leer] : []), // Wortabstand
  ];
  return [von === 0 ? 0 : Math.min(...lagen(a)), bis >= e.str.length ? e.width : Math.max(...lagen(b))];
}

/** Über und unter der Grundlinie, in Schriftgrößen: deckt Umlaute auf Großbuchstaben und Unterlängen ab. */
const OBEN = 0.95, UNTEN = 0.25;
/** Kleiner Rand links und rechts (in Schriftgrößen; ein Leerzeichen ist etwa 0,28 breit). */
const RAND = 0.1;

/** Bildet die Textstelle start..ende (Indizes im Seitentext) auf Rechtecke ab, je Zeile eines. */
export function stelleZuRechtecken(
  seite: Seitentext, start: number, ende: number, stile: Record<string, Schriftstil>, breite: Glyphenbreite,
): Rechteck[] {
  const jeZeile = new Map<number, Rechteck>();
  for (const { start: s, zeile, element: e } of seite.stuecke) {
    let von = Math.max(start, s) - s, bis = Math.min(ende, s + e.str.length) - s;
    while (von < bis && /\s/.test(e.str[von])) von++;
    while (bis > von && /\s/.test(e.str[bis - 1])) bis--;
    if (von >= bis) continue;
    const l = lage(e), stil = stile[e.fontName];
    const [a, b] = bereichImElement(e, von, bis, l.weite, breite);
    const rand = RAND * l.weite;
    // Angaben der Schrift nur nehmen, wenn sie mehr abdecken und plausibel sind
    const oben = Math.min(Math.max(OBEN, stil?.ascent || 0), 1.2) * l.hoehe;
    const unten = Math.min(Math.max(UNTEN, -stil?.descent || 0), 0.4) * l.hoehe;
    const ecken = [[a - rand, -unten], [b + rand, -unten], [a - rand, oben], [b + rand, oben]]
      .map(([r, o]) => [l.x + l.rx * r + l.ox * o, l.y + l.ry * r + l.oy * o]);
    const xs = ecken.map((p) => p[0]), ys = ecken.map((p) => p[1]);
    const alt = jeZeile.get(zeile);
    jeZeile.set(zeile, {
      x1: Math.min(...xs, alt?.x1 ?? Infinity), y1: Math.min(...ys, alt?.y1 ?? Infinity),
      x2: Math.max(...xs, alt?.x2 ?? -Infinity), y2: Math.max(...ys, alt?.y2 ?? -Infinity),
    });
  }
  return [...jeZeile.values()];
}
