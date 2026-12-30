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
  /** Nur bei geteilten Elementen: so viel der Breite darf am Ende frei sein (Lücke vor der nächsten Zelle). */
  nachlauf?: number;
  /** Nur bei geteilten Elementen: das Element von pdf.js, aus dem das Stück stammt. */
  ursprung?: Textelement;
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

/** Ein Textelement in seiner Zeile, mit dem Trenner davor nach den Regeln für Fließtext; zeile = Nummer der Zeile in der Textebene. */
interface Teil { e: Textelement; l: Lage; trenner: "" | " " | "\t"; links: number; rechts: number; zeile: number }
/** aus: die Zeilen der Textebene, aus denen eine Tabellenzeile zusammengesetzt ist (Zelle für Zelle geschrieben). */
interface Zeile { teile: Teil[]; waagrecht: boolean; hoehe: number; aus?: Zeile[] }
const oben = (z: Zeile) => Math.max(...z.teile.map((t) => t.l.y));
const unten = (z: Zeile) => Math.min(...z.teile.map((t) => t.l.y));

/**
 * Zeilen nach der Reihenfolge der Textebene: neue Zeile bei hasEOL oder Sprung quer zur Schreibrichtung bzw. zurück;
 * Tabulator bei großer Lücke (Formularfelder, Tabellen), sonst Leerzeichen.
 */
function zeilenBilden(elemente: Textelement[]): Zeile[] {
  const zeilen: Zeile[] = [];
  let umbruch = false; // hasEOL gesehen
  let leer = false; // Leerraum-Element gesehen
  let vorher: Teil | null = null;
  for (const e of elemente) {
    if (LEER.test(e.str)) {
      leer ||= e.str !== "";
      umbruch ||= e.hasEOL;
      continue;
    }
    const l = lage(e);
    let trenner: Teil["trenner"] = "";
    let neu = !vorher;
    if (vorher) {
      const dx = l.x - (vorher.l.x + vorher.l.rx * vorher.e.width);
      const dy = l.y - (vorher.l.y + vorher.l.ry * vorher.e.width);
      const laengs = dx * vorher.l.rx + dy * vorher.l.ry;
      const quer = Math.abs(dx * vorher.l.ry - dy * vorher.l.rx);
      const h = Math.max(l.hoehe, vorher.l.hoehe);
      const gedreht = l.rx * vorher.l.rx + l.ry * vorher.l.ry < 0.99;
      if (umbruch || gedreht || quer > 0.5 * h || laengs < -0.5 * h) neu = true;
      else if (e.ursprung && e.ursprung === vorher.e.ursprung) trenner = " "; // Stücke eines Elements: wie bisher; Tabulator nur in Tabellen
      else if (laengs > (/:\s*$/.test(vorher.e.str) ? 1 : 1.5) * h) trenner = "\t"; // nach „Name:“ reicht eine kleinere Lücke
      else if ((leer || laengs > 0.2 * h) && !/\s$/.test(vorher.e.str) && !/^\s/.test(e.str)) trenner = " ";
    }
    const teil: Teil = { e, l, trenner, links: l.x, rechts: l.x + l.rx * e.width, zeile: zeilen.length - (neu ? 0 : 1) };
    if (neu) zeilen.push({ teile: [], waagrecht: true, hoehe: 0 });
    const z = zeilen[zeilen.length - 1];
    z.teile.push(teil);
    z.waagrecht &&= l.rx > 0.999 && Math.abs(l.ry) < 0.001;
    z.hoehe = Math.max(z.hoehe, l.hoehe);
    vorher = teil;
    umbruch = e.hasEOL;
    leer = false;
  }
  return zeilen;
}

/**
 * Tabelle über aufeinanderfolgende Zeilen: Spaltengrenzen (x-Bereiche ohne Text). kopf: Die Regel für leere Zellen gilt
 * (Kopf, mindestens drei Spalten und zwei Zeilen darunter), dann steht vor jeder Zelle ein Tabulator je Spalte.
 */
interface Tabelle { von: number; bis: number; grenzen: [number, number][]; kopf: boolean }

/** Freie x-Bereiche minus die Ausdehnung der Teile einer Zeile; zu schmale Reste fallen weg. */
function abziehen(frei: [number, number][], z: Zeile): [number, number][] {
  let aus = frei;
  for (const t of z.teile) {
    aus = aus.flatMap(([a, b]): [number, number][] => (t.rechts <= a || t.links >= b ? [[a, b]] : [[a, t.links], [t.rechts, b]]));
  }
  return aus.filter(([a, b]) => b - a >= 1);
}

