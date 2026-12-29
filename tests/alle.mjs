// Führt alle automatisierten Tests aus: `npm test` (baut vorher dist-web/ über `pretest`).
// Alle Tests laufen headless in Microsoft Edge (Playwright, channel 'msedge');
// native Datei-/Ordnerdialoge sind durch Attrappen ersetzt.
//
// Die Gruppen sind unabhängig (eigener Server, eigener Browser) und laufen nebeneinander in eigenen Prozessen.
// Eine Gruppe allein: node tests/alle.mjs schwaerzen
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROJEKT, TMP } from "./hilfen.mjs";

const GRUPPEN = ["web", "feinheiten", "schwaerzen", "wechsel"];
const ERGEBNIS = "@@ERGEBNIS@@";
const [einzeln, kind] = process.argv.slice(2);

if (!existsSync(join(PROJEKT, "dist-web", "index.html"))) {
  console.error("✗ dist-web fehlt – bitte zuerst „npm run build“ ausführen.");
  process.exit(1);
}

if (einzeln) {
  if (!GRUPPEN.includes(einzeln)) throw new Error(`Unbekannte Gruppe „${einzeln}“ (vorhanden: ${GRUPPEN.join(", ")})`);
  const { titel, ok, nok, fehlschlaege } = await (await import(`./${einzeln}.test.mjs`)).ausfuehren();
  if (kind) console.log(ERGEBNIS + JSON.stringify({ titel, ok, nok, fehlschlaege }));
  else console.log(`${nok ? "✗" : "✓"} ${titel}: ${ok} bestanden, ${nok} fehlgeschlagen${fehlschlaege.map((f) => `\n     – ${f}`).join("")}`);
  // Ausgabe erst ganz schreiben (Rohr zum Elternprozess), dann beenden
  process.stdout.write("", () => process.exit(nok ? 1 : 0));
} else {
  rmSync(TMP, { recursive: true, force: true }); // frische Testdaten
  const start = Date.now();
  const ergebnisse = await Promise.all(GRUPPEN.map((name) => new Promise((fertig) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), name, "kind"], { stdio: ["ignore", "pipe", "pipe"] });
    let aus = "";
    for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (t) => (aus += t));
    p.on("close", (code) => {
      const [text, json] = aus.split(ERGEBNIS);
      console.log(text.trimEnd());
      // Abgestürzte Gruppe zählt als Fehlschlag
      fertig(json ? JSON.parse(json.split("\n")[0]) : { titel: name, ok: 0, nok: 1, fehlschlaege: [`Gruppe abgebrochen (Exit-Code ${code}), siehe Ausgabe oben`] });
    });
  })));

  console.log("\n================ Zusammenfassung ================");
  let ok = 0, nok = 0;
  for (const g of ergebnisse) {
    ok += g.ok; nok += g.nok;
    console.log(`${g.nok ? "✗" : "✓"} ${g.titel}: ${g.ok} bestanden, ${g.nok} fehlgeschlagen`);
    for (const f of g.fehlschlaege) console.log(`     – ${f}`);
  }
  console.log(`Gesamt: ${ok} bestanden, ${nok} fehlgeschlagen (${Math.round((Date.now() - start) / 1000)} s)`);
  process.exit(nok ? 1 : 0);
}
