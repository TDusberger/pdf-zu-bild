// Zustand der Schwärzungen eines Dokuments. Rechtecke stehen in PDF-Seitenkoordinaten und sind damit
// unabhängig von Auflösung, Zoom und abgeschnittenen Rändern.
import type { Sicherheit } from "personendaten-erkennung";
import type { Rechteck } from "./text";
import type { Art } from "./texte";

export interface Vorschlag {
  typ: string;
  begruendung: string;
  /** Gleicher Schlüssel = dieselbe Person oder Angabe, über alle Seiten. */
  entitaet: string;
  text: string;
  /** Aus der Regel des Pakets; „unsicher“ wird markiert, aber wie alle anderen angenommen. */
  sicherheit: Sicherheit;
  /** Beginn im Seitentext; erkennt denselben Fund bei „Erneut suchen“ wieder. */
  stelle: number;
}
/** Ergebnis der Suche. Wird erst zum Eintrag, wenn der Editor der Seite geöffnet wird. */
export interface Fund { nr: number; rechtecke: Rechteck[]; vorschlag: Vorschlag }
/**
 * Tabelle, die nicht sicher gelesen werden konnte (zweifelhafteTabellen aus pdf-textaufbereitung): Namen darin können
 * fehlen. Muss vor dem Speichern und Kopieren ihrer Seite entschieden werden, auch wenn der Editor der Seite nie offen war.
 */
export interface Zweifel {
  id: number;
  nr: number;
  /** Stelle im Seitentext; erkennt denselben Block bei „Erneut suchen“ wieder */
  start: number;
  ende: number;
  /** Fläche des ganzen Blocks (ein Rechteck um alle Zeilen) */
  rechteck: Rechteck;
  entscheidung: "offen" | "geschwaerzt" | "gelassen";
}
export interface Eintrag {
  id: number;
  nr: number; // Seite
  rechtecke: Rechteck[]; // von Hand: eines; Vorschlag über Zeilenumbruch: mehrere
  /** true = wird geschwärzt. Zurückgenommene Vorschläge bleiben mit false erhalten. */
  aktiv: boolean;
  vorschlag?: Vorschlag;
  /** Schwärzung eines ganzen Blocks („Ganzen Block schwärzen“): id des Zweifels */
  block?: number;
}

let naechste = 1;
const kennung = (e: { nr: number; vorschlag: Vorschlag }) => `${e.nr}|${e.vorschlag.stelle}|${e.vorschlag.text}`;

export class Modell {
  eintraege: Eintrag[] = [];
  /** Funde der letzten Suche im ganzen Dokument, auch auf Seiten, deren Editor nie offen war. */
  funde: Fund[] = [];
  /** Zweifelhafte Tabellen der letzten Suche im ganzen Dokument, nach Seite und Stelle */
  zweifel: Zweifel[] = [];
  /** Art des Dokuments, mit der die Funde gesucht wurden (für die Bezeichnungen) */
  art: Art = "medizin";
  private geoeffnet = new Set<number>();
  /** Stand der Suche nach Personendaten in diesem Dokument */
  suche: "offen" | "laeuft" | "fertig" | "fehler" = "offen";
  fehler = "";
  ohneText = new Set<number>();
  mitFormular = new Set<number>();
  constructor(private geaendert: () => void) {}

  aufSeite(nr: number): Eintrag[] {
    return this.eintraege.filter((e) => e.nr === nr);
  }
  aktiveRechtecke(nr: number): { r: Rechteck; vorschlag: boolean }[] {
    return this.aufSeite(nr).filter((e) => e.aktiv).flatMap((e) => e.rechtecke.map((r) => ({ r, vorschlag: !!e.vorschlag })));
  }
  vorschlaege(): (Eintrag & { vorschlag: Vorschlag })[] {
    return this.eintraege.filter((e): e is Eintrag & { vorschlag: Vorschlag } => !!e.vorschlag);
  }
  gleiche(e: Eintrag): Eintrag[] {
    return this.eintraege.filter((x) => x.vorschlag && x.vorschlag.entitaet === e.vorschlag?.entitaet);
  }

