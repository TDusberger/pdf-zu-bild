// Texte des Programmteils „Schwärzen“. Bewusst nicht in src/texte.ts: Dieser Teil wird erst mit der ersten
// PDF geladen, die Startdateien sollen nicht wachsen.
import type { ErsetzTyp, Sicherheit } from "personendaten-erkennung";

/** Art des Dokuments, wirkt auf die Erkennung (Option kontext von personendaten-erkennung ab 1.4.0). */
export type Art = "medizin" | "allgemein";

/** Anzeigenamen der Typen aus personendaten-erkennung (ERSETZ_TYPEN), wie im Anonymitäts-Check (src/texte.ts, ARTEN).
 *  Bringt das Paket einen neuen Typ, scheitert tsc hier.
 *  Seit 1.3.0: VORGANGSNUMMER umfasst auch Rechnungs-, Kunden-, Vertrags-, Bestell-, Matrikel- und Mitgliedsnummern
 *  (die genaue Art nennt die Begründung des Vorschlags); KONTONUMMER sind alte Kontonummern und Bankleitzahlen. */
const TYPEN: Record<ErsetzTyp, string> = {
  PATIENT: "Person (Patient, Betroffene)", ANGEHOERIGER: "Person (Angehörige)", ARZT: "Person (ärztlicher Dienst)", PFLEGE: "Person (Pflege)",
  PERSONAL: "Person (weiteres Personal)", PERSON: "Person (andere)", GEBURTSDATUM: "Geburtsdatum", DATUM: "Datum", ALTER: "Alter ab 90", FALLNUMMER: "Fallnummer",
  PATIENTENNUMMER: "Patientennummer", AUFTRAGSNUMMER: "Auftrags- oder Labornummer", KVNR: "Versichertennummer", ARZTNUMMER: "Arztnummer",
  RVNR: "Rentenversicherungsnummer", PERSONALNUMMER: "Personalnummer", VORGANGSNUMMER: "Vorgangs-, Kunden- oder Rechnungsnummer", STEUER_ID: "Steuer-ID",
  AUSWEISNUMMER: "Ausweisnummer", KENNZEICHEN: "Kfz-Kennzeichen", KRANKENKASSE: "Krankenkasse", ADRESSE: "Straße, Postfach", PLZ: "Postleitzahl",
  ORT: "Ort", EINRICHTUNG: "Einrichtung", TELEFON: "Telefon", EMAIL: "E-Mail", IBAN: "IBAN", KONTONUMMER: "Kontonummer oder BLZ", KREDITKARTE: "Kreditkarte",
  BENUTZERNAME: "Benutzername", PASSWORT: "Passwort", SCHLUESSEL: "Zugangsschlüssel", IP_ADRESSE: "IP-Adresse", RECHNERNAME: "Rechnername",
  STATION: "Station", ZIMMER: "Zimmer", BERUF: "Beruf", ARBEITGEBER: "Arbeitgeber", PERSONENMERKMAL: "Persönliches Merkmal",
};
/** In allgemeinen Dokumenten sind die meisten Personen PERSON: Dort heißt der Typ nur „Person“. */
export const typName = (typ: string, art: Art = "medizin"): string => (art === "allgemein" && typ === "PERSON" ? "Person" : TYPEN[typ as ErsetzTyp] ?? typ);

export const ART_TITEL = "Art des Dokuments";
export const ARTEN: [Art, string][] = [["medizin", "Medizinisch (Vorgabe)"], ["allgemein", "Allgemein"]];
export const ART_HINWEIS = "„Allgemein“ für Miet-, Schul-, Kunden- und Rechtssachen: Personen heißen dann „Person“. Eine Änderung sucht neu, " +
  "Ihre Entscheidungen bleiben.";