/** Mindestens zwei Werte liegen höchstens 1 pt auseinander. */
const zweiGleich = (werte: number[]) => werte.some((w, i) => werte.some((v, j) => j !== i && Math.abs(v - w) <= 1));

/**
 * Spaltengrenze: in mindestens zwei Zeilen Text auf beiden Seiten, in einer davon eine deutliche Lücke, und links wie
 * rechts davon stehen die Zellen bündig (gleicher Anfang oder gleiches Ende in mindestens zwei Zeilen). Breite
 * Wortabstände im Blocksatz liegen zwar manchmal untereinander, die Wörter daneben aber nicht bündig.
 */
function bestaetigt(zeilen: Zeile[], [a, b]: [number, number]): boolean {
  let luecke = 0;
  const links: Teil[] = [], rechts: Teil[] = [];
  for (const z of zeilen) {
    const l = z.teile.filter((t) => t.rechts <= a).sort((p, q) => q.rechts - p.rechts)[0];
    const r = z.teile.filter((t) => t.links >= b).sort((p, q) => p.links - q.links)[0];
    if (!l || !r) continue;
    links.push(l); rechts.push(r);
    luecke = Math.max(luecke, (r.links - l.rechts) / z.hoehe);
  }
  const buendig = (teile: Teil[]) => zweiGleich(teile.map((t) => t.links)) || zweiGleich(teile.map((t) => t.rechts));
  return links.length >= 2 && luecke >= 1 && buendig(links) && buendig(rechts);
}

/** Lücke im Kopf an einer von den übrigen Zeilen bestätigten Spaltengrenze: mindestens so viele Schrifthöhen. */
const ENG = 0.1;
/** Lücke vor einem Teil, ab der er als Zellanfang zählt (Schrifthöhen, wie LEERZEICHEN im Anonymisierer). */
const LEERZEICHEN = 0.12;
/** Anfänge und Enden gelten als gleich, wenn sie so viele Schrifthöhen auseinander liegen. */
const GLEICH = 0.2;

/**
 * Sehr enge Spalten wie im Anonymisierer (Auftrag 31, Commit f880b30: src/einlesen/zeilen.ts, spaltenanfang): Die Lücke
 * im Kopf ist kaum breiter als ein Leerzeichen („Station Zimmer Fallnummer“ bei 2 bis 4 pt Spaltenabstand). Sie gilt
 * trotzdem als möglicher freier Bereich, wenn der Teil danach an einer Spaltengrenze steht, die die übrigen Zeilen
 * desselben Blocks bestätigen: In mindestens zwei von ihnen beginnt ein Teil nach einer Lücke an derselben Stelle oder
 * endet dort, wo er endet (rechtsbündige Zahlen). Ob daraus eine Tabelle wird, entscheiden wie bisher bestaetigt,
 * istKopf und die übrigen Bedingungen von tabellenFinden.
 */
function spaltenanfang(zeilen: Zeile[], i: number, w: Teil): boolean {
  const h = zeilen[i].hoehe;
  let anfaenge = 0, enden = 0;
  for (let j = i + 1; j < zeilen.length && j <= i + 40; j++) {
    const z = zeilen[j], davor = zeilen[j - 1];
    const dy = unten(davor) - oben(z);
    if (!z.waagrecht || dy <= 0 || dy > 3 * Math.max(z.hoehe, davor.hoehe)) break; // Ende des Blocks
    const xs = [...z.teile].sort((p, q) => p.links - q.links);
    if (xs.some((x, k) => k > 0 && (x.links - xs[k - 1].rechts) / Math.min(x.l.hoehe, xs[k - 1].l.hoehe) > LEERZEICHEN && Math.abs(x.links - w.links) <= GLEICH * h)) anfaenge++;
    if (xs.some((x) => Math.abs(x.rechts - w.rechts) <= GLEICH * h && x.links > w.links - 2 * h)) enden++;
  }
  return anfaenge >= 2 || enden >= 2;
}

const spalteVon = (grenzen: [number, number][], t: Teil) => grenzen.filter(([, b]) => b <= t.links + 0.5).length;

