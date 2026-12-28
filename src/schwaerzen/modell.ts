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
export interface Eintrag {
  id: number;
  nr: number; // Seite
  rechtecke: Rechteck[]; // von Hand: eines; Vorschlag über Zeilenumbruch: mehrere
  /** true = wird geschwärzt. Zurückgenommene Vorschläge bleiben mit false erhalten. */
  aktiv: boolean;
  vorschlag?: Vorschlag;
}

let naechste = 1;
const kennung = (e: { nr: number; vorschlag: Vorschlag }) => `${e.nr}|${e.vorschlag.stelle}|${e.vorschlag.text}`;

export class Modell {
  eintraege: Eintrag[] = [];
  /** Funde der letzten Suche im ganzen Dokument, auch auf Seiten, deren Editor nie offen war. */
  funde: Fund[] = [];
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
  /** Von Hand gezogene Rechtecke löschen, Vorschläge zurücknehmen. */
  entfernen(liste: Eintrag[]): void {
    const weg = new Set(liste);
    for (const e of weg) e.aktiv = false;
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
  /** Neue Funde ersetzen die bisherigen, auf Seiten ohne geöffneten Editor wirken sie noch nicht. */
  fundeSetzen(neu: Fund[], art: Art = "medizin"): void {
    this.funde = neu;
    this.art = art;
    this.suche = "fertig";
    this.uebernehmen();
  }
  /** Unsichere Funde im ganzen Dokument, nach Seite und Stelle */
  unsichere(): Fund[] {
    return this.funde.filter((f) => f.vorschlag.sicherheit === "unsicher").sort((a, b) => a.nr - b.nr || a.vorschlag.stelle - b.vorschlag.stelle);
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
