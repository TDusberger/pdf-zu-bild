// Der Teil von personendaten-erkennung, den pdf-zu-bild nutzt. vorschlaege.ts lädt dieses Modul nach, nicht das ganze
// Paket: Beim Nachladen des ganzen Pakets blieben alle Exporte im Build, auch ladeFachlexikon() mit den beiden
// Fachwortlisten aus Wikidata und Wiktionary (rund 490 kB), die pdf-zu-bild nicht braucht (ab 1.6.2 getrennt geladen).
export { erkenneStufe1, ladeWoerterbuecher } from "personendaten-erkennung";