/** Kopf: jede Spalte belegt, kurze Bezeichnungen statt Werte (kein Formular „Name:⇥…“, keine Anschrift mit Hausnummer). */
function istKopf(z: Zeile, grenzen: [number, number][]): boolean {
  return Array.from({ length: grenzen.length + 1 }, (_, s) => z.teile.filter((t) => spalteVon(grenzen, t) === s).map((t) => t.e.str).join(" ").replace(/\s+/g, " ").trim())
    .every((k) => k && k.length <= 30 && k.split(" ").length <= 3 && !/\d{3,}|@|:$/.test(k));
}

/** Läge ein Tabulator der Textebene (große Lücke, siehe zeilenBilden) innerhalb einer Zelle? */
const tabInZelle = (zeilen: Zeile[], grenzen: [number, number][]) => zeilen.some((z) =>
  z.teile.some((t, k) => k > 0 && t.trenner === "\t" && spalteVon(grenzen, t) === spalteVon(grenzen, z.teile[k - 1])));

/**
 * Sucht Tabellen: Zeilen, in denen dieselben x-Bereiche frei bleiben. So werden auch Spalten erkannt, deren
 * Abstand in einer Zeile kleiner als ein Tabulator ist (enge Spalten in Word und Excel, rechtsbündige Zahlen).
 * Eine Zeile, die eine Spaltengrenze überdeckt (Fließtext), beendet die Tabelle.
 */
function tabellenFinden(zeilen: Zeile[]): Tabelle[] {
  const aus: Tabelle[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    const start = zeilen[i];
    if (!start.waagrecht || start.teile.length < 2) continue;
    const xs = [...start.teile].sort((p, q) => p.links - q.links);
    // Sehr enge Spalten: auch eine schmalere Lücke, wenn die Zeilen darunter dort eine Spalte bestätigen (spaltenanfang)
    let frei = xs.slice(1).map((t, k): [number, number] => [xs[k].rechts, t.links])
      .filter(([a, b], k) => b - a >= 0.15 * start.hoehe || (b - a >= ENG * start.hoehe && spaltenanfang(zeilen, i, xs[k + 1])));
    let j = i + 1;
    for (; j < zeilen.length && frei.length; j++) {
      const z = zeilen[j], davor = zeilen[j - 1];
      const dy = unten(davor) - oben(z);
      if (!z.waagrecht || dy < 0 || dy > 3 * Math.max(z.hoehe, davor.hoehe)) break; // andere Richtung, zurück nach oben, großer Abstand
      const block = zeilen.slice(i, j), danach = abziehen(frei, z);
      // Eine bestätigte Grenze darf nicht überdeckt oder geteilt werden
      const bricht = frei.some((g) => bestaetigt(block, g) && danach.filter(([a, b]) => a < g[1] && b > g[0]).length !== 1);
      if (bricht || !danach.length) break;
      frei = danach;
    }
    const block = zeilen.slice(i, j);
    if (!frei.some((g) => bestaetigt(block, g)) || block.filter((z) => z.teile.length >= 2).length < 2) continue;
    // In einer Tabelle zählt auch eine Lücke der ersten Zeile, die in allen Zeilen frei bleibt (Spalte, deren Zellen
    // erst später in der Textebene stehen, z. B. umbrochene Zellen aus Excel)
    const grenzen = frei.filter((g) => bestaetigt(block, g) || block.length >= 3).sort((p, q) => p[0] - q[0]);
    // Regel für leere Zellen wie im Anonymisierer (src/einlesen/zeilen.ts, Commit c8769e6) und im Anonymitäts-Check
    // (src/format/spalten.ts, Commit 9041267), die sie aus dieser Datei übernommen und erweitert haben:
    // - Ein Tabulator je Spalte, auch für leere Zellen, nur in Tabellen mit Kopf, mindestens drei Spalten und
    //   mindestens zwei Zeilen darunter. Eine Feldzeile („Gesamtbetrag:“) beendet eine solche Tabelle.
    // - Läge ein Tabulator der Textebene in einer Zelle (Spalten nicht untereinander, z. B. Text mit Tabstopps), ist es
    //   keine Tabelle.
    // - Alle übrigen Tabellen ergeben den Text wie bisher, Zeichen für Zeichen.
    if (tabInZelle(block, grenzen)) continue;
    const mitKopf = grenzen.length >= 2 && istKopf(start, grenzen);
    const feld = mitKopf ? block.findIndex((z, k) => k > 0 && z.teile.some((t) => /:\s*$/.test(t.e.str))) : -1;
    const kopf = mitKopf && (feld > 0 ? feld : block.length) >= 3;
    const bis = kopf && feld > 0 ? i + feld : j;
    aus.push({ von: i, bis, grenzen, kopf });
    i = bis - 1;
  }
  return aus;
}

