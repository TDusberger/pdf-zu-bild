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
