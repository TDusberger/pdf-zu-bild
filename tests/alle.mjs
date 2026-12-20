// Führt alle automatisierten Tests aus: `npm test` (baut vorher dist-web/ über `pretest`).
// Alle Tests laufen headless in Microsoft Edge (Playwright, channel 'msedge');
// native Datei-/Ordnerdialoge sind durch Attrappen ersetzt.
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { TMP } from "./hilfen.mjs";
import * as web from "./web.test.mjs";
import * as feinheiten from "./feinheiten.test.mjs";

if (!existsSync(join(web.WEB, "index.html"))) {
  console.error(`✗ ${web.WEB} fehlt – bitte zuerst „npm run build“ ausführen.`);
  process.exit(1);
}
rmSync(TMP, { recursive: true, force: true }); // frische Testdaten

const start = Date.now();
const ergebnisse = [];
for (const modul of [web, feinheiten]) ergebnisse.push(await modul.ausfuehren());

console.log("\n================ Zusammenfassung ================");
let ok = 0, nok = 0;
for (const g of ergebnisse) {
  ok += g.ok; nok += g.nok;
  console.log(`${g.nok ? "✗" : "✓"} ${g.titel}: ${g.ok} bestanden, ${g.nok} fehlgeschlagen`);
  for (const f of g.fehlschlaege) console.log(`     – ${f}`);
}
console.log(`Gesamt: ${ok} bestanden, ${nok} fehlgeschlagen (${Math.round((Date.now() - start) / 1000)} s)`);
process.exit(nok ? 1 : 0);