/**
 * Word schreibt Tabellen mit umbrochenen Zellen Zelle für Zelle: „Ludwig“, „Brandstätter“, dann zurück nach oben zu
 * „483920“. Solche Sprünge zurück auf die Grundlinie einer der letzten Zeilen, rechts neben allem dazwischen, ergeben
 * eine Tabellenzeile; die Zeilen einer Zelle werden mit Leerzeichen verbunden. Darunter stehende Fortsetzungen der
 * letzten Zelle gehören dazu.
 */
function zellenZusammenfassen(zeilen: Zeile[]): Zeile[] {
  const aus: Zeile[] = [];
  for (let k = 0; k < zeilen.length; k++) {
    const z = zeilen[k];
    let von = -1;
    if (z.waagrecht && aus.length) {
      for (let m = aus.length - 1; m >= Math.max(0, aus.length - 10) && von < 0; m--) {
        const kandidat = aus.slice(m);
        // Dazwischen nur Zeilen einer Zelle (ohne Tabulator); ganze Tabellenzeilen dazwischen heißen: andere Zeile der Tabelle
        if (!kandidat.every((x) => x.waagrecht) || kandidat.slice(1).some((x) => x.aus || x.teile.some((t, i) => i && t.trenner === "\t"))) break;
        const h = Math.max(z.hoehe, aus[m].hoehe);
        const rechts = Math.max(...kandidat.flatMap((x) => x.teile.map((t) => t.rechts)));
        if (Math.abs(oben(z) - oben(aus[m])) <= 0.3 * h && oben(z) > unten(aus[aus.length - 1]) + 0.5 * h && z.teile[0].links >= rechts - 0.5) von = m;
      }
    }
    if (von < 0) {
      // Fortsetzung der letzten Zelle einer zusammengesetzten Zeile: gleich weit links, direkt darunter
      const r = aus[aus.length - 1], letzte = r?.aus?.[r.aus.length - 1];
      if (r?.aus && letzte && z.waagrecht && letzte.teile.some((t) => Math.abs(z.teile[0].links - t.links) <= 1)
        && unten(letzte) - oben(z) > 0 && unten(letzte) - oben(z) <= 1.5 * Math.max(z.hoehe, letzte.hoehe)) {
        r.aus.push(z);
        r.teile.push(...z.teile.map((t, i) => ({ ...t, trenner: i ? t.trenner : " " as const })));
        continue;
      }
      aus.push(z);
      continue;
    }
    const teile = aus.splice(von);
    const quellen = teile.flatMap((x) => x.aus ?? [x]);
    const zellen = [...teile, z];
    aus.push({
      teile: zellen.flatMap((x, i) => x.teile.map((t, j) => ({ ...t, trenner: j || !i ? t.trenner : z === x ? "\t" as const : " " as const }))),
      waagrecht: true, hoehe: Math.max(...zellen.map((x) => x.hoehe)), aus: [...quellen, z],
    });
  }
  return aus;
}

// Sehr enge Spalten wie im Anonymisierer (Auftrag 31, Commit f880b30: src/einlesen/zellen.ts, zellenTrennen), der diese
// Funktion von hier übernommen und angepasst hat; die Anpassungen gelten jetzt auch hier, damit alle drei Werkzeuge
// dieselbe Logik haben:
// - Eine Spaltengrenze gilt nur, wenn mindestens zwei andere Zeilen desselben Blocks sie bestätigen (bisher: der Seite).
//   Ein Block sind Zeilen ohne größeren senkrechten Abstand (höchstens BLOCK_ABSTAND Schrifthöhen).
// - Zeilen im Blocksatz, die pdf.js Wort für Wort liefert, bestätigen keine Spalte (blocksatzStuecke).
// - Die Lücke an einer Spaltengrenze darf schmaler sein als ein Leerzeichen (pdf.js setzt dort eines ein, das Element
//   ist dann schmaler als seine Glyphen). Sie muss um mindestens 0,5 pt von einem Leerzeichen abweichen und die ganze
//   Mehr- oder Minderbreite auf 0,5 pt genau erklären (bisher: Lücke mindestens Leerzeichen + 1 pt, auf 1 pt genau).

