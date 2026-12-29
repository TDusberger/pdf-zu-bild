// Schneller Wechsel zwischen PDFs: nie eine Fehlermeldung, immer die richtige Datei, und der Schwärzen-Zustand einer
// neuen Datei enthält nichts von der vorigen. Vorbild: tests/wechsel.test.mjs im Anonymitäts-Check.
// Jeder Ablauf läuft in einer eigenen Seite, alle nebeneinander. Alle Angaben in den PDFs sind erfunden.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { browserStarten, gruppe, TMP } from "./hilfen.mjs";
import { serverStarten } from "./vercel-server.mjs";

const NAMEN = ["Anton Kowalski", "Petra Lindner", "Jonas Feldhaus", "Rita Moll", "Konrad Ulmenhof"];
const nummer = (i) => `47110${String(i).padStart(2, "0")}`;
const seitenzahl = (i) => (i % 3) + 1;

/** Kleine PDF mit Textebene: Seite 1 mit Name und Fallnummer der Datei i, weitere Seiten nur mit Text. */
function pdfText(seiten) {
  const teile = [];
  const objekt = (s) => teile.push(s);
  const strom = (s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  objekt(""); objekt(""); // 1 Katalog, 2 Seitenbaum
  const schrift = objekt("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const kids = seiten.map((zeilen) => {
    const text = zeilen.map((z, k) => `1 0 0 1 60 ${780 - k * 24} Tm (${z}) Tj`).join(" ");
    const inhalt = objekt(strom(`BT /F1 12 Tf ${text} ET`));
    return objekt(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${schrift} 0 R >> >> /Contents ${inhalt} 0 R >>`);
  });
  teile[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  teile[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`;
  let pdf = "%PDF-1.7\n";
  const orte = teile.map((t, i) => { const o = pdf.length; pdf += `${i + 1} 0 obj\n${t}\nendobj\n`; return o; });
  const xref = pdf.length;
  pdf += `xref\n0 ${teile.length + 1}\n0000000000 65535 f \n${orte.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}` +
    `trailer\n<< /Size ${teile.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

function dateienAnlegen() {
  const ordner = join(TMP, "fixtures", "wechsel");
  mkdirSync(ordner, { recursive: true });
  const dateien = Array.from({ length: 30 }, (_, i) => {
    const seiten = [[`Datei ${i}`, `Patient: ${NAMEN[i % NAMEN.length]}`, `Fallnummer: ${nummer(i)}`]];
    for (let k = 2; k <= seitenzahl(i); k++) seiten.push([`Datei ${i}, Seite ${k}`, "Der Befund ist unauffaellig."]);
    const ziel = join(ordner, `${i}.pdf`);
    writeFileSync(ziel, pdfText(seiten), "latin1");
    return ziel;
  });
  const kaputt = join(ordner, "beschaedigt.pdf");
  writeFileSync(kaputt, "%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\nkein Ende", "latin1");
  // Langsam zu öffnen: groß und mit falschem Querverweis, pdf.js muss die ganze Datei nach Objekten durchsuchen
  const langsam = join(ordner, "langsam.pdf");
  const seiten = Array.from({ length: 400 }, (_, k) => [`Langsam, Seite ${k + 1}`]);
  const echt = pdfText(seiten).replace(/startxref\n\d+/, "startxref\n9");
  writeFileSync(langsam, echt.replace("%PDF-1.7\n", `%PDF-1.7\n${"% Fuelltext ohne Inhalt\n".repeat(1_200_000)}`), "latin1");
  return { dateien, kaputt, langsam };
}

export async function ausfuehren() {
  const g = gruppe("Schneller Wechsel zwischen PDFs");
  const { dateien, kaputt, langsam } = dateienAnlegen();
  const s = await serverStarten(), browser = await browserStarten();
  const ablaeufe = [];
  // Erst sammeln, dann höchstens fünf zugleich: Die anderen Testgruppen laufen nebenher
  const mitSeite = (was, ablauf) => ablaeufe.push(() => seite(was, ablauf));
  const seite = async (was, ablauf) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    ctx.setDefaultTimeout(30_000);
    const p = await ctx.newPage(), konsole = [];
    p.on("console", (m) => { if (m.type() === "error") konsole.push(m.text()); });
    p.on("pageerror", (e) => konsole.push(String(e)));
    try {
      await p.goto(s.url + "/");
      // Auch Fehlermeldungen festhalten, die nur kurz zu sehen sind
      await p.evaluate(() => {
        const m = document.getElementById("meldung");
        window.__fehler = [];
        new MutationObserver(() => { if (!m.hidden && m.classList.contains("fehler")) window.__fehler.push(m.firstChild?.textContent ?? ""); })
          .observe(m, { attributes: true, childList: true, characterData: true, subtree: true });
      });
      /** Eine Datei ist fertig geöffnet: Name und Seitenzahl stehen da, alle Vorschauen sind gezeichnet. */
      const fertig = () => p.waitForFunction(() => /– \d+ Seiten?$/.test(document.getElementById("dateiinfo").textContent)
        && [...document.querySelectorAll(".vorschau")].every((v) => v.querySelector("canvas")) && document.querySelectorAll(".sw-oeffnen").length > 0);
      const falsch = async (i) => {
        const x = await p.evaluate(() => ({ info: document.getElementById("dateiinfo").textContent, kacheln: document.querySelectorAll(".kachel").length }));
        const n = seitenzahl(i);
        return x.info === `${i}.pdf – ${n} Seite${n === 1 ? "" : "n"}` && x.kacheln === n ? "" : `${i}: ${x.info}, ${x.kacheln} Kacheln`;
      };
      const maengel = [...(await ablauf(p, fertig, falsch, ctx)), ...konsole];
      g.pruefe(was, !maengel.length, maengel.slice(0, 3).join("; "));
    } catch (e) {
      g.pruefe(was, false, e.message.split("\n")[0]);
    } finally {
      await ctx.close();
    }
  };
  const meldungen = (p) => p.evaluate(() => window.__fehler);
  /** Öffnet den Editor von Seite 1, wartet auf die Suche und liefert alle vorgeschlagenen Texte der Seite. */
  const vorschlaege = async (p) => {
    await p.locator(".sw-oeffnen").first().click();
    await p.waitForFunction(() => /im Dokument|Keine Personendaten/.test(document.querySelector(".sw-stand [role=status]")?.textContent ?? ""));
    const texte = await p.$$eval(".sw-stelle span", (l) => l.map((e) => e.textContent));
    await p.click(".sw-fertig");
    return texte;
  };
  /** Nur Angaben der Datei i, beide gefunden */
  const nurVon = (texte, i) => {
    const fremd = texte.filter((t) => !t.includes(nummer(i)) && !t.includes(NAMEN[i % NAMEN.length]) && !/^Datei/.test(t));
    return texte.includes(nummer(i)) && texte.includes(NAMEN[i % NAMEN.length]) && !fremd.length ? "" : `Vorschläge zu Datei ${i}: ${texte.join(" | ")}`;
  };
  /** Zustand der Hauptseite: keine Schwärzung, kein Stand, kein Dialog der vorigen Datei */
  const leer = async (p) => {
    const z = await p.evaluate(() => ({
      knoepfe: [...document.querySelectorAll(".sw-oeffnen")].map((k) => k.textContent),
      gesamt: document.querySelectorAll(".sw-gesamt").length, dialoge: document.querySelectorAll(".sw-dialog").length,
      offen: document.querySelectorAll(".sw-dialog[open]").length, typen: document.querySelectorAll(".sw-typ").length,
    }));
    return z.knoepfe.every((k) => k === "Schwärzen") && !z.gesamt && z.dialoge === 1 && !z.offen && !z.typen ? "" : `Rest der vorigen Datei: ${JSON.stringify(z)}`;
  };
  try {
    [
      ...[0, 100, 600].map((pause) => mitSeite(`30 PDFs, ${pause} ms nach dem Ergebnis die nächste: immer die richtige, nie eine Fehlermeldung`, async (p, fertig, falsch) => {
        const m = [];
        for (const [i, d] of dateien.entries()) {
          await p.setInputFiles("#dateiwahl", d);
          await fertig();
          m.push(await falsch(i));
          if (pause) await p.waitForTimeout(pause);
        }
        return [...m.filter(Boolean), ...(await meldungen(p))];
      })),
      // Ohne zu warten: Die vorige PDF wird noch geöffnet oder ihre Vorschauen gezeichnet
      ...[0, 20, 100, 600].map((pause) => mitSeite(`30 PDFs alle ${pause} ms, ohne auf das Ergebnis zu warten: die letzte, nie eine Fehlermeldung, Vorschläge nur aus ihr`, async (p, fertig, falsch) => {
        for (const d of dateien) { await p.setInputFiles("#dateiwahl", d); if (pause) await p.waitForTimeout(pause); }
        await fertig();
        return [await falsch(29), await leer(p), nurVon(await vorschlaege(p), 29), ...(await meldungen(p))].filter(Boolean);
      })),
      // Schneller als über Playwright: Die Seite selbst wählt die Dateien, mehrere sind zugleich im Öffnen
      ...[[0, false], [1, false], [5, false], [5, true], [40, true]].map(([pause, mitLangsam]) => mitSeite(`${mitLangsam ? "Langsame PDF, dann " : ""}30 PDFs in der Seite ${pause ? `alle ${pause} ms` : "im selben Augenblick"} gewählt: die letzte, nie eine Fehlermeldung`, async (p, fertig, falsch) => {
        if (mitLangsam) await p.setInputFiles("#dateiwahl", langsam);
        await p.evaluate(async ([liste, pause]) => {
          const wahl = document.getElementById("dateiwahl");
          for (const [i, bytes] of liste.entries()) {
            const dt = new DataTransfer();
            dt.items.add(new File([new Uint8Array(bytes)], `${i}.pdf`, { type: "application/pdf" }));
            wahl.files = dt.files;
            wahl.dispatchEvent(new Event("change"));
            if (pause) await new Promise((r) => setTimeout(r, pause));
          }
        }, [dateien.map((d) => [...readFileSync(d)]), pause]);
        await fertig();
        return [await falsch(29), await leer(p), ...(await meldungen(p))].filter(Boolean);
      })),
      mitSeite("Schwärzen-Zustand: nach Suche, Rechteck von Hand und Zurücknehmen enthält die nächste PDF nichts davon", async (p, fertig, falsch) => {
        await p.setInputFiles("#dateiwahl", dateien[4]);
        await fertig();
        const m = [nurVon(await vorschlaege(p), 4)];
        await p.locator(".sw-oeffnen").first().click();
        await p.click('[aria-label^="Rechteck einfügen"]');
        await p.locator(".sw-zeile", { hasText: nummer(4) }).getByText("Zurücknehmen").click();
        await p.click(".sw-fertig");
        const vorher = await p.textContent(".sw-gesamt");
        m.push(vorher?.startsWith("Seite 1 ist geschwärzt") ? "" : `Vorbereitung: ${vorher}`);
        await p.setInputFiles("#dateiwahl", dateien[5]);
        await fertig();
        m.push(await falsch(5), await leer(p));
        m.push(nurVon(await vorschlaege(p), 5));
        const zeilen = await p.$$eval(".sw-zeile", (l) => l.map((z) => z.textContent));
        await p.locator(".sw-oeffnen").first().click();
        const zeilen2 = await p.$$eval(".sw-zeile", (l) => l.map((z) => z.textContent));
        await p.click(".sw-fertig");
        m.push(!zeilen2.some((z) => /Von Hand|zurückgenommen/.test(z)) ? "" : `Rest im Editor: ${zeilen.concat(zeilen2).join(" | ")}`);
        return [...m.filter(Boolean), ...(await meldungen(p))];
      }),
      mitSeite("Schwärzen-Zustand: Wechsel während die Suche der vorigen PDF noch läuft – ihr Ergebnis landet nicht bei der neuen", async (p, fertig, falsch, ctx) => {
        let weiter;
        const halt = new Promise((r) => { weiter = r; });
        await ctx.route("**/erkennung/**", async (r) => { await halt; await r.continue(); });
        await p.setInputFiles("#dateiwahl", dateien[2]);
        await fertig();
        await p.locator(".sw-oeffnen").first().click(); // Suche startet und wartet auf die Wortlisten
        await p.waitForFunction(() => /gesucht/.test(document.querySelector(".sw-stand [role=status]").textContent));
        await p.setInputFiles("#dateiwahl", dateien[6]);
        await fertig();
        weiter();
        await p.waitForTimeout(1500); // die alte Suche hätte jetzt Zeit, etwas einzutragen
        const m = [await falsch(6), await leer(p), (await p.$("#meldung:not([hidden])")) && /Suche beendet/.test(await p.textContent("#meldung")) ? "Meldung der alten Suche" : ""];
        m.push(nurVon(await vorschlaege(p), 6));
        return [...m.filter(Boolean), ...(await meldungen(p))];
      }),
      mitSeite("Langsame PDF und gleich danach eine schnelle: Das späte Schließen der langsamen trifft die schnelle nicht", async (p, fertig, falsch) => {
        const vorher = Date.now();
        await p.setInputFiles("#dateiwahl", langsam);
        await p.evaluate((bytes) => {
          const wahl = document.getElementById("dateiwahl"), dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(bytes)], "9.pdf", { type: "application/pdf" }));
          wahl.files = dt.files;
          wahl.dispatchEvent(new Event("change"));
        }, [...readFileSync(dateien[9])]);
        await fertig();
        const bis = Date.now() - vorher;
        await p.waitForTimeout(4000); // bis die langsame sicher geöffnet (und wieder geschlossen) ist
        const m = [await falsch(9), await leer(p)];
        m.push(nurVon(await vorschlaege(p), 9)); // Suche liest alle Seiten über den Worker
        g.abschnitt(`Langsame PDF: die schnelle war nach ${bis} ms offen`);
        return [...m.filter(Boolean), ...(await meldungen(p))];
      }),
      mitSeite("Nach einer beschädigten PDF geht die nächste; ihre Fehlermeldung erscheint nicht bei einer späteren Datei", async (p, fertig, falsch) => {
        await p.setInputFiles("#dateiwahl", kaputt);
        await p.waitForFunction(() => window.__fehler.length > 0);
        const m = await meldungen(p);
        await p.setInputFiles("#dateiwahl", dateien[7]);
        await fertig();
        // Beschädigt und im selben Augenblick die nächste: Die Meldung zur beschädigten darf nicht bei der nächsten erscheinen
        await p.evaluate(([a, b]) => {
          window.__fehler = [];
          const wahl = document.getElementById("dateiwahl");
          for (const [name, bytes] of [["beschaedigt.pdf", a], ["8.pdf", b]]) {
            const dt = new DataTransfer();
            dt.items.add(new File([new Uint8Array(bytes)], name, { type: "application/pdf" }));
            wahl.files = dt.files;
            wahl.dispatchEvent(new Event("change"));
          }
        }, [[...readFileSync(kaputt)], [...readFileSync(dateien[8])]]);
        await fertig();
        await p.waitForTimeout(500);
        return [/konnte nicht geöffnet werden/.test(m[0] ?? "") ? "" : `keine Meldung zur beschädigten PDF: ${m.join()}`, await falsch(8),
          ...(await meldungen(p)).map((t) => `Meldung der alten Datei bei der neuen: ${t}`)].filter(Boolean);
      }),
    ];
    const warteschlange = [...ablaeufe];
    await Promise.all(Array.from({ length: 5 }, async () => { while (warteschlange.length) await warteschlange.shift()(); }));
  } finally {
    await browser.close();
    await s.schliessen();
  }
  return g;
}
