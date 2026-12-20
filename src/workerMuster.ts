// Genutzt von scripts/check-build-web.mjs: Der Worker muss unverändert als Modul mit genau einer
// Export-Anweisung ausgeliefert werden.
// Beschreibt die Export-Anweisung am Ende von pdfjs-dist/build/pdf.worker.min.mjs
// (Stand pdfjs-dist 6.5.438). Ändert pdf.js diese Struktur, schlagen Build und Laufzeit fehl.

/** Findet alle Vorkommen der Export-Anweisung (für Zählungen). */
export const EXPORT_MUSTER_GLOBAL = /export\s*\{\s*WorkerMessageHandler\s*\}\s*;?/g;

/** Die Export-Anweisung als letzte Anweisung des Worker-Quelltexts. */
export const EXPORT_MUSTER_ENDE = /export\s*\{\s*WorkerMessageHandler\s*\}\s*;?\s*$/;

export function anzahlExporte(quelltext: string): number {
  return quelltext.match(EXPORT_MUSTER_GLOBAL)?.length ?? 0;
}