/** Zeilen, deren Grundlinien weiter als so viele Schrifthöhen auseinander liegen, gehören zu verschiedenen Blöcken. */
const BLOCK_ABSTAND = 2.5;
const istWaagrecht = (e: Textelement) => e.transform[0] > 0 && Math.abs(e.transform[1]) < 1e-3 && Math.abs(e.transform[2]) < 1e-3;

/** Block je Zeile (gerundete Grundlinie): Zeilen ohne größeren senkrechten Abstand zueinander. */
function bloecke(mitText: Textelement[]): (y: number) => number {
  const zeilen = new Map<number, number>(); // y → größte Schrifthöhe
  for (const e of mitText) {
    const y = Math.round(e.transform[5]);
    zeilen.set(y, Math.max(zeilen.get(y) ?? 0, lage(e).hoehe));
  }
  const ys = [...zeilen.keys()].sort((p, q) => q - p); // von oben nach unten
  const block = new Map<number, number>();
  let nr = 0;
  ys.forEach((y, i) => {
    if (i && ys[i - 1] - y > BLOCK_ABSTAND * Math.max(zeilen.get(y)!, zeilen.get(ys[i - 1])!)) nr++;
    block.set(y, nr);
  });
  return (y) => block.get(Math.round(y)) ?? -1;
}

/**
 * Elemente aus Zeilen im Blocksatz, die pdf.js Wort für Wort liefert: mindestens drei Elemente nebeneinander mit gleich
 * breiten Lücken (auf 0,3 pt bzw. ein Zehntel genau), keine breiter als zwei Schriftgrößen. Ihre Wortanfänge liegen
 * überall und bestätigen keine Spalte. Eine Lücke, die anders breit ist (Spaltenzwischenraum), beendet die Folge.
 * Abweichung vom Anonymisierer (dort trennt jede Lücke über einer Schriftgröße): In schmalen Spalten im Blocksatz sind
 * Wortlücken auch breiter („Herr Ludwig Brandstätter wurde am“ mit 11,5 pt bei 11 pt Schrift); sie bestätigten sonst
 * eine Spalte, an der die Zeile darunter getrennt würde.
 */
function blocksatzStuecke(mitText: Textelement[]): Set<Textelement> {
  const zeilen = new Map<number, Textelement[]>();
  for (const e of mitText) {
    const y = Math.round(e.transform[5]);
    zeilen.set(y, [...(zeilen.get(y) ?? []), e]);
  }
  const aus = new Set<Textelement>();
  for (const z of zeilen.values()) {
    z.sort((p, q) => p.transform[4] - q.transform[4]);
    const luecke = (k: number) => z[k + 1].transform[4] - z[k].transform[4] - z[k].width; // nach Element k
    let von = 0; // erstes Element der Folge
    for (let k = 0; k < z.length - 1; k++) {
      const l = luecke(k), h = lage(z[k + 1]).hoehe;
      const bisher = Array.from({ length: k - von }, (_, m) => luecke(von + m));
      const mittel = [...bisher, l].reduce((s, x) => s + x, 0) / (bisher.length + 1);
      const gleich = l <= 2 * h && bisher.every((x) => Math.abs(x - l) <= Math.max(0.3, 0.1 * mittel));
      if (!gleich) {
        if (k - von >= 2) for (let m = von; m <= k; m++) aus.add(z[m]);
        von = l <= 2 * h ? k : k + 1;
      }
    }
    if (z.length - 1 - von >= 2) for (let m = von; m < z.length; m++) aus.add(z[m]);
  }
  return aus;
}

/**
 * pdf.js fasst Text mit kleiner Lücke zu einem Element zusammen, z. B. „Ludwig Brandstätter 481037“ in einer Tabelle mit
 * 6 pt Spaltenabstand. Beginnt ein Wort darin genau dort, wo in mindestens zwei anderen Zeilen desselben Blocks ein
 * Element beginnt (Spaltenanfang), und erklären die Lücken an solchen Stellen die ganze Mehrbreite des Elements gegenüber
 * seinen Glyphen, wird es dort geteilt. Ebenso, wenn ein Wort genau dort endet, wo in anderen Zeilen Elemente enden
 * (rechtsbündige Zahlen wie in Excel). Sonst (gesperrte oder gedehnte Schrift, Blocksatz, unbekannte Glyphen) bleibt das
 * Element ganz. Getrennt wird nur an einem Leerzeichen zwischen zwei Wörtern, nie in einem Wort.
 */
