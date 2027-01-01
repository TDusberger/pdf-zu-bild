// Quellen der Wortlisten, die pdf-zu-bild wirklich ausliefert (Anzeige „Lizenzen“ in src/lizenzen.ts und Build-Prüfung
// in scripts/check-build-web.mjs). Die Fachwortlisten aus Wikidata und Wiktionary lädt nur ladeFachlexikon(); pdf-zu-bild
// ruft es nicht auf (src/schwaerzen/erkennung.ts), sie sind deshalb nicht im Build und nicht in der Anzeige.
import { QUELLEN } from "personendaten-erkennung/quellen";

/** Wortlisten aus personendaten-erkennung, die nur ladeFachlexikon() lädt (Dateinamen wie in QUELLEN[].dateien). */
export const NICHT_AUSGELIEFERT = ["fachwoerter-wikidata.ts", "fachwoerter-wiktionary.ts"];

/** Quellen, von denen mindestens eine Liste ausgeliefert wird. */
export const AUSGELIEFERTE_QUELLEN = QUELLEN.filter((q) => !q.dateien?.length || q.dateien.some((d) => !NICHT_AUSGELIEFERT.includes(d)));
/** Quellen, deren Listen alle nicht ausgeliefert werden. */
export const WEGGELASSENE_QUELLEN = QUELLEN.filter((q) => !AUSGELIEFERTE_QUELLEN.includes(q));