  hinzufuegen(nr: number, r: Rechteck): Eintrag {
    const e: Eintrag = { id: naechste++, nr, rechtecke: [r], aktiv: true };
    this.eintraege.push(e);
    this.geaendert();
    return e;
  }
  /** Von Hand gezogene Rechtecke löschen, Vorschläge zurücknehmen. Ein gelöschter Block ist wieder unentschieden. */
  entfernen(liste: Eintrag[]): void {
    const weg = new Set(liste);
    for (const e of weg) e.aktiv = false;
    for (const z of this.zweifel) if ([...weg].some((e) => e.block === z.id)) z.entscheidung = "offen";
    this.eintraege = this.eintraege.filter((e) => e.vorschlag || !weg.has(e));
    this.geaendert();
  }
  setzen(liste: Eintrag[], aktiv: boolean): void {
    for (const e of liste) e.aktiv = aktiv;
    this.geaendert();
  }
  verschoben(): void {
    this.geaendert();
  }
  /** Der Editor der Seite wird gezeigt: Ab jetzt gelten ihre Vorschläge, zunächst alle angenommen. */
  oeffnen(nr: number): void {
    if (this.geoeffnet.has(nr)) return;
    this.geoeffnet.add(nr);
    this.uebernehmen();
  }
  /**
   * Block entscheiden. „geschwaerzt“ legt eine Schwärzung über die ganze Fläche an (verschieb- und löschbar wie eine von
   * Hand); „offen“ nimmt eine Entscheidung zurück.
   */
  entscheiden(z: Zweifel, entscheidung: Zweifel["entscheidung"]): void {
    this.eintraege = this.eintraege.filter((e) => e.block !== z.id);
    z.entscheidung = entscheidung;
    if (entscheidung === "geschwaerzt") this.eintraege.push({ id: naechste++, nr: z.nr, rechtecke: [{ ...z.rechteck }], aktiv: true, block: z.id });
    this.geaendert();
  }
  /** Noch nicht entschiedene Blöcke, auf Wunsch nur auf diesen Seiten */
  offeneZweifel(nrn?: number[]): Zweifel[] {
    return this.zweifel.filter((z) => z.entscheidung === "offen" && (!nrn || nrn.includes(z.nr)));
  }
  /** Neue Funde ersetzen die bisherigen, auf Seiten ohne geöffneten Editor wirken sie noch nicht. Gleiche Blöcke behalten ihre Entscheidung. */
  fundeSetzen(neu: Fund[], art: Art = "medizin", zweifel: Omit<Zweifel, "id" | "entscheidung">[] = []): void {
    const alt = new Map(this.zweifel.map((z) => [`${z.nr}|${z.start}|${z.ende}`, z]));
    this.zweifel = zweifel.map((z) => {
      const vorher = alt.get(`${z.nr}|${z.start}|${z.ende}`);
      return vorher ? { ...vorher, rechteck: z.rechteck } : { ...z, id: naechste++, entscheidung: "offen" as const };
    }).sort((a, b) => a.nr - b.nr || a.start - b.start);
    const bleiben = new Set(this.zweifel.map((z) => z.id));
    // Block nicht mehr gefunden: seine Schwärzung bleibt als Schwärzung von Hand
    for (const e of this.eintraege) if (e.block !== undefined && !bleiben.has(e.block)) delete e.block;
    this.funde = neu;
    this.art = art;
    this.suche = "fertig";
    this.uebernehmen();
  }
  /** Unsichere Funde im ganzen Dokument, nach Seite und Stelle */
  unsichere(): Fund[] {
    return this.funde.filter((f) => f.vorschlag.sicherheit === "unsicher").sort((a, b) => a.nr - b.nr || a.vorschlag.stelle - b.vorschlag.stelle);
  }
  /** Was „Unsichere prüfen“ der Reihe nach zeigt: unsichere Funde und offene Blöcke, nach Seite und Stelle */
  pruefliste(): ({ fund: Fund; zweifel?: undefined } | { zweifel: Zweifel; fund?: undefined })[] {
    const stelle = (x: { fund?: Fund; zweifel?: Zweifel }) => x.fund?.vorschlag.stelle ?? x.zweifel!.start;
    const nr = (x: { fund?: Fund; zweifel?: Zweifel }) => x.fund?.nr ?? x.zweifel!.nr;
    return [...this.unsichere().map((fund) => ({ fund })), ...this.offeneZweifel().map((zweifel) => ({ zweifel }))]
      .sort((a, b) => nr(a) - nr(b) || stelle(a) - stelle(b));
  }
  /** Eintrag zu einem Fund, sobald seine Seite geöffnet ist */
  eintragZu(f: Fund): (Eintrag & { vorschlag: Vorschlag }) | undefined {
    return this.vorschlaege().find((e) => kennung(e) === kennung(f));
  }
  /**
   * Gleiche Funde (Seite, Stelle, Text) behalten ihren Stand (zurückgenommen, verschoben), Rechtecke von Hand bleiben.
   * Typ, Begründung und Sicherheit kommen aus der neuen Suche: Mit anderer Art des Dokuments kann aus PATIENT PERSON werden.
   */
  private uebernehmen(): void {
    const alt = new Map(this.vorschlaege().map((e) => [kennung(e), e]));
    this.eintraege = [
      ...this.eintraege.filter((e) => !e.vorschlag),
      ...this.funde.filter((n) => this.geoeffnet.has(n.nr)).map((n) => {
        const e = alt.get(kennung(n));
        if (!e) return { ...n, rechtecke: [...n.rechtecke], id: naechste++, aktiv: true };
        alt.delete(kennung(n)); // jeder bisherige Eintrag höchstens einmal
        e.vorschlag = n.vorschlag;
        return e;
      }),
    ];
    this.geaendert();
  }
}