function zellenTrennen(elemente: Textelement[], breite?: Glyphenbreite): Textelement[] {
  if (!breite) return elemente;
  const mitText = elemente.filter((e) => istWaagrecht(e) && e.str.trim());
  const blockVon = bloecke(mitText);
  const blocksatz = blocksatzStuecke(mitText);
  const bestaetigend = mitText.filter((e) => !blocksatz.has(e));
  const anfaenge = bestaetigend.map((e) => ({ x: e.transform[4], y: e.transform[5], block: blockVon(e.transform[5]) }));
  const enden = bestaetigend.map((e) => ({ x: e.transform[4] + e.width, y: e.transform[5], block: blockVon(e.transform[5]) }));
  type Punkt = (typeof anfaenge)[number];
  /** In mindestens zwei anderen Zeilen desselben Blocks beginnt (bzw. endet) dort ein Element. */
  const spalte = (liste: Punkt[], x: number, y: number, block: number) =>
    new Set(liste.filter((a) => a.block === block && Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) > 1).map((a) => Math.round(a.y))).size >= 2;
  return elemente.flatMap((e): Textelement[] => {
    if (!istWaagrecht(e) || !/\S \S/.test(e.str.trim())) return [e];
    const weite = lage(e).weite, x = e.transform[4], y = e.transform[5], block = blockVon(y);
    const breiten: number[] = [];
    for (const z of e.str) {
      const b = breite(e.fontName, z) ?? (z === " " ? 278 : undefined); // Leerzeichen, die pdf.js für eine Lücke einsetzt
      if (b === undefined) return [e];
      breiten.push((b / 1000) * weite);
    }
    // Index in e.str (UTF-16) → Index in breiten (Zeichen): bei Zeichen außerhalb der BMP nicht trennen
    if (breiten.length !== e.str.length) return [e];
    const bis = (k: number) => breiten.slice(0, k).reduce((s, b) => s + b, 0);
    // Mehrbreite gegenüber den Glyphen; negativ, wenn pdf.js für eine Lücke ein Leerzeichen einsetzt, das breiter ist
    const mehr = e.width - bis(breiten.length);
    const schnitte: { k: number; x: number }[] = [];
    let verbraucht = 0;
    for (let k = 1; k < e.str.length; k++) {
      if (e.str[k - 1] !== " " || e.str[k] === " ") continue;
      const ohne = x + bis(k) + verbraucht; // Wortanfang ohne weitere Lücke
      const ende = e.str.indexOf(" ", k) < 0 ? e.str.length : e.str.indexOf(" ", k), wort = bis(ende) - bis(k);
      // Abweichung der Lücke von einem gewöhnlichen Leerzeichen: mindestens 0,5 pt (sonst ein Wortabstand), die Lücke
      // selbst mindestens 0,5 pt, und sie passt in die noch nicht erklärte Mehr- oder Minderbreite
      const rest = mehr - verbraucht;
      const passt = (anfang: number) => {
        const d = anfang - ohne;
        return Math.abs(d) >= 0.5 && d >= 0.5 - breiten[k - 1] && d >= Math.min(0, rest) - 0.5 && d <= Math.max(0, rest) + 0.5;
      };
      // Von mehreren passenden Spaltenanfängen (sonst -enden) gilt der senkrecht nächste (mehrere Tabellen auf einer Seite)
      const naechst = (liste: Punkt[], versatz: number) => liste
        .filter((a) => a.block === block && passt(a.x - versatz) && spalte(liste, a.x, y, block)).sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y))[0];
      const a = naechst(anfaenge, 0), b = a ? undefined : naechst(enden, wort);
      const anfang = a ? a.x : b ? b.x - wort : undefined;
      if (anfang === undefined) continue;
      schnitte.push({ k, x: anfang });
      verbraucht = anfang - x - bis(k);
    }
    // Der Nachlauf eines Stücks aus dem ersten Durchgang ist negativ, wenn dort zwei Lücken schmaler als ein Leerzeichen
    // waren und der erste Schnitt die ganze Minderbreite bekam (Kopf „Personalnummer Fallnummer Bemerkung“ bei 2 pt).
    // Er gilt dann als Spielraum nach unten statt nach oben (Abweichung vom Anonymisierer, dort bleibt das Stück ganz).
    const nach = e.nachlauf ?? 0;
    if (!schnitte.length || mehr - verbraucht < Math.min(0, nach) - 0.5 || mehr - verbraucht > Math.max(0, nach) + 0.5) return [e];
    const grenzen = [{ k: 0, x }, ...schnitte];
    return grenzen.map(({ k, x: von }, i) => {
      const letztes = i + 1 === grenzen.length;
      const ende = letztes ? e.str.length : grenzen[i + 1].k;
      const str = e.str.slice(k, ende).replace(/\s+$/, "");
      const glyphen = bis(k + str.length) - bis(k);
      // Ein Stück aus einem Wort ist so breit wie seine Glyphen. Mit Leerzeichen kann darin noch eine Lücke stecken
      // (Spalte, deren Anfang erst der nächste Durchgang kennt): Es reicht dann bis vor die nächste Zelle.
      // (Das letzte Stück eines zu schmal geschätzten Stücks ist mindestens so breit wie seine Glyphen.)
      const breit = letztes ? Math.max(x + e.width - von, nach < 0 ? glyphen : 0) : /\s/.test(str) ? grenzen[i + 1].x - von - (bis(ende) - bis(k + str.length)) : glyphen;
      const nachlauf = letztes ? e.nachlauf : breit - glyphen;
      return { ...e, str, width: breit, nachlauf, ursprung: e.ursprung ?? e, transform: [...e.transform.slice(0, 4), von, y], hasEOL: letztes && e.hasEOL };
    });
  });
}