/** Sicherheit eines Vorschlags im Klartext (Tooltip und Vorlesen) */
export const SICHERHEIT: Record<Sicherheit, string> = { sicher: "sicher", wahrscheinlich: "wahrscheinlich", unsicher: "unsicher" };
/**
 * Stufe aus der Erkennung → Stufe in pdf-zu-bild. Nur „sicher“ und „wahrscheinlich“ gelten als sicherer; jede andere,
 * auch eine künftige Stufe des Pakets (seit 1.6.1 etwa die Regel passwort-kontext:unbestaetigt), wird wie „unsicher“
 * behandelt: vorausgewählt und gelb markiert, nie weggelassen.
 */
export const sicherheitVon = (s: string | undefined): Sicherheit => (s === "sicher" || s === "wahrscheinlich" ? s : "unsicher");

/** Tabellen, die nicht sicher gelesen werden konnten (zweifelhafteTabellen aus pdf-textaufbereitung), Deutsch und Englisch. */
const ZWEIFEL_TEXTE = {
  de: {
    warnung: "Diese Tabelle konnte nicht sicher gelesen werden. Namen darin können fehlen. Bitte prüfen.",
    titel: (nr: number, n: number) => (n > 1 ? `Tabelle ${nr} von ${n}` : "Tabelle"),
    schwaerzen: "Ganzen Block schwärzen",
    lassen: "Geprüft, so lassen",
    geschwaerzt: "Ganz geschwärzt.",
    gelassen: "Geprüft, bleibt so.",
    aendern: "Entscheidung ändern",
    eintrag: "Tabelle, ganz geschwärzt",
    kachel: "Tabelle noch nicht geprüft – Speichern und Kopieren gehen erst nach der Entscheidung im Editor.",
    pruefen: (n: number) => `Unsichere prüfen (${n})`,
    pruefenName: (n: number) => `Unsichere Vorschläge und ungeprüfte Tabellen der Reihe nach prüfen, ${n} im Dokument`,
    gesperrt: (seiten: string, n: number) =>
      `Noch nicht möglich: ${n === 1 ? "Eine Tabelle" : `${n} Tabellen`} auf ${seiten} ${n === 1 ? "ist" : "sind"} nicht geprüft. ` +
      "Bitte „Ganzen Block schwärzen“ oder „Geprüft, so lassen“ wählen.",
  },
  en: {
    warnung: "This table could not be read reliably. Names in it may be missing. Please check.",
    titel: (nr: number, n: number) => (n > 1 ? `Table ${nr} of ${n}` : "Table"),
    schwaerzen: "Black out whole block",
    lassen: "Checked, leave as is",
    geschwaerzt: "Blacked out completely.",
    gelassen: "Checked, left as is.",
    aendern: "Change decision",
    eintrag: "Table, blacked out completely",
    kachel: "Table not checked yet – saving and copying are possible after you decide in the editor.",
    pruefen: (n: number) => `Check uncertain (${n})`,
    pruefenName: (n: number) => `Check uncertain suggestions and unchecked tables one by one, ${n} in the document`,
    gesperrt: (seiten: string, n: number) =>
      `Not possible yet: ${n === 1 ? "one table" : `${n} tables`} on ${seiten} ${n === 1 ? "has" : "have"} not been checked. ` +
      "Please choose “Black out whole block” or “Checked, leave as is”.",
  },
};
/** Sprache der Seite (pdf-zu-bild ist deutsch; die englische Fassung greift, wenn die Seite als englisch ausgezeichnet ist). */
export const zweifelTexte = () => ZWEIFEL_TEXTE[document.documentElement.lang.toLowerCase().startsWith("en") ? "en" : "de"];
/** „Seite 3“ bzw. „page 3“, „Seiten 1 und 3“ bzw. „pages 1 and 3“ */
export const seitenKurz = (nrn: number[]): string => {
  const en = zweifelTexte() === ZWEIFEL_TEXTE.en, und = en ? " and " : " und ";
  const liste = nrn.length > 1 ? `${nrn.slice(0, -1).join(", ")}${und}${nrn.at(-1)}` : String(nrn[0]);
  return `${en ? (nrn.length > 1 ? "pages" : "page") : nrn.length > 1 ? "Seiten" : "Seite"} ${liste}`;
};
export const unsicherZahl = (n: number): string => (n ? `, davon ${n} unsicher` : "");

