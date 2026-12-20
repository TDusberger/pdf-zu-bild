// Sperrliste für Begriffe, die in diesem öffentlichen Projekt nicht vorkommen sollen (Namen interner
// Systeme, Einrichtungen und Orte aus der Zeit vor der Veröffentlichung). Damit die Begriffe selbst hier
// nicht im Klartext stehen, enthält die Liste nur SHA-256-Prüfsummen der kleingeschriebenen Wörter.
//
// Geprüft wird wortweise: Der Text wird in Wörter aus Buchstaben und Ziffern zerlegt (Bindestriche,
// Backslashes usw. trennen), jedes Wort kleingeschrieben und mit der Liste verglichen. Wortteile wie
// „summary“ schlagen daher nicht an.
//
// Genutzt von scripts/check-build-web.mjs (Build-Ausgabe und Quelltexte) und tests/web.test.mjs.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const GESPERRT = new Set([
  "ff99735c75304420bba18fcc5d56c3e6466ff204f9d67c6bc593435c687100f3",
  "7a9c94a8c201bcc22857e49fae92628458cbe2648ab0d3d747d7ed656ca20eb2",
  "da7e60dc25f73b248d7d8a81da4548bb90c313eec054b1965f82090820de1762",
  "d09cdab94ddc893bf0027fef717b72d1e62394195dd367db2725b0678649e47f",
  "108fc10073459a7658a084c12eb00273c03cd4909e515d86c87e592912bcab29",
  "088282c5a834543d60d8635aa16113a8f647a2a52b753d3a4f1d24a8c94f6918",
  "552dce9b46234fd85f680e980a0fe5c05c6e26458811abd6b9ba4d22fa97f82e",
]);

const pruefsumme = (wort) => createHash("sha256").update(wort).digest("hex");

/** Anzahl der gesperrten Wörter im Text (0 = in Ordnung). Die Wörter selbst werden nicht zurückgegeben. */
export function interneBegriffeZaehlen(text) {
  let n = 0;
  const gesehen = new Map();
  for (const wort of text.match(/[\p{L}\p{N}]+/gu) ?? []) {
    const klein = wort.toLowerCase();
    let treffer = gesehen.get(klein);
    if (treffer === undefined) gesehen.set(klein, (treffer = GESPERRT.has(pruefsumme(klein))));
    if (treffer) n++;
  }
  return n;
}

/** Textdateien, die geprüft werden (Endungen). */
export const TEXTDATEI = /\.(html|js|mjs|cjs|ts|css|json|webmanifest|svg|txt|md)$|(^|[\\/])\.(htaccess|gitignore)$/;

/** Ordner, die bei der Quelltext-Prüfung übersprungen werden. */
const AUSGENOMMEN = new Set(["node_modules", ".git", "dist", "dist-web", ".tmp"]);

/**
 * Durchsucht alle Textdateien unter `wurzel` (ohne node_modules, .git, dist, dist-web, tests/.tmp)
 * und liefert die relativen Pfade der Dateien mit gesperrten Wörtern samt Anzahl.
 */
export function quelltexteDurchsuchen(wurzel) {
  const funde = [];
  (function sammeln(ordner) {
    for (const e of readdirSync(ordner, { withFileTypes: true })) {
      const p = join(ordner, e.name);
      if (e.isDirectory()) {
        if (!AUSGENOMMEN.has(e.name)) sammeln(p);
      } else if (TEXTDATEI.test(e.name)) {
        const n = interneBegriffeZaehlen(readFileSync(p, "utf8"));
        if (n) funde.push(`${relative(wurzel, p).replaceAll("\\", "/")} (${n}×)`);
      }
    }
  })(wurzel);
  return funde;
}