/**
 * Setzt die Textelemente zu einem Text zusammen. Zeilen enden mit „\n“, Tabellenzellen sind durch Tabulatoren
 * getrennt. In Tabellen mit Kopf, mindestens drei Spalten und zwei Zeilen darunter steht vor jeder Zelle ein Tabulator
 * je Spalte davor, auch wenn Zellen davor leer sind („Name⇥⇥4711882“, „⇥⇥4C“); leere Zellen am Zeilenende entfallen.
 * Regel wie im Anonymisierer und im Anonymitäts-Check (siehe tabellenFinden). Tabulatoren stehen nur zwischen den
 * Elementen, die Zuordnung Text → Element (stuecke) bleibt dadurch genau.
 */
export function seitentextBauen(elemente: Textelement[], breite?: Glyphenbreite): Seitentext {
  // Zusammengesetzte Zeilen nur behalten, wenn sie in einer Tabelle stehen; sonst wie in der Textebene
  // Zweimal: Erst nach dem ersten Teilen sind Enden rechtsbündiger Zahlen bekannt, an denen der Tabellenkopf hängt
  const versuch = zellenZusammenfassen(zeilenBilden(zellenTrennen(zellenTrennen(elemente, breite), breite)));
  const inTabelle = new Set<number>();
  for (const t of tabellenFinden(versuch)) for (let k = t.von; k < t.bis; k++) inTabelle.add(k);
  const zeilen = versuch.flatMap((z, k) => (z.aus && !inTabelle.has(k) ? z.aus : [z]));
  const tabelle = new Map<number, Tabelle>();
  for (const t of tabellenFinden(zeilen)) for (let k = t.von; k < t.bis; k++) tabelle.set(k, t);
  let text = "";
  const stuecke: Stueck[] = [];
  const anhaengen = (t: Teil, trenner: string) => {
    text += trenner;
    stuecke.push({ start: text.length, zeile: t.zeile, element: t.e }); // je Zeile der Textebene ein Rechteck
    text += t.e.str;
  };
  zeilen.forEach((z, nr) => {
    if (nr) text += "\n";
    const tab = tabelle.get(nr);
    if (!tab) { z.teile.forEach((t, k) => anhaengen(t, k ? t.trenner : "")); return; }
    const spalte = z.teile.map((t) => spalteVon(tab.grenzen, t));
    if (tab.kopf) {
      // Zellen nach Spalten geordnet; Tabulatoren zählen die Spalten bis zur Zelle
      let s = 0;
      for (let ziel = 0; ziel <= tab.grenzen.length; ziel++) {
        const inSpalte = z.teile.filter((_, k) => spalte[k] === ziel);
        if (!inSpalte.length) continue;
        text += "\t".repeat(ziel - s);
        s = ziel;
        inSpalte.forEach((t, k) => anhaengen(t, k ? t.trenner || " " : ""));
      }
      return;
    }
    z.teile.forEach((t, k) => anhaengen(t, !k ? "" : spalte[k] !== spalte[k - 1] ? "\t" : t.trenner));
  });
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