export const OHNE_TEXT = "Keine Textebene – nur Schwärzen von Hand möglich";
export const MIT_FORMULAR = "Formularfelder und Textanmerkungen werden nicht durchsucht – bitte von Hand schwärzen";
export const SUCHE_LAEUFT = "Personendaten werden gesucht … Kopieren und Speichern gehen gleich wieder.";
export const ERKLAERUNG =
  "Vorschläge gelten erst auf den Seiten, die Sie hier geöffnet haben. Die Suche läuft nur auf diesem Gerät und ohne Gewähr: Vorschläge sind unvollständig, bitte jede Seite prüfen. Text in Bildern, " +
  "Stempel und Handschrift werden nicht erkannt. Der Name der PDF-Datei steht auch im Namen der gespeicherten Bilder. " +
  "Beim ersten Mal werden Wortlisten geladen (rund 0,8 MB).";
export const LADEFEHLER =
  "Die Wortlisten konnten nicht geladen werden. Für den ersten Gebrauch ist eine Internetverbindung nötig. Bitte die Verbindung prüfen " +
  "und „Erneut suchen“ wählen. Schwärzen von Hand geht weiterhin.";

const zahlwort = (n: number, eins: string, viele: string): string => `${n} ${n === 1 ? eins : viele}`;

export const kachelKnopf = (n: number): string => (n ? `${zahlwort(n, "Schwärzung", "Schwärzungen")} – bearbeiten` : "Schwärzen");

/** „1, 3 und 4“; drei und mehr Seiten hintereinander als „1 bis 5“ (lange Dokumente). */
function seitenliste(nrn: number[]): string {
  const teile: string[] = [];
  for (let i = 0; i < nrn.length; i++) {
    let j = i;
    while (nrn[j + 1] === nrn[j] + 1) j++;
    if (j - i >= 2) {
      teile.push(`${nrn[i]} bis ${nrn[j]}`);
      i = j;
    } else teile.push(String(nrn[i]));
  }
  const letzte = teile.pop()!;
  return `${nrn.length === 1 ? "Seite" : "Seiten"} ${teile.length ? `${teile.join(", ")} und ` : ""}${letzte}`;
}
/** „Seite 2 ist geschwärzt, Seiten 1, 3 und 4 nicht“ */
function gemischt(mit: number[], ohne: number[], stellen = ""): string {
  return `${seitenliste(mit)} ${mit.length === 1 ? "ist" : "sind"} geschwärzt${stellen}, ${seitenliste(ohne)} nicht`;
}
export const frage = (mit: number[], ohne: number[]): string => `${gemischt(mit, ohne)}. Trotzdem fortfahren?`;

/** Stand für das ganze Dokument, dauerhaft über den Seiten. mit/ohne = Seiten mit und ohne geltende Schwärzung. */
export function gesamtstand(mit: number[], ohne: number[], stellen: number, funde: number, fehler: boolean): string {
  const vorweg = fehler ? "Die Suche nach Personendaten ist fehlgeschlagen. " : "";
  const einzig = mit.length + ohne.length === 1;
  if (mit.length) {
    const menge = ` (${zahlwort(stellen, "Stelle", "Stellen")})`;
    const satz = ohne.length ? gemischt(mit, ohne, menge) : `${einzig ? "Die Seite ist" : `Alle ${mit.length} Seiten sind`} geschwärzt${menge}`;
    return `${vorweg}${satz}. Beim Kopieren und Speichern werden die Schwärzungen übernommen. Bitte jede Seite prüfen.`;
  }
  // „Keine gefunden“ wäre falsch, wenn die Suche scheiterte oder Funde nicht (mehr) gelten
  if (fehler || funde) return `${vorweg}${einzig ? "Die Seite ist nicht" : "Keine Seite ist"} geschwärzt. Bitte jede Seite prüfen.`;
  return "Keine Personendaten gefunden – bitte trotzdem jede Seite prüfen.";
}
