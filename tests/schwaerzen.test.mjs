// Schwärzen (src/schwaerzen/): von Hand, Vorschläge aus personendaten-erkennung, Einbrennen in die PNG-Pixel,
// Bedienung, Nachladen und Service Worker. Test-PDFs mit erfundenen Angaben: tests/schwaerzen-pdf.mjs.
// Die Abschnitte sind unabhängig (eigene Browser-Kontexte) und laufen nebeneinander.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { getDocument, OPS as PDFJS_OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { browserStarten, gruppe, PROJEKT, TMP } from "./hilfen.mjs";
import { dunkel, durchgesickert, gleich, nurSchwarz, pngLesen, schwarz, zugeschnitten } from "./png.mjs";
import { ANGABEN, ARZTBRIEF_FREI, druckPdfs, ENGE_SEITEN, FREI_150, SEHR_ENGE_SEITEN, LEERE_ARTEN, MIETE, NEU_150, PASSWORT, engeTabelle, handPdf, leereTabelle, TABELLE, TABELLE_ZUSATZ } from "./schwaerzen-pdf.mjs";
import { bedienungsMaengel } from "./schwaerzen-maengel.mjs";
import { serverStarten } from "./vercel-server.mjs";

const RAND = (dpi) => Math.max(1, Math.round(dpi / 25.4)); // ca. 1 mm, wie main.ts

export async function ausfuehren() {
  const g = gruppe("Schwärzen: von Hand, Vorschläge, Einbrennen, Bedienung, Nachladen");
  const server = await serverStarten();
  const browser = await browserStarten();
  const pdf = await druckPdfs(browser);
  const hand = { voll: handPdf(false), nur: handPdf(true) };
  const befunde = { fremd: [], fehler: [] };

  async function kontext(opt = {}, schema = "hell", in_ = browser) {
    const ctx = await in_.newContext({ acceptDownloads: true, reducedMotion: "reduce", viewport: { width: 1280, height: 900 }, serviceWorkers: "block", ...opt });
    ctx.setDefaultTimeout(15000);
    ctx.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(server.url)) befunde.fremd.push(u); });
    await ctx.addInitScript(() => {
      delete window.showDirectoryPicker; // „Alle Seiten speichern“ über Einzel-Downloads
      document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP-Verstoß: ${e.violatedDirective} ${e.blockedURI}`));
    });
    const p = await ctx.newPage();
    const fehler = [];
    p.on("console", (m) => { if (m.type() === "error") fehler.push(m.text()); });
    p.on("pageerror", (e) => fehler.push(e.message));
    await p.goto(server.url + "/");
    const zu = async (erwartet = false) => { if (!erwartet) befunde.fehler.push(...fehler); await ctx.close(); };
    return { ctx, p, zu };
  }
  const laden = async (p, datei, seiten) => {
    await p.setInputFiles("#dateiwahl", datei);
    await p.waitForFunction((n) => document.querySelectorAll(".vorschau canvas").length === n && document.querySelectorAll(".sw-oeffnen").length === n, seiten);
  };
  const frei = (p) => p.waitForFunction(() => document.body.style.cursor === "");
  const stand = (p) => p.textContent(".sw-stand [role=status]");
  const knoepfe = (p) => p.$$eval(".sw-oeffnen", (l) => l.map((k) => k.textContent));
  const gesamt = (p) => p.$$eval(".sw-gesamt", (l) => l.map((e) => e.textContent).join(" || "));
  const UEBERNAHME = "Beim Kopieren und Speichern werden die Schwärzungen übernommen. Bitte jede Seite prüfen.";
  /** Erstes Öffnen des Editors startet die Suche; danach offen lassen oder schließen. */
  const vorschlagen = async (p, offen = false) => {
    await oeffnen(p, 1);
    await p.waitForFunction(() => /im Dokument|Keine Personendaten/.test(document.querySelector(".sw-stand [role=status]").textContent));
    await frei(p);
    if (!offen) await p.click(".sw-fertig");
  };
  /** Vorschläge gelten erst auf Seiten, deren Editor offen war. */
  const bearbeiten = async (p, ...nrn) => { for (const nr of nrn) { await oeffnen(p, nr); await p.click(".sw-fertig"); } };
  const einstellen = (p, dpi, zuschneiden) => p.evaluate(([dpi, z]) => {
    const d = document.getElementById("dpi"), h = document.getElementById("zuschneiden");
    d.value = dpi; h.checked = z;
    for (const e of [d, h]) e.dispatchEvent(new Event("change"));
  }, [String(dpi), zuschneiden]);
  const herunterladen = async (p, klick) => {
    await frei(p);
    const [dl] = await Promise.all([p.waitForEvent("download"), klick()]);
    return pngLesen(readFileSync(await dl.path()));
  };
  const rohSpeichern = async (p) => {
    const [dl] = await Promise.all([p.waitForEvent("download"), p.locator(".kachel").first().getByText("Als PNG speichern").click()]);
    return readFileSync(await dl.path());
  };
  const speichern = (p, nr) => herunterladen(p, () => p.locator(".kachel").nth(nr - 1).getByText("Als PNG speichern").click());
  const oeffnen = async (p, nr = 1) => {
    await p.locator(".sw-oeffnen").nth(nr - 1).click();
    await p.waitForSelector(".sw-blatt canvas");
  };
  /** Rechtecke im Editor als Anteile der Seite (0…1) */
  const kaesten = (p) => p.evaluate(() => {
    const b = document.querySelector(".sw-blatt").getBoundingClientRect();
    return [...document.querySelectorAll(".sw-rechteck")].map((d) => {
      const r = d.getBoundingClientRect();
      return { x1: (r.left - b.left) / b.width, y1: (r.top - b.top) / b.height, x2: (r.right - b.left) / b.width, y2: (r.bottom - b.top) / b.height };
    });
  });
  const zahl = (p) => p.$$eval(".sw-oeffnen", (l) => l.map((k) => Number(/\d+/.exec(k.textContent)?.[0] ?? 0)));

  // ---------- Vorschläge gegen Textkoordinaten und Pixel ----------
  async function druck() {
    const [a, b] = await Promise.all([kontext(), kontext()]);
    const p = a.p;
    await Promise.all([laden(p, pdf.voll, 3), laden(b.p, pdf.nur, 3)]);
    await einstellen(p, 100, false);
    const original = await speichern(p, 1);
    await vorschlagen(p);
    await bearbeiten(p, 2);
    const texte = await p.$$eval(".sw-angabe span", (l) => l.flatMap((e) => e.textContent.split(" / ")));
    const fehlt = ANGABEN.filter((t) => !texte.includes(t));
    g.pruefe(`Alle ${ANGABEN.length} erfundenen Angaben vorgeschlagen (Formularzeilen mit Lücke, Name über Zeilenumbruch)`, !fehlt.length, fehlt.join(", "));
    g.pruefe("Gleiche Person auf Seite 1 und 2 ist eine Angabe", (await p.locator(".sw-angabe", { hasText: "Brandstätter" }).textContent()).includes("Seiten 1, 2"));

    // Maßstab: ein PDF, in dessen Textebene nur die Angaben stehen, unabhängig mit pdf.js in Node gelesen
    const doc = await getDocument({ data: new Uint8Array(readFileSync(pdf.text)), verbosity: 0 }).promise;
    for (const nr of [1, 2]) {
      const seite = await doc.getPage(nr), [, , bw, bh] = seite.view;
      const woerter = (await seite.getTextContent()).items.filter((i) => i.str.trim());
      await oeffnen(p, nr);
      const k = await kaesten(p);
      await p.click(".sw-fertig");
      const offen = woerter.filter((i) => {
        const [, , , d, x, y] = i.transform;
        // „Lindenweg 12, 34117 Kassel“ ist hier ein Element ohne das Komma: Lücken bis zu Komma + Leerzeichen sind erlaubt
        let bis = x + 0.2;
        const zeile = k.filter((r) => (1 - r.y2) * bh <= y - 0.2 * d && (1 - r.y1) * bh >= y + 0.75 * d).sort((a, b) => a.x1 - b.x1);
        zeile.forEach((r, n) => { if (r.x1 * bw <= bis + (n ? 0.6 * d : 0)) bis = Math.max(bis, r.x2 * bw); });
        return bis < x + i.width - 0.2;
      });
      g.pruefe(`Seite ${nr}: Rechtecke decken alle ${woerter.length} Textstücke nach ihren Textkoordinaten ab`, woerter.length > 0 && !offen.length, offen.map((i) => i.str).join(" | "));
      g.pruefe(`Seite ${nr}: je Zeile ein eigenes Rechteck (keines höher als eine Zeile)`, k.every((r) => (r.y2 - r.y1) * bh < 18));
    }

    for (const dpi of [100, 200]) {
      await Promise.all([einstellen(p, dpi, false), einstellen(b.p, dpi, false)]);
      let ganz;
      for (const nr of [1, 2]) {
        const [bild, nur] = await Promise.all([speichern(p, nr), speichern(b.p, nr)]);
        const d = durchgesickert(bild, nur);
        g.pruefe(`PNG ${dpi} dpi, Seite ${nr}: alle ${d.tinte} Tintenpixel der Angaben sind reines Schwarz`, d.gleichGross && d.tinte > 100 && d.offen === 0, JSON.stringify(d));
        if (nr === 1) ganz = bild;
        if (nr === 1 && dpi === 100) {
          let uebrig = 0, weg = 0;
          for (let y = 0; y < bild.h; y++) for (let x = 0; x < bild.w; x++) {
            if (dunkel(original, x, y, 128) && !dunkel(nur, x, y, 250)) { uebrig++; if (schwarz(bild, x, y) && !schwarz(original, x, y)) weg++; }
          }
          g.pruefe("Übriger Text bleibt stehen (höchstens 2 % seiner Tinte überdeckt)", uebrig > 1000 && weg / uebrig < 0.02, `${weg} von ${uebrig}`);
        }
      }
      await einstellen(p, dpi, true);
      const knapp = await speichern(p, 1);
      g.pruefe(`PNG ${dpi} dpi, Ränder abgeschnitten: Pixel für Pixel der Ausschnitt des geschwärzten Bildes`, knapp.w < ganz.w && gleich(knapp, zugeschnitten(ganz, RAND(dpi))), `${knapp.w}×${knapp.h}`);
    }
    await Promise.all([a.zu(), b.zu()]);
  }

  async function sonderfaelle() {
    const [a, b] = await Promise.all([kontext(), kontext()]);
    const p = a.p;
    await Promise.all([laden(p, hand.voll, 4), laden(b.p, hand.nur, 4)]);
    await vorschlagen(p);
    await bearbeiten(p, 2, 3);
    await oeffnen(p, 4);
    const formular = await p.textContent(".sw-hinweise");
    await p.click(".sw-fertig");
    await Promise.all([einstellen(p, 150, false), einstellen(b.p, 150, false)]);
    for (const [i, name] of ["Zeichenabstand, 90° gedreht", "Wortabstand", "Gestauchte Schrift, 270° gedreht", "Standardschrift"].entries()) {
      const [bild, nur] = await Promise.all([speichern(p, i + 1), speichern(b.p, i + 1)]);
      const d = durchgesickert(bild, nur);
      g.pruefe(`${name}: Angaben vollständig schwarz`, d.gleichGross && d.tinte > 100 && d.offen === 0, JSON.stringify(d));
    }
    g.pruefe("Ausgefülltes Formularfeld: Hinweis, dass es nicht durchsucht wird",
      /Formularfelder/.test(await p.locator(".kachel").nth(3).textContent()) && /Formularfelder/.test(formular));
    let gescheitert = 0;
    for (let i = 0; i < 20; i++) {
      await p.setInputFiles("#dateiwahl", i % 2 ? hand.voll : pdf.voll);
      await p.waitForFunction(() => document.querySelector(".kachel") || /nicht geöffnet/.test(document.getElementById("meldung").textContent));
      if (!(await p.$(".kachel"))) gescheitert++;
      await p.waitForTimeout(i * 5);
      await p.evaluate(() => document.querySelector(".sw-oeffnen")?.click());
    }
    g.pruefe("20 schnelle Dateiwechsel während des Renderns: jede PDF geht auf", gescheitert === 0, `${gescheitert} gescheitert`);
    await laden(p, hand.voll, 4);
    g.pruefe("Neue PDF: keine Schwärzungen und kein Dialog der vorigen übrig",
      (await zahl(p)).every((n) => n === 0) && (await p.$$(".sw-dialog")).length === 1 && !(await p.$(".sw-typ")) && (await gesamt(p)) === "");
    await Promise.all([a.zu(), b.zu()]);
  }

  // ---------- Zurücknehmen und Annehmen ----------
  async function schalten() {
    const { p, zu } = await kontext();
    await laden(p, pdf.voll, 3);
    g.pruefe("Hauptseite: kein Kasten und kein Knopf „Personendaten vorschlagen“, keine Suche beim Laden",
      !/Personendaten|Wortlisten/.test(await p.textContent("main")) && (await knoepfe(p)).every((t) => t === "Schwärzen") && (await stand(p)) === "" && (await gesamt(p)) === "");
    await einstellen(p, 100, false);
    const vorher2 = await speichern(p, 2);
    await vorschlagen(p, true);
    const nur1 = await zahl(p), summe = nur1[0] + 1;
    g.pruefe("Erstes Öffnen sucht im ganzen Dokument; Vorschläge gelten nur auf der geöffneten Seite",
      nur1[0] >= 11 && nur1[1] === 0 && nur1[2] === 0 && (await stand(p)) === `${summe} Vorschläge im Dokument, ${nur1[0]} auf dieser Seite`, `${nur1} · ${await stand(p)}`);
    g.pruefe("Stand über den Seiten: geschwärzte und ungeschwärzte Seiten, direkt bei „Prüfen Sie die Ergebnisse …“",
      (await gesamt(p)) === `Seite 1 ist geschwärzt (${nur1[0]} Stellen), Seiten 2 und 3 nicht. ${UEBERNAHME}` && await p.evaluate(() => document.getElementById("pruefHinweis").nextElementSibling.classList.contains("sw-gesamt")), await gesamt(p));
    await p.click("text=Erneut suchen");
    await p.waitForFunction(() => /im Dokument/.test(document.querySelector(".sw-stand [role=status]").textContent));
    await frei(p);
    g.pruefe("„Erneut suchen“ legt auf nicht geöffneten Seiten nichts an", String(await zahl(p)) === String(nur1), String(await zahl(p)));
    await p.keyboard.press("Escape");
    g.pruefe("Esc wirkt wie „Fertig“: Schwärzungen bleiben", !(await p.$(".sw-dialog[open]")) && String(await zahl(p)) === String(nur1));
    g.pruefe("Unbearbeitete Seite 2 bleibt im PNG ohne Schwärzung, obwohl die Suche dort etwas fand", gleich(await speichern(p, 2), vorher2));
    await oeffnen(p, 2);
    const alle = await zahl(p);
    g.pruefe("Editor von Seite 2 geöffnet: Vorschlag angelegt und angenommen, ohne neue Suche",
      alle[0] === nur1[0] && alle[1] === 1 && (await stand(p)) === `${summe} Vorschläge im Dokument, 1 auf dieser Seite`, String(alle));
    await p.click(".sw-fertig");
    g.pruefe("Kachelknöpfe: Mehrzahl, Einzahl und ohne Schwärzung", (await knoepfe(p)).join("|") === `${alle[0]} Schwärzungen – bearbeiten|1 Schwärzung – bearbeiten|Schwärzen`, (await knoepfe(p)).join(" | "));
    await oeffnen(p, 1);
    const erklaerung = p.locator(".sw-leiste > .sw-warnung"), erklaerungstext = await erklaerung.textContent();
    g.pruefe("Erklärtext im Editor sichtbar: nur auf diesem Gerät, ohne Gewähr, 0,8 MB Wortlisten",
      await erklaerung.isVisible() && ["nur auf diesem Gerät", "ohne Gewähr", "unvollständig", "rund 0,8 MB"].every((t) => erklaerungstext.includes(t)));
    await p.click('[aria-label="Nächste Seite"]');
    await p.click('[aria-label="Nächste Seite"]');
    await p.waitForFunction(() => document.querySelector(".sw-titel").textContent === "Seite 3 schwärzen");
    g.pruefe("Seite 3: „Keine Textebene …“ an Kachel und im Editor, Stand „0 auf dieser Seite“",
      /Keine Textebene – nur Schwärzen von Hand möglich/.test(await p.locator(".kachel").nth(2).textContent()) &&
        /Keine Textebene/.test(await p.textContent(".sw-hinweise")) && / 0 auf dieser Seite$/.test(await stand(p)));
    await p.click(".sw-dokument > summary");
    await p.click('[aria-label="Person (Patient, Betroffene): alle zurücknehmen"]');
    const ohne = await zahl(p);
    g.pruefe("„Alle zurücknehmen“ je Typ wirkt auf allen geöffneten Seiten; Fokus geht auf „Alle annehmen“",
      ohne[0] < alle[0] && ohne[1] === 0 && (await p.evaluate(() => document.activeElement.textContent)) === "Alle annehmen" && /zurückgenommen$/.test(await stand(p)), `${ohne} · ${await stand(p)}`);

    await p.click('[aria-label^="Rechteck einfügen"]');
    const mitHand = await zahl(p);
    g.pruefe("Stand über den Seiten folgt Zurücknehmen und Schwärzen von Hand", (await gesamt(p)).startsWith(`Seiten 1 und 3 sind geschwärzt (${mitHand[0] + 1} Stellen), Seite 2 nicht. `) && mitHand[2] === 1, await gesamt(p));
    await p.click("text=Erneut suchen");
    await p.waitForFunction(() => /im Dokument/.test(document.querySelector(".sw-stand [role=status]").textContent));
    await frei(p);
    g.pruefe("„Erneut suchen“: Zurückgenommenes bleibt zurückgenommen, Rechteck von Hand bleibt, nichts doppelt",
      mitHand[2] === 1 && String(await zahl(p)) === String(mitHand) && (await stand(p)).startsWith(`${summe} Vorschläge`), `${mitHand} → ${await zahl(p)}`);
    await p.click("text=Alle Schwärzungen der Seite entfernen");
    await p.click(".sw-fertig");

    await einstellen(p, 100, false);
    const menge = (b) => { let n = 0; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (schwarz(b, x, y)) n++; return n; };
    const offen = menge(await speichern(p, 2));
    await oeffnen(p, 1);
    await p.click('[aria-label="Person (Patient, Betroffene): alle annehmen"]');
    await p.click(".sw-fertig");
    const wieder = menge(await speichern(p, 2));
    g.pruefe("Zurückgenommen = Text wieder im Bild, angenommen = wieder schwarz", wieder > offen + 500, `${offen} → ${wieder}`);
    await oeffnen(p, 1);
    await p.click(".sw-typ summary:has-text('Patient')");
    const angabe = p.locator(".sw-angabe", { hasText: "Brandstätter" });
    await angabe.click();
    const aus = await zahl(p);
    await angabe.click();
    g.pruefe("Eine Angabe gemeinsam auf allen geöffneten Seiten aus- und einschaltbar; der Bereich bleibt aufgeklappt",
      aus[1] === 0 && aus[0] < alle[0] && String(await zahl(p)) === String(alle) && await angabe.isVisible());

    await p.click(".sw-rechteck >> nth=1");
    const info = await p.textContent(".sw-info");
    await p.hover(".sw-rechteck >> nth=0");
    const ueber = await p.textContent(".sw-info");
    const erstes = p.locator(".sw-rechteck").first();
    g.pruefe("Typ und Begründung beim Antippen und Überfahren; „Vorschlag“ steht auf dem Rechteck",
      /^Vorschlag – Geburtsdatum: .{8}/.test(info) && /^Vorschlag – Person \(Patient, Betroffene\): .{8}/.test(ueber) && (await erstes.textContent()) === "Vorschlag", `${info} | ${ueber}`);
    await erstes.focus();
    await p.keyboard.press("Delete");
    const n1 = await zahl(p);
    await p.keyboard.press("Enter");
    const n2 = await zahl(p);
    g.pruefe("Einzelner Vorschlag: Entf nimmt zurück, Enter nimmt wieder an", n1[0] === alle[0] - 1 && n2[0] === alle[0], `${n1} · ${n2}`);
    await p.click(".sw-stelle >> nth=0");
    await p.click(".sw-ueberall");
    g.pruefe("„Auf allen geöffneten Seiten zurücknehmen“ im Editor wirkt auch auf Seite 2", (await zahl(p))[1] === 0);
    await p.click("text=Alle Schwärzungen der Seite entfernen");
    g.pruefe("„Alle Schwärzungen der Seite entfernen“: Seite 1 ohne Schwärzung", (await zahl(p))[0] === 0);
    g.pruefe("Alles zurückgenommen: „Keine Seite ist geschwärzt“ statt „keine gefunden“", (await gesamt(p)) === "Keine Seite ist geschwärzt. Bitte jede Seite prüfen.", await gesamt(p));
    await p.click('[aria-label^="Rechteck einfügen"]');
    g.pruefe("Einzahl: „(1 Stelle)“", (await gesamt(p)) === `Seite 1 ist geschwärzt (1 Stelle), Seiten 2 und 3 nicht. ${UEBERNAHME}`, await gesamt(p));
    await zu();
  }

  // ---------- Von Hand: Maus, Tastatur, alle Ausgabewege ----------
  async function vonHand() {
    const { p, zu } = await kontext({ deviceScaleFactor: 1.5 });
    await laden(p, pdf.voll, 3);
    await oeffnen(p, 3);
    const blatt = await p.locator(".sw-blatt").boundingBox();
    const ziehen = async (x1, y1, x2, y2) => {
      await p.mouse.move(x1, y1); await p.mouse.down();
      await p.mouse.move((x1 + x2) / 2, (y1 + y2) / 2); await p.mouse.move(x2, y2); await p.mouse.up();
    };
    const punkt = (fx, fy) => [blatt.x + fx * blatt.width, blatt.y + fy * blatt.height];
    const nahe = (a, b) => Math.abs(a - b) < 0.004;
    await ziehen(...punkt(0.2, 0.15), ...punkt(0.4, 0.25));
    const [k0] = await kaesten(p);
    g.pruefe("Maus: Rechteck aufgezogen", nahe(k0.x1, 0.2) && nahe(k0.y1, 0.15) && nahe(k0.x2, 0.4) && nahe(k0.y2, 0.25), JSON.stringify(k0));
    await ziehen(...punkt(0.3, 0.2), ...punkt(0.35, 0.22));
    const [k1] = await kaesten(p);
    g.pruefe("Maus: verschoben, Größe bleibt", nahe(k1.x1, 0.25) && nahe(k1.y1, 0.17) && nahe(k1.x2 - k1.x1, 0.2), JSON.stringify(k1));
    const griff = await p.locator(".sw-griff.ru").boundingBox();
    await ziehen(griff.x + 6, griff.y + 6, griff.x + 6 + 0.1 * blatt.width, griff.y + 6 + 0.05 * blatt.height);
    const [k2] = await kaesten(p);
    g.pruefe("Maus: Größe an der Ecke geändert, Gegenecke fest", nahe(k2.x1, k1.x1) && nahe(k2.y1, k1.y1) && nahe(k2.x2, k1.x2 + 0.1) && nahe(k2.y2, k1.y2 + 0.05), JSON.stringify(k2));
    await p.click('[aria-label="Vergrößern"]');
    const [k3] = await kaesten(p);
    g.pruefe("Zoom ändert die Lage auf der Seite nicht", nahe(k3.x1, k2.x1) && nahe(k3.y2, k2.y2));

    await p.click('[aria-label^="Rechteck einfügen"]');
    const t0 = (await kaesten(p))[1];
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("ArrowDown");
    const t1 = (await kaesten(p))[1];
    await p.keyboard.press("Shift+ArrowRight");
    const t2 = (await kaesten(p))[1];
    await p.keyboard.press("Delete");
    g.pruefe("Tastatur: einfügen, mit Pfeilen verschieben, mit Umschalt+Pfeil vergrößern, Entf löscht",
      t1.x1 > t0.x1 && t1.y1 > t0.y1 && t2.x2 > t1.x2 && nahe(t2.x1, t1.x1) && (await kaesten(p)).length === 1);
    await p.click(".sw-fertig");

    for (const dpi of [100, 300]) {
      await einstellen(p, dpi, false);
      const ganz = await speichern(p, 3);
      await einstellen(p, dpi, true);
      const knapp = await speichern(p, 3), soll = zugeschnitten(ganz, RAND(dpi));
      g.pruefe(`Von Hand, ${dpi} dpi: im Rechteck nur Schwarz, mit abgeschnittenen Rändern an derselben Stelle`,
        nurSchwarz(ganz, k2) && gleich(knapp, soll) && nurSchwarz(knapp, k2, soll.l, soll.o, ganz.w, ganz.h));
    }

    await einstellen(p, 100, false);
    const einzeln = [await speichern(p, 1), await speichern(p, 2), await speichern(p, 3)];
    await p.evaluate(() => {
      navigator.clipboard.write = async ([i]) => {
        const b = new Uint8Array(await (await i.getType("image/png")).arrayBuffer());
        window.kopie = btoa(Array.from(b, (c) => String.fromCharCode(c)).join(""));
      };
    });
    const kopieren = async (klick) => {
      await frei(p);
      await p.evaluate(() => { window.kopie = null; });
      await klick();
      await p.waitForFunction(() => window.kopie);
      return pngLesen(Buffer.from(await p.evaluate(() => window.kopie), "base64"));
    };
    g.pruefe("Kopieren einer Seite: dasselbe geschwärzte Bild wie beim Speichern",
      gleich(await kopieren(() => p.locator(".kachel").nth(2).getByText("In Zwischenablage kopieren").click()), einzeln[2]) && nurSchwarz(einzeln[2], k2));
    await p.click("#alleWaehlen");
    await p.evaluate(() => { document.getElementById("zusammenfuegen").checked = true; });
    const luecke = Math.round((2.5 * 100) / 25.4);
    const imStapel = (b) => b.h === 3 * einzeln[0].h + 2 * luecke && nurSchwarz(b, k2, 0, -2 * (einzeln[0].h + luecke), einzeln[2].w, einzeln[2].h);
    g.pruefe("Auswahl kopieren (zusammengefügt): Rechteck schwarz", imStapel(await kopieren(async () => { await p.click("#auswahlKopieren"); await p.click("text=Trotzdem kopieren"); })));
    g.pruefe("Auswahl speichern (zusammengefügt): Rechteck schwarz", imStapel(await herunterladen(p, async () => { await p.click("#auswahlSpeichern"); await p.click("text=Trotzdem speichern"); })));
    await frei(p);
    const dls = [];
    p.on("download", (d) => dls.push(d));
    await p.click("#alleSpeichern");
    await p.click("text=Trotzdem speichern");
    await p.waitForFunction(() => /3 Bild\(er\) gespeichert/.test(document.getElementById("meldung").textContent));
    const bilder = await Promise.all(dls.map(async (d) => pngLesen(readFileSync(await d.path()))));
    g.pruefe("Alle Seiten speichern: drei Bilder, gleich den Einzelbildern", bilder.length === 3 && bilder.every((b, i) => gleich(b, einzeln[i])));
    await zu();
  }

  // ---------- Warnung bei gemischten Seiten ----------
  async function warnung() {
    const { p, zu } = await kontext();
    await p.evaluate(() => {
      window.kopien = 0;
      navigator.clipboard.write = async ([i]) => { await i.getType("image/png"); window.kopien++; };
    });
    const dls = [];
    p.on("download", (d) => dls.push(d.suggestedFilename()));
    await laden(p, hand.voll, 4);
    await einstellen(p, 100, false);
    await p.evaluate(() => { document.getElementById("zusammenfuegen").checked = true; });
    const waehlen = async (...nrn) => {
      await p.click("#keineWaehlen");
      for (const nr of nrn) await p.locator(".kachel-kopf input").nth(nr - 1).check();
    };
    const WEGE = { "Auswahl kopieren": "#auswahlKopieren", "Auswahl speichern": "#auswahlSpeichern", "Alle Seiten speichern": "#alleSpeichern" };
    const meldungLeer = () => p.evaluate(() => { document.getElementById("meldung").textContent = ""; });
    const erledigt = () => p.waitForFunction(() => /gespeichert|kopiert/.test(document.getElementById("meldung").textContent));
    /** Klickt und liefert den Text der Warnung; ohne Warnung wird das Ende abgewartet. */
    const ausloesen = async (weg) => {
      await frei(p);
      await meldungLeer();
      await p.click(WEGE[weg]);
      await p.waitForFunction(() => document.querySelector(".sw-frage") || /gespeichert|kopiert/.test(document.getElementById("meldung").textContent));
      return p.evaluate(() => document.querySelector(".sw-frage p")?.textContent ?? "");
    };
    const menge = async () => dls.length + (await p.evaluate(() => window.kopien));
    const ohneWarnung = async (fall, wege = Object.keys(WEGE)) => {
      for (const weg of wege) {
        const vorher = await menge(), text = await ausloesen(weg);
        // Das download-Ereignis kann kurz nach der Meldung „gespeichert“ eintreffen – bis 3 s darauf warten
        for (let i = 0; i < 30 && (await menge()) <= vorher; i++) await p.waitForTimeout(100);
        g.pruefe(`${fall}, „${weg}“: keine Warnung, läuft durch`, text === "" && (await menge()) > vorher, text);
      }
    };

    await waehlen(1, 2, 3, 4);
    await ohneWarnung("Keine Seite geschwärzt");
    await vorschlagen(p);
    await p.locator(".sw-oeffnen").nth(1).click(); // nur Seite 2 bleibt geschwärzt
    await p.waitForFunction(() => document.querySelector(".sw-titel").textContent === "Seite 2 schwärzen");
    await p.click(".sw-fertig");
    await oeffnen(p, 1);
    await p.click("text=Alle Schwärzungen der Seite entfernen");
    await p.click(".sw-fertig");
    const soll = "Seite 2 ist geschwärzt, Seiten 1, 3 und 4 nicht. Trotzdem fortfahren?";
    for (const weg of Object.keys(WEGE)) {
      const art = weg.includes("kopieren") ? "Trotzdem kopieren" : "Trotzdem speichern";
      const vorher = await menge();
      const text = await ausloesen(weg);
      const bereit = await p.evaluate(() => [document.activeElement.textContent, [...document.querySelectorAll(".sw-frage button")].map((k) => k.textContent).join("|")]);
      await p.keyboard.press("Escape");
      await frei(p);
      const nachEsc = await p.evaluate((id) => [!document.querySelector(".sw-frage"), document.activeElement === document.querySelector(id), document.getElementById("meldung").textContent], WEGE[weg]);
      await ausloesen(weg);
      await p.click(".sw-frage >> text=Abbrechen");
      await frei(p);
      await p.waitForTimeout(500);
      g.pruefe(`Gemischt, „${weg}“: Warnung nennt die Seiten, „Abbrechen“ vorausgewählt; Esc und Abbrechen speichern und kopieren nichts`,
        text === soll && bereit[0] === "Abbrechen" && bereit[1] === `Abbrechen|${art}` && nachEsc[0] && nachEsc[1] && nachEsc[2] === "" && (await menge()) === vorher, `${text} · ${bereit} · ${nachEsc}`);
      await ausloesen(weg);
      await p.click(`text=${art}`);
      await erledigt();
      for (let i = 0; i < 30 && (await menge()) <= vorher; i++) await p.waitForTimeout(100); // download-Ereignis kann nach der Meldung kommen
      g.pruefe(`Gemischt, „${weg}“: „${art}“ führt aus`, (await menge()) > vorher, `${(await menge()) - vorher}`);
    }
    await waehlen(2);
    await ohneWarnung("Nur eine Seite ausgewählt", ["Auswahl kopieren", "Auswahl speichern"]);
    await waehlen(1, 3);
    await ohneWarnung("Auswahl nur aus ungeschwärzten Seiten", ["Auswahl kopieren", "Auswahl speichern"]);
    await meldungLeer();
    await p.locator(".kachel").nth(1).getByText("Als PNG speichern").click();
    await erledigt();
    g.pruefe("Einzelne Seite über die Kachel: keine Warnung", !(await p.$(".sw-frage")));

    await waehlen(1, 2, 3, 4);
    await ausloesen("Alle Seiten speichern");
    const vorher = await menge();
    await p.setInputFiles("#dateiwahl", hand.voll); // z. B. PDF auf das Fenster gezogen
    await p.waitForFunction(() => !document.querySelector(".sw-frage"));
    await laden(p, hand.voll, 4);
    g.pruefe("Andere PDF während der Warnung: Rückfrage schließt sich, nichts wird gespeichert", (await menge()) === vorher);
    await vorschlagen(p);
    await bearbeiten(p, 2, 3, 4);
    const stellen = (await zahl(p)).reduce((a, b) => a + b);
    g.pruefe("Alle Seiten geschwärzt: kürzerer Stand", (await gesamt(p)) === `Alle 4 Seiten sind geschwärzt (${stellen} Stellen). ${UEBERNAHME}`, await gesamt(p));
    await waehlen(1, 2, 3, 4);
    await ohneWarnung("Alle Seiten geschwärzt");
    await zu();
  }

  // ---------- Bedienung: Farbschema, Breiten, Ziele, Finger, Tastatur ----------
  async function bedienung(schema, breite) {
    const finger = breite < 500, name = `${schema} ${breite} px`;
    const { ctx, p, zu } = await kontext({ viewport: { width: breite, height: finger ? 812 : 900 }, hasTouch: finger, isMobile: finger }, schema);
    await laden(p, pdf.voll, 3);
    await vorschlagen(p);
    const kachel = await p.$$eval(".sw-oeffnen", (l) => l.every((k) => k.getBoundingClientRect().height >= 44));
    await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    await p.screenshot({ path: join(TMP, `sw-${breite}-${schema}-kacheln.png`), fullPage: true });
    const hauptseite = await p.evaluate(bedienungsMaengel, "main");
    const passt = await p.$$eval(".sw-oeffnen, .sw-gesamt", (l) => l.length === 4 && l.every((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= 0 && r.right <= document.documentElement.clientWidth && e.scrollWidth <= e.clientWidth + 1;
    }));
    g.pruefe(`${name}: Hauptseite mit Stand und Kachelknöpfen: Kontrast ≥ 4,5:1, nichts abgeschnitten, kein waagrechtes Scrollen`,
      passt && !hauptseite.kontrast.length && hauptseite.breit <= 0, JSON.stringify({ passt, kontrast: hauptseite.kontrast, breit: hauptseite.breit }));
    await p.click("#alleSpeichern");
    const frage = await p.evaluate(bedienungsMaengel, ".sw-frage");
    const lage = await p.evaluate(() => {
      const r = document.querySelector(".sw-frage").getBoundingClientRect();
      return { innen: r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 0 && r.bottom <= innerHeight, fokus: document.activeElement.textContent };
    });
    await p.screenshot({ path: join(TMP, `sw-${breite}-${schema}-warnung.png`) });
    await p.keyboard.press("Enter");
    const zu_ = await p.waitForSelector(".sw-frage", { state: "detached", timeout: 3000 }).then(() => true, () => false);
    await frei(p);
    const gespeichert = /gespeichert|erzeugt/.test(await p.textContent("#meldung"));
    g.pruefe(`${name}: Warnung vollständig sichtbar, Ziele ≥ 44 px, Kontrast ≥ 4,5:1, Eingabetaste bricht ab`,
      lage.innen && lage.fokus === "Abbrechen" && frage.geprueft === 2 && !frage.klein.length && !frage.kontrast.length && frage.breit <= 0 && zu_ && !gespeichert, JSON.stringify({ ...frage, ...lage }));
    await oeffnen(p, 1);
    await p.click(".sw-stelle >> nth=0");
    await p.click(".sw-dokument > summary");
    await p.click(".sw-typ summary >> nth=0");
    const dialog = await p.evaluate(bedienungsMaengel, ".sw-dialog");
    await p.locator(".sw-dokument").evaluate((d) => d.scrollIntoView());
    await p.screenshot({ path: join(TMP, `sw-${breite}-${schema}-uebersicht.png`) });
    await p.click(".sw-dokument > summary");
    await p.locator(".sw-leiste").evaluate((d) => d.scrollTo(0, 0));
    await p.screenshot({ path: join(TMP, `sw-${breite}-${schema}-editor.png`) });
    g.pruefe(`${name}: Ziele ≥ 44 px, Kontrast ≥ 4,5:1, kein waagrechtes Scrollen (Editor mit Übersicht)`,
      kachel && dialog.geprueft > 10 && !dialog.klein.length && !dialog.kontrast.length && dialog.breit <= 0, JSON.stringify(dialog));
    if (finger) {
      await p.click('[aria-label="Nächste Seite"]');
      await p.click('[aria-label="Nächste Seite"]');
      await p.waitForFunction(() => document.querySelector(".sw-titel").textContent === "Seite 3 schwärzen" && document.querySelector(".sw-blatt canvas"));
      const b = await p.locator(".sw-blatt").boundingBox();
      const cdp = await ctx.newCDPSession(p);
      const tippen = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
      await tippen("touchStart", b.x + 60, b.y + 60);
      for (let i = 1; i <= 5; i++) await tippen("touchMove", b.x + 60 + i * 16, b.y + 60 + i * 8);
      await tippen("touchEnd");
      const [k] = await kaesten(p);
      g.pruefe(`${name}: Finger zieht ein Rechteck auf`, !!k && Math.abs((k.x2 - k.x1) * b.width - 80) < 2 && Math.abs((k.y2 - k.y1) * b.height - 40) < 2, JSON.stringify(k));
      await p.touchscreen.tap(b.x + 20, b.y + 250);
      const abgewaehlt = !(await p.$(".sw-rechteck.gewaehlt"));
      await p.touchscreen.tap(b.x + 100, b.y + 60 + 40 + 15);
      g.pruefe(`${name}: Antippen 15 px daneben trifft (Ziel 44 px)`, abgewaehlt && (await p.$(".sw-rechteck.gewaehlt")) !== null);
    } else {
      await p.keyboard.press("Escape");
      await p.locator(".sw-oeffnen").first().focus();
      await p.keyboard.press("Enter");
      await p.waitForSelector(".sw-blatt canvas");
      let i = 0;
      while (i++ < 25 && !(await p.evaluate(() => document.activeElement.classList.contains("sw-rechteck")))) await p.keyboard.press("Tab");
      const rahmen = await p.evaluate(() => { const c = getComputedStyle(document.activeElement); return `${c.outlineStyle} ${c.outlineWidth}`; });
      await p.keyboard.press("Delete");
      const zurueck = await p.evaluate(() => document.activeElement.classList.contains("aus"));
      await p.keyboard.press("Escape");
      g.pruefe(`${name}: Editor nur mit der Tastatur bedienbar, Fokus sichtbar und nach dem Schließen wieder auf „Schwärzen“`,
        i <= 25 && rahmen === "solid 3px" && zurueck && await p.evaluate(() => document.activeElement.classList.contains("sw-oeffnen")), `${i} Tabs, ${rahmen}, ${zurueck}`);
    }
    await zu();
  }

  // ---------- Service Worker, Lizenzen ----------
  async function nachladen() {
    const eigener = await serverStarten(); // eigener Server, wird für den Offline-Test gesperrt
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      ctx.setDefaultTimeout(15000);
      const p = await ctx.newPage();
      p.on("pageerror", (e) => befunde.fehler.push(e.message));
      const sw = readFileSync(join(PROJEKT, "dist-web", "sw.js"), "utf8");
      const liste = (name) => JSON.parse(new RegExp(`const ${name} = (\\[.*?\\]);`).exec(sw)[1]);
      const erkennung = liste("NACHLADEN").filter((d) => d.startsWith("assets/"));
      const imCache = () => p.evaluate(async () => {
        const aus = {};
        for (const n of await caches.keys()) aus[n] = (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname.slice(1));
        return aus;
      });
      await p.goto(eigener.url + "/");
      await p.waitForFunction(() => navigator.serviceWorker.controller);
      const [vorab] = Object.values(await imCache());
      g.pruefe("Service Worker: Erkennung und Lizenztexte nicht vorab im Cache, Schwärzen von Hand schon",
        vorab.length === liste("DATEIEN").length && !vorab.some((d) => /erkennung|lizenztexte/.test(d)) && vorab.some((d) => /schwaerzen-.*\.js/.test(d)));
      await laden(p, pdf.voll, 3);
      g.pruefe("Vor dem ersten Öffnen des Editors keine Datei der Erkennung angefragt", !eigener.protokoll.some((a) => a.pfad.includes("/erkennung/")));
      await vorschlagen(p);
      await p.waitForFunction(async (n) => (await (await caches.open((await caches.keys())[0])).keys()).filter((r) => r.url.includes("/erkennung/")).length === n, erkennung.length).catch(() => {});
      const [danach] = Object.values(await imCache());
      g.pruefe(`Service Worker: nach dem ersten Gebrauch alle ${erkennung.length} Teile im Cache`, erkennung.length > 5 && erkennung.every((d) => danach.includes(d)));
      eigener.gesperrt = true;
      await ctx.setOffline(true);
      await p.reload();
      await laden(p, pdf.voll, 3);
      await vorschlagen(p);
      g.pruefe("Offline nach dem ersten Gebrauch: Vorschläge funktionieren", (await p.$$(".sw-typ")).length > 5);
      eigener.gesperrt = false;
      await ctx.setOffline(false);
      eigener.neueVersion = "neu-im-test";
      await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg.update();
        const neu = reg.installing || reg.waiting;
        if (neu && neu.state !== "installed") await new Promise((r) => neu.addEventListener("statechange", () => neu.state === "installed" && r()));
      });
      const neu = (await imCache())["pdf-zu-bild-neu-im-test"] ?? [];
      g.pruefe("Update: schon geladene Wortlisten wandern in den neuen Cache", erkennung.every((d) => neu.includes(d)), `${neu.length} Dateien`);

      await p.click("#lizenzen > summary");
      const verweis = p.locator("#lizenzen a[href='/lizenztexte/SCOWL-Copyright.txt']");
      await verweis.waitFor();
      const text = await p.textContent("#lizenzen");
      const { AUSGELIEFERTE_QUELLEN, WEGGELASSENE_QUELLEN } = await import(pathToFileURL(join(PROJEKT, "src", "quellen.ts")).href);
      g.pruefe(`Lizenzen: alle ${AUSGELIEFERTE_QUELLEN.length} Quellen der ausgelieferten Wortlisten mit Stand und Lizenz angezeigt`,
        AUSGELIEFERTE_QUELLEN.length >= 14 && AUSGELIEFERTE_QUELLEN.every((q) => [q.was, q.quelle, q.stand, q.lizenz].every((t) => text.includes(t))));
      g.pruefe(`Lizenzen: die ${WEGGELASSENE_QUELLEN.length} Fachwortlisten, die nur ladeFachlexikon() lädt, fehlen in Anzeige und Build`,
        WEGGELASSENE_QUELLEN.length === 2 && WEGGELASSENE_QUELLEN.every((q) => !text.includes(q.was)) && !erkennung.some((d) => /fachwoerter-wiki/.test(d)),
        WEGGELASSENE_QUELLEN.map((q) => q.was).join(" / "));
      const [fenster] = await Promise.all([ctx.waitForEvent("page"), verweis.click()]);
      await fenster.waitForLoadState();
      g.pruefe("Lizenztext öffnet sich als Text (nicht die Startseite aus dem Service Worker)", /Kevin Atkinson/.test(await fenster.textContent("body")) && !(await fenster.$("#ablage")));
    } finally {
      await ctx.close();
      await eigener.schliessen();
    }
  }

  async function fehlerfall() {
    const { ctx, p, zu } = await kontext();
    // Nur die Wortlisten sperren, nicht die Erkennung selbst: So zeigt der Neuversuch, dass ladeWoerterbuecher() nach einem Fehler neu lädt
    const sperre = (r) => (/\/erkennung\/erkennung-/.test(r.request().url()) ? r.continue() : r.abort());
    await ctx.route("**/erkennung/**", sperre);
    await laden(p, pdf.voll, 3);
    await oeffnen(p, 1);
    await p.waitForFunction(() => /Suche fehlgeschlagen/.test(document.querySelector(".sw-stand").textContent));
    const text = await p.textContent(".sw-hinweise"), leer = await gesamt(p);
    await p.click('[aria-label^="Rechteck einfügen"]');
    g.pruefe("Wortlisten nicht erreichbar: verständliche Meldung im Editor mit „Erneut suchen“ statt Neuladen, Schwärzen von Hand geht weiter",
      /Wortlisten konnten nicht geladen werden.*„Erneut suchen“/.test(text) && !/neu laden|Neuladen/.test(text) && (await zahl(p))[0] === 1 && !(await p.$(".sw-typ")), text);
    g.pruefe("Suche fehlgeschlagen: steht so über den Seiten, nicht „keine Personendaten gefunden“",
      leer === "Die Suche nach Personendaten ist fehlgeschlagen. Keine Seite ist geschwärzt. Bitte jede Seite prüfen." &&
        (await gesamt(p)).startsWith("Die Suche nach Personendaten ist fehlgeschlagen. Seite 1 ist geschwärzt (1 Stelle), Seiten 2 und 3 nicht."), leer);
    await p.click(".sw-fertig");
    await oeffnen(p, 2);
    g.pruefe("Zweites Öffnen startet die Suche nicht von selbst neu", /Suche fehlgeschlagen/.test(await stand(p)));
    // Netz wieder da: „Erneut suchen“ lädt die Wortlisten wirklich neu, ohne die Seite neu zu laden
    await ctx.unroute("**/erkennung/**", sperre);
    await p.click("text=Erneut suchen");
    await p.waitForFunction(() => document.querySelectorAll(".sw-typ").length > 0 && !/gesucht/.test(document.querySelector(".sw-stand").textContent), null, { timeout: 30000 });
    const danach = await p.textContent(".sw-hinweise");
    g.pruefe("Nach dem Ladefehler: „Erneut suchen“ lädt die Wortlisten neu und schwärzt die geöffnete Seite 1, die Meldung ist weg",
      (await zahl(p))[0] >= 11 && !/Wortlisten konnten nicht/.test(danach) && !/fehlgeschlagen/.test(await stand(p)) && !/fehlgeschlagen/.test(await gesamt(p)),
      `${await stand(p)} | ${await gesamt(p)}`);
    await zu(true); // Ladefehler in der Konsole sind hier erwartet
  }

  // ---------- Editor schließen, während die Suche läuft ----------
  async function unterbrechen() {
    const { ctx, p, zu } = await kontext();
    let weiter;
    const halt = new Promise((r) => { weiter = r; });
    await ctx.route("**/erkennung/**", async (r) => { await halt; await r.continue(); });
    await laden(p, pdf.voll, 3);
    await oeffnen(p, 1);
    const laeuft = await stand(p);
    await p.click(".sw-fertig");
    await p.waitForFunction(() => /Personendaten werden gesucht/.test(document.getElementById("meldung").textContent));
    weiter();
    await p.waitForFunction(() => /^Suche beendet\. Seite 1 ist geschwärzt/.test(document.getElementById("meldung").textContent));
    g.pruefe("Während der Suche geschlossen: Stand und Ergebnis stehen auf der Hauptseite, Kacheln zählen",
      laeuft === "Personendaten werden gesucht …" && (await zahl(p))[0] >= 11, laeuft);
    await zu();
  }

  // ---------- Ränder der Editor-Leiste, mit sichtbaren Bildlaufleisten wie unter Windows ----------
  async function raender() {
    const mitLeisten = await browserStarten({ bildlaufleisten: true });
    try {
      await Promise.all([375, 1280, 1920, 2560].map(async (breite) => {
        const { p, zu } = await kontext({ viewport: { width: breite, height: 900 } }, "hell", mitLeisten);
        await laden(p, pdf.voll, 3);
        const seitenleiste = await p.evaluate(() => { document.body.style.minHeight = "3000px"; return innerWidth - document.documentElement.clientWidth; });
        await vorschlagen(p, true);
        await p.click('[aria-label^="Rechteck einfügen"]'); // „Löschen“ steht in der Liste
        await p.locator(".sw-stelle").last().scrollIntoViewIfNeeded();
        const m = await p.evaluate(() => {
          const sicht = document.documentElement.clientWidth, r = (e) => e.getBoundingClientRect();
          const d = document.querySelector(".sw-dialog"), kopf = [...d.querySelector(".sw-kopf").children], leiste = d.querySelector(".sw-leiste");
          const knoepfe = [...d.querySelectorAll("button")].filter((k) => r(k).width);
          const [einf, fertig] = kopf.slice(-2);
          const flaeche = [r(leiste).left + parseFloat(getComputedStyle(leiste).paddingLeft), r(leiste).left + leiste.clientLeft + leiste.clientWidth - 12];
          return {
            sicht, dialog: r(d).right, ueber: [document.documentElement, d, d.querySelector(".sw-kopf"), leiste].map((e) => e.scrollWidth - e.clientWidth),
            links: Math.min(...kopf.map((e) => r(e).left)), rechts: sicht - Math.max(...kopf.map((e) => r(e).right)),
            abstand: r(fertig).left - r(einf).right, zeile: r(fertig).top - r(einf).top, namen: [einf.textContent, fertig.textContent],
            ausserhalb: knoepfe.filter((k) => r(k).left < 11.5 || r(k).right > sicht - 11.5 || k.scrollWidth > k.clientWidth + 1).map((k) => `${k.textContent} ${r(k).left}–${r(k).right}`),
            liste: [...leiste.children].filter((e) => r(e).width && (r(e).left < flaeche[0] - 0.5 || r(e).right > flaeche[1] + 0.5)).map((e) => e.className),
          };
        });
        await p.screenshot({ path: join(TMP, `sw-rand-${breite}.png`) });
        g.pruefe(`Editor ${breite} px mit Bildlaufleiste: nichts angeschnitten, kein Überlaufen, Rand rechts wie links`,
          seitenleiste > 0 && m.dialog <= m.sicht && m.ueber.every((n) => n <= 0) && Math.round(m.links) === 12 && m.rechts >= 11.5 && !m.ausserhalb.length && !m.liste.length, JSON.stringify(m));
        g.pruefe(`Editor ${breite} px: „Fertig“ als letzter Knopf in derselben Zeile rund 24 px rechts neben „Einfügen“`,
          m.namen.join() === "Einfügen,Fertig" && Math.abs(m.abstand - 24) <= 1 && Math.abs(m.zeile) < 1, `${m.abstand} px`);
        await zu();
      }));
    } finally { await mitLeisten.close(); }
  }

  // ---------- Gegentest Arztbrief: Abteilungen, Rückenschule, Sozialanamnese bleiben stehen ----------
  async function arztbrief() {
    const { p, zu } = await kontext();
    await laden(p, pdf.arztbrief, 1);
    await vorschlagen(p, true);
    const funde = await p.$$eval(".sw-stelle", (l) => l.map((k) => `${k.querySelector("b").textContent.replace(/^\d+\. /, "")}: ${k.querySelector("span").textContent}`));
    const falsch = funde.filter((f) => ARZTBRIEF_FREI.some((w) => f.includes(w)) || f.startsWith("Persönliches Merkmal"));
    g.pruefe("Arztbrief: Patient vorgeschlagen; „Klinik für Innere Medizin“, „Institut für Pathologie“, „Rückenschule“ und „verheiratet, 2 Kinder, Nichtraucher“ nicht",
      !falsch.length && funde.some((f) => f.includes("Ludwig Brandstätter")), falsch.length ? `vorgeschlagen: ${falsch.join(" | ")}` : `${funde.length} Funde`);
    g.abschnitt(`Arztbrief, alle Funde: ${funde.join(" | ")}`);
    await zu();
  }

  async function ohneFunde() {
    const { p, zu } = await kontext();
    await laden(p, pdf.leer, 1);
    await vorschlagen(p);
    g.pruefe("Ohne Funde: „Keine Personendaten gefunden – bitte trotzdem jede Seite prüfen.“",
      (await gesamt(p)) === "Keine Personendaten gefunden – bitte trotzdem jede Seite prüfen." && await p.isVisible(".sw-gesamt") && (await knoepfe(p))[0] === "Schwärzen", await gesamt(p));
    await zu();
  }

  // ---------- Lebenslauf: Was findet die Erkennung? Regeln gehören ins Paket, Übersehenes ist hier kein Fehler ----------
  async function lebenslauf() {
    const { p, zu } = await kontext();
    await laden(p, pdf.lebenslauf, 1);
    await vorschlagen(p, true);
    const funde = await p.$$eval(".sw-stelle", (l) => l.map((k) => `${k.querySelector("b").textContent.replace(/^\d+\. /, "")}: ${k.querySelector("span").textContent}`));
    const soll = ["Henrike Falkenrath", "Ahornstraße 27", "35037", "06421 5550123", "0151 23456789", "henrike.falkenrath@example.org", "22.07.1984", "Krankenhaus Lahnblick"];
    const fehlt = soll.filter((t) => !funde.some((f) => f.includes(t)));
    const kopf = await kaesten(p);
    g.pruefe("Lebenslauf: Name als Überschrift, Anschrift, Telefon, E-Mail, Geburtsdatum und Arbeitgeber vorgeschlagen",
      !fehlt.length && kopf.some((k) => k.y1 < 0.13), fehlt.length ? `fehlt: ${fehlt.join(", ")}` : `${funde.length} Funde`);
    g.abschnitt(`Lebenslauf, alle Funde: ${funde.join(" | ")}`);
    const typen = await p.$$eval(".sw-typ summary", (l) => l.map((s) => s.textContent));
    g.pruefe("Lebenslauf: Familienstand und Staatsangehörigkeit als „Persönliches Merkmal“, auch in der Übersicht je Typ",
      funde.filter((f) => f.startsWith("Persönliches Merkmal: ")).length === 2 && typen.includes("Persönliches Merkmal: 2 von 2 geschwärzt"), typen.join(" | "));
    await p.click(".sw-fertig");
    await p.screenshot({ path: join(TMP, "sw-lebenslauf.png"), fullPage: true });
    writeFileSync(join(TMP, "sw-lebenslauf-seite.png"), await rohSpeichern(p));
    await zu();
  }

  // ---------- Tabelle Name/Personalnummer/Fallnummer, neue Typen aus personendaten-erkennung 1.3.0 ----------
  async function tabelle() {
    const { p, zu } = await kontext();
    await laden(p, pdf.tabelle, 1);
    await vorschlagen(p, true);
    const funde = await p.$$eval(".sw-stelle", (l) => l.map((k) => `${k.querySelector("b").textContent.replace(/^\d+\. /, "")}: ${k.querySelector("span").textContent}`));
    g.abschnitt(`Tabelle, alle Funde: ${funde.join(" | ")}`);
    const hat = (bez, wert) => funde.some((f) => f.startsWith(`${bez}: `) && f.includes(wert));
    const fehlt = TABELLE.flatMap(([name, pnr, fnr]) => [
      !funde.some((f) => /^Person \((Patient, Betroffene|andere|Angehörige|weiteres Personal)\): /.test(f) && f.includes(name)) && `Name ${name}`,
      !hat("Personalnummer", pnr) && `Personalnummer ${pnr}`, !hat("Fallnummer", fnr) && `Fallnummer ${fnr}`,
    ]).filter(Boolean);
    g.pruefe("Tabelle Name/Personalnummer/Fallnummer: alle drei Werte jeder Zeile als Vorschlag, mit dem Typ ihrer Spalte", !fehlt.length, fehlt.length ? `fehlt: ${fehlt.join(", ")}` : `${funde.length} Funde`);
    const typen = await p.$$eval(".sw-typ summary", (l) => l.map((s) => s.textContent));
    g.pruefe("Neuer Typ KONTONUMMER: Kontonummer und BLZ als „Kontonummer oder BLZ“, auch in der Übersicht je Typ",
      hat("Kontonummer oder BLZ", TABELLE_ZUSATZ.konto) && hat("Kontonummer oder BLZ", TABELLE_ZUSATZ.blz) && typen.includes("Kontonummer oder BLZ: 2 von 2 geschwärzt"), typen.join(" | "));
    g.pruefe("Kundennummer ist VORGANGSNUMMER: Bezeichnung „Vorgangs-, Kunden- oder Rechnungsnummer“, Begründung nennt die Art",
      hat("Vorgangs-, Kunden- oder Rechnungsnummer", TABELLE_ZUSATZ.kunde) && typen.includes("Vorgangs-, Kunden- oder Rechnungsnummer: 1 von 1 geschwärzt")
      && await p.locator(".sw-rechteck[title*='Kundennummer']").count() > 0, typen.join(" | "));
    await p.click(".sw-fertig");
    await p.screenshot({ path: join(TMP, "sw-tabelle.png"), fullPage: true });
    await zu();
  }

  // ---------- Sicherheit der Vorschläge und Art des Dokuments (personendaten-erkennung 1.4.0) ----------
  async function sicherheit() {
    const { p, zu } = await kontext();
    await laden(p, pdf.miete, 2);
    const speicher = () => p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
    const vorher = await speicher();
    await vorschlagen(p, true);
    const rechtecke = () => p.$$eval(".sw-rechteck", (l) => l.map((d) => ({
      title: d.title, unsicher: d.classList.contains("unsicher"), aus: d.classList.contains("aus"), span: d.querySelector("span")?.textContent ?? "",
      rand: getComputedStyle(d).boxShadow,
    })));
    const r1 = await rechtecke(), unsicher1 = r1.filter((r) => r.unsicher);
    g.pruefe("Alle Vorschläge angenommen, auch unsichere: nichts abgewählt, Kachel zählt alle",
      r1.length >= 7 && r1.every((r) => !r.aus) && (await zahl(p))[0] === r1.length, `${r1.length} · ${await zahl(p)}`);
    g.pruefe("Unsicherer Vorschlag sichtbar anders: gelber Rand innen, Aufschrift „Unsicher“; Tooltip mit Sicherheit und Begründung",
      unsicher1.length === 1 && unsicher1[0].span === "Unsicher" && /255, 214, 10/.test(unsicher1[0].rand) && unsicher1[0].title.includes("Nummer nach „Lagernummer“ (Sicherheit: unsicher)")
      && r1.filter((r) => !r.unsicher).every((r) => r.span === "Vorschlag" && /\(Sicherheit: (sicher|wahrscheinlich)\)$/.test(r.title) && !/255, 214, 10/.test(r.rand)),
      JSON.stringify(unsicher1));
    g.pruefe("Liste der Seite: unsichere Zeile mit „Vorschlag, unsicher“", (await p.locator(".sw-zeile.unsicher small").allTextContents()).join() === "Vorschlag, unsicher");
    const typen = await p.$$eval(".sw-typ summary", (l) => l.map((s) => s.textContent));
    g.pruefe("Übersicht je Typ: „davon 1 unsicher“ nur beim Typ mit unsicherem Vorschlag",
      typen.includes("Vorgangs-, Kunden- oder Rechnungsnummer: 2 von 2 geschwärzt, davon 1 unsicher") && typen.filter((t) => t.includes("unsicher")).length === 1, typen.join(" | "));

    const knopfText = await p.textContent(".sw-pruefen");
    const gewaehlt = async () => ({
      seite: await p.textContent(".sw-titel"), titel: await p.getAttribute(".sw-rechteck.gewaehlt", "title"), info: await p.textContent(".sw-info"),
    });
    const sprung = [];
    for (let i = 0; i < 4; i++) {
      await p.click(".sw-pruefen");
      await p.waitForFunction((n) => document.querySelector(".sw-info").textContent.startsWith(`Unsichere Stelle ${n} von 3.`), (i % 3) + 1);
      sprung.push(await gewaehlt());
    }
    const erwartet = [[1, MIETE.unsicher[0]], [2, MIETE.unsicher[1]], [2, MIETE.unsicher[2]], [1, MIETE.unsicher[0]]];
    const tag = async (text) => p.evaluate((t) => document.querySelector(".sw-rechteck.gewaehlt")?.title.includes(t), text);
    g.pruefe("„Unsichere prüfen (3)“ springt der Reihe nach zu ihnen, auch auf Seite 2, danach wieder zum ersten",
      knopfText === "Unsichere prüfen (3)" && sprung.every((s, i) => s.seite === `Seite ${erwartet[i][0]} schwärzen` && s.titel?.includes("(Sicherheit: unsicher)"))
      && (await p.evaluate(() => document.activeElement.classList.contains("sw-pruefen"))), JSON.stringify(sprung.map((s) => [s.seite, s.info.slice(0, 60)])));
    await p.click(".sw-pruefen");
    await p.waitForFunction(() => document.querySelector(".sw-info").textContent.startsWith("Unsichere Stelle 2 von 3."));
    g.pruefe("Gewählt ist jeweils der richtige unsichere Vorschlag", await tag("Vermieter"), await p.textContent(".sw-info"));
    g.pruefe("Angesprungene Seite 2 gilt als geöffnet: ihre Vorschläge sind angenommen", (await zahl(p))[1] >= 2, String(await zahl(p)));

    // Art des Dokuments: Medizinisch ist vorgewählt; „Allgemein“ sucht neu, Entscheidungen bleiben
    await p.click('[aria-label="Vorherige Seite"]');
    await p.waitForFunction(() => document.querySelector(".sw-titel").textContent === "Seite 1 schwärzen");
    const zeile = p.locator(".sw-zeile", { hasText: MIETE.anrede });
    const art = () => p.$eval(".sw-art input:checked", (r) => r.parentElement.textContent);
    g.pruefe("Art des Dokuments: „Medizinisch (Vorgabe)“ vorgewählt, Anrede ergibt „Person (Patient, Betroffene)“",
      (await art()) === "Medizinisch (Vorgabe)" && (await zeile.locator("b").textContent()).endsWith("Person (Patient, Betroffene)"), await art());
    await zeile.getByText("Zurücknehmen").click();
    const anzahl = await zahl(p);
    await p.click(".sw-art >> text=Allgemein");
    await p.waitForFunction((n) => [...document.querySelectorAll(".sw-zeile b")].some((b) => b.textContent === n), `${(await zeile.locator("b").textContent()).split(".")[0]}. Person`);
    await frei(p);
    const typen2 = await p.$$eval(".sw-typ summary", (l) => l.map((s) => s.textContent));
    g.pruefe("„Allgemein“: neue Vorschläge mit Bezeichnung „Person“; Zurückgenommenes bleibt zurückgenommen, sonst nichts geändert",
      (await zeile.locator("small").textContent()) === "zurückgenommen" && String(await zahl(p)) === String(anzahl)
      && (await p.getAttribute(`.sw-rechteck[title*="Herrn"]`, "title")).startsWith("Vorschlag (zurückgenommen) – Person: Name nach „Herrn“")
      && typen2.some((t) => /^Person: \d+ von \d+ geschwärzt/.test(t)) && !typen2.some((t) => t.startsWith("Person (Patient")), typen2.join(" | "));
    await p.click(".sw-fertig");
    await p.screenshot({ path: join(TMP, "sw-unsicher.png"), fullPage: true });
    g.pruefe("Art des Dokuments wird nicht gespeichert (kein localStorage, sessionStorage, Cookie)", (await speicher()) === vorher, await speicher());
    await p.reload();
    await laden(p, pdf.miete, 2);
    await vorschlagen(p, true);
    g.pruefe("Nach dem Neuladen wieder „Medizinisch (Vorgabe)“", (await art()) === "Medizinisch (Vorgabe)" && await p.locator(".sw-zeile b", { hasText: "Person (Patient, Betroffene)" }).count() > 0);
    await p.click(".sw-pruefen");
    await p.waitForSelector(".sw-rechteck.gewaehlt");
    await p.screenshot({ path: join(TMP, "sw-unsicher-editor.png") });
    await zu();
  }

  // Glyphenbreiten und verschobene Buchstabenpaare aus der Operatorliste, wie src/schwaerzen/vorschlaege.ts sie über
  // pdf-textaufbereitung liest (hier ohne Ersatzschrift)
  const { glyphenbreiten, breitenMesser, paareLesen } = await import("pdf-textaufbereitung");
  const glyphenVon = async (seite) => {
    const befehle = await seite.getOperatorList();
    return { breite: breitenMesser(glyphenbreiten(PDFJS_OPS, befehle)), paare: paareLesen(PDFJS_OPS, befehle) };
  };

  // ---------- Enge Tabellen wie aus Word und Excel: Spalten, leere Zellen, Lage der Schwärzungen ----------
  // sehr: die PDF mit 2, 4, 6 und 12 pt Abstand (Anonymisierer-Auftrag 31), sonst 6, 10 und 20 pt
  async function engeTabellen(sehr = false) {
    // Seitentext und Erkennung direkt in Node, wie im Browser (src/schwaerzen/text.ts ohne DOM)
    const { seitentextBauen, stelleZuRechtecken } = await import("../src/schwaerzen/text.ts");
    const erkennung = await import("personendaten-erkennung");
    await erkennung.ladeWoerterbuecher();
    const liste = sehr ? SEHR_ENGE_SEITEN : ENGE_SEITEN, versatz = sehr ? ENGE_SEITEN.length : 0;
    const titel = sehr ? "Sehr enge Tabellen (Word, Excel; 2, 4, 6, 12 pt; mit und ohne Rahmen)" : "Enge Tabellen (Word, Excel; 6, 10, 20 pt; mit und ohne Rahmen)";
    const doc = await getDocument({ data: new Uint8Array(readFileSync(sehr ? pdf.sehrEng : pdf.eng)), verbosity: 0 }).promise;
    const falsch = [], verrutscht = [], beruehrt = [];
    let platzhalter = 0, elemente = 0;
    const halbleer = new Set(), endeLeer = new Set(), muster = new Map(), teile = new Set(), umbrochen = [];
    for (let i = 0; i < liste.length; i++) {
      const seite = await doc.getPage(i + 1), inhalt = await seite.getTextContent(), glyphen = await glyphenVon(seite);
      const st = seitentextBauen(inhalt.items.filter((x) => "str" in x), glyphen);
      platzhalter += (st.text.match(/–/g) ?? []).length;
      const funde = erkennung.erkenneStufe1(st.text);
      const fund = (w) => { const k = st.text.indexOf(w); return k < 0 ? undefined : funde.find((f) => f.start <= k && f.ende >= k + w.length); };
      const typ = (w) => st.text.includes(w) ? fund(w)?.typ ?? "kein Vorschlag" : "nicht im Text";
      const { abstand, art } = liste[i];
      const wo = (rahmen) => `${art} ${abstand} pt ${rahmen ? "mit" : "ohne"} Rahmen`;
      // Name über zwei Zeilen einer Zelle („Yasemin⏎Oberreit“; Word und Edge schreiben die Zelle ganz, dann die nächste):
      // seit pdf-textaufbereitung 1.1.0 (zellenZusammenfassen) wieder in seiner Tabellenzeile, ein sicherer Vorschlag mit
      // einem Rechteck je Seitenzeile
      const name = "Yasemin Oberreit";
      for (let k = st.text.indexOf("Yasemin"); k >= 0; k = st.text.indexOf("Yasemin", k + 1)) {
        const f = funde.find((x) => x.start <= k && x.ende >= k + name.length);
        const r = f ? stelleZuRechtecken(st, f.start, f.ende, inhalt.styles, glyphen.breite) : [];
        if (st.text.slice(k, k + name.length) !== name || !f || !/^(PATIENT|PERSON)$/.test(f.typ) || f.sicherheit !== "sicher" || r.length !== 2 || !(r[0].y1 > r[1].y2 - 2))
          umbrochen.push(`${art} ${abstand} pt: ${JSON.stringify(st.text.slice(k, k + name.length))} ${f ? `${f.typ} ${f.sicherheit}, ${r.length} Rechtecke` : "kein Vorschlag"}`);
        else teile.add(`${f.text.replace(/\s+/g, " ")}: ${f.typ} ${f.sicherheit}`);
      }
      if (/(^|\n)Oberreit/.test(st.text)) umbrochen.push(`${art} ${abstand} pt: „Oberreit“ allein in einer Zeile`);
      for (const rahmen of [true, false]) {
        const zeilen = engeTabelle(versatz + i, rahmen);
        // Vorschläge der Tabelle (Art und Sicherheit je Zelle), unabhängig von den Werten: in allen Tabellen gleich?
        muster.set(wo(rahmen), zeilen.map((z) => z.slice(0, 3).map((w) => w === null ? "leer" : `${typ(w.split("<br>")[0])} ${fund(w.split("<br>")[0])?.sicherheit ?? ""}`).join(", ")).join(" / "));
        zeilen.forEach(([name, pnr, fnr], z) => {
          // Zeile 2 (letzte Zellen leer): Seit 1.4.1 geht der Spaltenkopf vor „Nummer nach dem Namen“ (Nr. 20)
          if (z === 1) endeLeer.add(typ(pnr));
          if (z === 2) { // Zeile mit nur einer gefüllten Zelle: Wert gehört laut Paket zu keiner Spalte, bleibt aber Person
            if (!/^(PATIENT|PERSON|ANGEHOERIGER|PERSONAL)$/.test(typ(name))) falsch.push(`${wo(rahmen)} ${name}: ${typ(name)}`);
            halbleer.add(typ(name));
            return;
          }
          // Zeilen 1, 2, 4 und 5 – die beiden letzten nach der halbleeren Zeile (personendaten-erkennung Nr. 18, ab 1.3.1)
          for (const [wert, soll] of [[pnr, "PERSONALNUMMER"], [fnr, "FALLNUMMER"]]) if (wert && typ(wert) !== soll) falsch.push(`${wo(rahmen)} ${wert}: ${typ(wert)}`);
        });
      }
      // Jedes Element steht an seiner Stelle, sein Rechteck auf seinen Textkoordinaten und nicht über den Glyphen der
      // Nachbarzellen derselben Grundlinie
      const glyphenEnde = (e) => e.transform[4] + (e.nachlauf > 0 ? e.width - e.nachlauf : e.width);
      for (const s of st.stuecke) {
        const e = s.element, [, , , d, x, y] = e.transform;
        elemente++;
        const r = stelleZuRechtecken(st, s.start, s.start + e.str.length, inhalt.styles, glyphen.breite);
        const sitzt = r.length === 1 && r[0].x1 <= x && r[0].x2 >= x + e.width && r[0].y1 <= y && r[0].y2 >= y + 0.6 * d && r[0].x2 - r[0].x1 <= e.width + 0.3 * d;
        if (st.text.slice(s.start, s.start + e.str.length) !== e.str || !sitzt) verrutscht.push(`S. ${i + 1} „${e.str}“`);
        const nachbarn = st.stuecke.map((t) => t.element).filter((n) => n !== e && Math.abs(n.transform[5] - y) < 0.5);
        if (r.length && nachbarn.some((n) => r[0].x1 < glyphenEnde(n) - 0.05 && r[0].x2 > n.transform[4] + 0.05)) beruehrt.push(`S. ${i + 1} „${e.str}“`);
      }
    }
    g.pruefe(`${titel}: Nummern mit dem Typ ihrer Spalte, auch nach einer Zeile mit nur einer gefüllten Zelle, nach leerer Mitte und mit leeren Zellen am Ende`,
      !falsch.length, falsch.join(" | ") || `${liste.length * 2} Tabellen; halbleere Zeile: ${[...halbleer]}; letzte Zellen leer: ${[...endeLeer]}`);
    g.pruefe(`${titel}: Name über zwei Zeilen einer Zelle als ein sicherer Vorschlag, ein Rechteck je Zeile`, !umbrochen.length && teile.size > 0,
      umbrochen.join(" | ") || [...teile].join(", "));
    if (sehr) g.pruefe(`${titel}: in allen Tabellen dieselben Vorschläge (Art und Sicherheit je Zelle)`, new Set(muster.values()).size === 1,
      [...new Set(muster.values())].map((m) => `${[...muster].filter(([, v]) => v === m).map(([k]) => k).join(", ")}: ${m}`).join(" ‖ "));
    g.pruefe(`${titel}: kein Platzhalter im Seitentext, jedes Element und sein Rechteck sitzen an ihrer Stelle, kein Rechteck über einer Nachbarzelle`,
      platzhalter === 0 && elemente > 200 && !verrutscht.length && !beruehrt.length, [...verrutscht, ...beruehrt.map((b) => `berührt Nachbarn: ${b}`)].join(" | ") || `${elemente} Elemente`);

    if (sehr) {
      // Kopf mit Lücken von 1,2 pt bei 10 pt (schmaler als 0,15 Schriftgrößen) aus Textelementen, Glyphen 0,5 breit:
      // Spaltengrenze nur, wenn mindestens zwei Zeilen darunter dort beginnen oder rechtsbündig enden (spaltenanfang)
      const el = (zeilen) => zeilen.flatMap((z, k) => z.filter(Boolean).map(([str, x]) => ({ str, dir: "ltr", width: str.length * 5, height: 10,
        transform: [10, 0, 0, 10, x, 800 - k * 14], fontName: "F", hasEOL: false })));
      const kopf = [["Station", 50], ["Zimmer", 86.2], ["Fallnummer", 117.4]];
      const faelle = [
        ["Anfänge bestätigt", [kopf, [["3B", 50], ["12", 86.2], ["4712801", 117.4]], [["4C", 50], null, ["4712802", 117.4]], [["2A", 50], ["07", 86.2], ["4712803", 117.4]]],
          "Station\tZimmer\tFallnummer\n3B\t12\t4712801\n4C\t\t4712802\n2A\t07\t4712803"],
        ["rechtsbündige Enden bestätigt", [kopf, [["3B", 50], ["12", 106.2], ["4712801", 132.4]], [["4C", 50], null, ["4712802", 132.4]], [["2A", 50], ["7", 111.2], ["4712803", 132.4]]],
          "Station\tZimmer\tFallnummer\n3B\t12\t4712801\n4C\t\t4712802\n2A\t7\t4712803"],
        ["nicht bestätigt: Kopf bleibt eine Zeile ohne Spalten", [kopf, [["3B", 50], ["12", 95], ["4712801", 140]], [["4C", 50], null, ["4712802", 140]], [["2A", 50], ["07", 95], ["4712803", 140]]],
          "StationZimmerFallnummer\n3B\t12\t4712801\n4C\t4712802\n2A\t07\t4712803"],
      ];
      const abweichend = faelle.flatMap(([name, z, soll]) => {
        const t = seitentextBauen(el(z), { breite: () => 500 });
        const passt = t.stuecke.every((x) => t.text.slice(x.start, x.start + x.element.str.length) === x.element.str);
        return t.text === soll && passt ? [] : [`${name}: ${JSON.stringify(t.text)}`];
      });
      g.pruefe("Sehr enge Spalten im Kopf (Lücke 0,12 Schriftgrößen): Spalte, wenn zwei Zeilen darunter dort beginnen oder rechtsbündig enden, sonst nicht",
        !abweichend.length, abweichend.join(" | "));
    }

    // Im Browser: Namen und Nummern aller Tabellen im gespeicherten Bild vollständig schwarz
    const [a, b] = await Promise.all([kontext(), kontext()]);
    const n = liste.length, seiten = Array.from({ length: n }, (_, k) => k + 1);
    await Promise.all([laden(a.p, sehr ? pdf.sehrEng : pdf.eng, n), laden(b.p, sehr ? pdf.sehrEngNur : pdf.engNur, n)]);
    await Promise.all([einstellen(a.p, 100, false), einstellen(b.p, 100, false)]);
    await vorschlagen(a.p, true);
    if (!sehr) await a.p.screenshot({ path: join(TMP, "sw-eng.png"), fullPage: true });
    await a.p.click(".sw-fertig");
    await bearbeiten(a.p, ...seiten.slice(1));
    const offen = [];
    for (const nr of seiten) {
      const [bild, nur] = await Promise.all([speichern(a.p, nr), speichern(b.p, nr)]);
      const d = durchgesickert(bild, nur);
      if (!d.gleichGross || d.tinte < 100 || d.offen) offen.push(`Seite ${nr}: ${d.offen} von ${d.tinte} Pixeln offen`);
    }
    g.pruefe(`${titel}, PNG 100 dpi: alle Tintenpixel der Namen und Nummern sind reines Schwarz`, !offen.length, offen.join(" | "));
    await Promise.all([a.zu(), b.zu()]);
  }

  // ---------- Leere Tabellenzellen (Nr. 19 an der Ursache): Regel wie im Anonymisierer und im Anonymitäts-Check ----------
  async function leereZellen() {
    const { seitentextBauen, stelleZuRechtecken } = await import("../src/schwaerzen/text.ts");
    const erkennung = await import("personendaten-erkennung");
    await erkennung.ladeWoerterbuecher();
    const doc = await getDocument({ data: new Uint8Array(readFileSync(pdf.leere)), verbosity: 0 }).promise;
    const seite = await doc.getPage(1), inhalt = await seite.getTextContent(), glyphen = await glyphenVon(seite);
    const st = seitentextBauen(inhalt.items.filter((x) => "str" in x), glyphen);
    const funde = erkennung.erkenneStufe1(st.text);
    const zeilen = st.text.split("\n");
    const falsch = [], verrutscht = [];
    let werte = 0;
    for (const k of [0, 1]) leereTabelle(k).forEach((zeile, r) => zeile.forEach((w, s) => {
      if (w === null || s === 4) return; // Bemerkungen sind keine Angaben
      werte++;
      const wo = `${k ? "Excel" : "Word"} Zeile ${r + 1} „${w}“`;
      // Richtige Spalte: so viele Tabulatoren davor, wie die Spalte Nummer hat (Zelle genau gleich dem Wert)
      const z = zeilen.find((x) => x.split("\t").includes(w));
      if (!z || z.split("\t").indexOf(w) !== s) falsch.push(`${wo}: Spalte ${z ? z.split("\t").indexOf(w) : "–"} statt ${s} (${JSON.stringify(z)})`);
      // Richtige Art
      const start = st.text.indexOf(z) + z.split("\t").slice(0, s).join("\t").length + (s ? 1 : 0);
      const f = funde.find((x) => x.start <= start && x.ende >= start + w.length);
      if (f?.typ !== LEERE_ARTEN[s] || f?.sicherheit === "unsicher") falsch.push(`${wo}: ${f ? `${f.typ} (${f.sicherheit})` : "kein Vorschlag"} statt ${LEERE_ARTEN[s]}`);
      if (!f) return;
      // Lage: dasselbe Rechteck wie für das Element allein, ohne die Tabulatoren davor
      const stueck = st.stuecke.find((x) => x.start <= f.start && x.start + x.element.str.length >= f.ende);
      const r1 = stelleZuRechtecken(st, f.start, f.ende, inhalt.styles, glyphen.breite);
      const r0 = stueck && stelleZuRechtecken({ text: stueck.element.str, stuecke: [{ ...stueck, start: 0 }] }, f.start - stueck.start, f.ende - stueck.start, inhalt.styles, glyphen.breite);
      if (!stueck || st.text.slice(stueck.start, stueck.start + stueck.element.str.length) !== stueck.element.str || JSON.stringify(r1) !== JSON.stringify(r0) || r1.length !== 1)
        verrutscht.push(`${wo}: ${JSON.stringify(r1)} statt ${JSON.stringify(r0)}`);
    }));
    g.pruefe("Leere Zellen (Word 10 pt mit Rahmen, Excel 6 pt ohne): jeder Wert in seiner Spalte (ein Tabulator je Spalte davor, auch am Zeilenanfang) und mit der Art seiner Spalte, sicher",
      werte === 30 && !falsch.length, falsch.join(" | ") || `${werte} Werte, ${funde.length} Vorschläge`);
    g.pruefe("Leere Zellen: Text → Koordinaten unverändert, jedes Rechteck genau wie für sein Element ohne Tabulatoren davor",
      werte === 30 && !verrutscht.length, verrutscht.join(" | ") || `${st.stuecke.length} Elemente`);

    // Gegenproben aus Textelementen (10 pt, Glyphen 0,5 breit): Hier gilt die Regel nicht, Text wie im Anonymisierer
    const el = (zeilen) => zeilen.flatMap((z, i) => z.filter(Boolean).map(([str, x]) => ({ str, dir: "ltr", width: str.length * 5, height: 10,
      transform: [10, 0, 0, 10, x, 800 - i * 14], fontName: "F", hasEOL: false })));
    const kopf = [["Name", 50], ["Personalnummer", 200], ["Fallnummer", 350]];
    const faelle = [
      ["Zwei Spalten: kein Tabulator vor dem Wert in der zweiten", [[["Name", 50], ["Fallnummer", 250]], [["Ludwig Brandstätter", 50], ["4712201", 250]], [null, ["4712202", 250]], [["Klara Birkenfeld", 50], ["4712203", 250]]],
        "Name\tFallnummer\nLudwig Brandstätter\t4712201\n4712202\nKlara Birkenfeld\t4712203"],
      ["Tabulator läge in einer Zelle: keine Tabelle", [kopf, [["Klara", 50], ["Birkenfeld", 110], ["4712302", 350]], [["Ludwig Brandstätter", 50], ["560411", 200], ["4712301", 350]], [["Paula Eschenbach", 50], ["560412", 200], ["4712303", 350]], [null, null, ["4712304", 350]]],
        "Name\tPersonalnummer\tFallnummer\nKlara\tBirkenfeld\t4712302\nLudwig Brandstätter\t560411\t4712301\nPaula Eschenbach\t560412\t4712303\n4712304"],
      ["Feldzeile beendet die Tabelle", [kopf, [["Ludwig Brandstätter", 50], ["560511", 200], ["4712501", 350]], [["Klara Birkenfeld", 50], ["560512", 200], ["4712502", 350]], [["Summe:", 50], ["2", 350]], [null, null, ["4712504", 350]]],
        "Name\tPersonalnummer\tFallnummer\nLudwig Brandstätter\t560511\t4712501\nKlara Birkenfeld\t560512\t4712502\nSumme:\t2\n4712504"],
      ["Kopf mit nur einer Zeile darunter: kein Tabulator für die leere erste Zelle", [kopf, [null, ["560711", 200], ["4712701", 350]]],
        "Name\tPersonalnummer\tFallnummer\n560711\t4712701"],
      ["Kopf und zwei Zeilen: Tabulatoren für leere Zellen", [kopf, [["Ludwig Brandstätter", 50], ["560611", 200], ["4712601", 350]], [null, null, ["4712602", 350]]],
        "Name\tPersonalnummer\tFallnummer\nLudwig Brandstätter\t560611\t4712601\n\t\t4712602"],
    ];
    const abweichend = faelle.flatMap(([name, z, soll]) => {
      const t = seitentextBauen(el(z), { breite: () => 500 });
      const passt = t.stuecke.every((s) => t.text.slice(s.start, s.start + s.element.str.length) === s.element.str);
      return t.text === soll && passt ? [] : [`${name}: ${JSON.stringify(t.text)}`];
    });
    g.pruefe("Leere Zellen, Gegenproben: zwei Spalten, Tabulator in einer Zelle, Feldzeile, Kopf mit einer Zeile ohne Tabulatoren für leere Zellen; Kopf mit zwei Zeilen mit",
      !abweichend.length, abweichend.join(" | "));

    // Im Browser: alle Namen, Nummern und Stationen im gespeicherten Bild vollständig schwarz
    const [a, b] = await Promise.all([kontext(), kontext()]);
    await Promise.all([laden(a.p, pdf.leere, 1), laden(b.p, pdf.leereNur, 1)]);
    await Promise.all([einstellen(a.p, 100, false), einstellen(b.p, 100, false)]);
    await vorschlagen(a.p, true);
    await a.p.click(".sw-fertig");
    const [bild, nur] = await Promise.all([speichern(a.p, 1), speichern(b.p, 1)]);
    const d = durchgesickert(bild, nur);
    g.pruefe("Leere Zellen, PNG 100 dpi: alle Tintenpixel der Namen, Nummern und Stationen sind reines Schwarz",
      d.gleichGross && d.tinte >= 100 && !d.offen, `${d.offen} von ${d.tinte} Pixeln offen`);
    await Promise.all([a.zu(), b.zu()]);
  }

  // ---------- Tabellen, die nicht sicher gelesen werden konnten (zweifelhafteTabellen, pdf-textaufbereitung 1.1.0, vollständig ab 1.1.1) ----------
  // tests/dateien/wieLeerzeichen.pdf stammt aus den Tests des Anonymitäts-Checks (auch in pdf-textaufbereitung,
  // test/pdf/check/): Kopf „Station Zimmer Fallnummer Telefon“ nur ein Leerzeichen auseinander, alle Angaben erfunden.
  async function zweifel() {
    const datei = join(PROJEKT, "tests/dateien/wieLeerzeichen.pdf");
    // In Node: Block über die ganze Tabelle direkt aus dem Paket (seit 1.1.1 auch mit spaltenOhneKopf vollständig, ohne
    // zweiten Aufruf in pdf-zu-bild): derselbe Block wie mit der strengen Regel, der Text bleibt, wie das Paket ihn liefert.
    // telefonRechts.pdf (ebenfalls aus dem Anonymitäts-Check): Mit 1.1.0 endete der Block dort vor der letzten Zeile.
    const { seitentextBauen } = await import("../src/schwaerzen/text.ts");
    const { textebeneBauen } = await import("pdf-textaufbereitung");
    const seitenlesen = async (f) => {
      const d = await getDocument({ data: new Uint8Array(readFileSync(f)), verbosity: 0 }).promise;
      const s = await d.getPage(1), els = (await s.getTextContent()).items.filter((x) => "str" in x);
      return { seite: s, elemente: els, glyphen: await glyphenVon(s) };
    };
    const { seite, elemente, glyphen } = await seitenlesen(datei);
    for (const [name, f, wer] of [["wieLeerzeichen.pdf", datei, "Ottokar Wiesengrund"], ["telefonRechts.pdf", join(PROJEKT, "tests/dateien/telefonRechts.pdf"), "Konrad Ulmenhof"]]) {
      const l = f === datei ? { elemente, glyphen } : await seitenlesen(f);
      const st = seitentextBauen(l.elemente, l.glyphen), streng = textebeneBauen(l.elemente, l.glyphen, { zellenZusammenfassen: true });
      const z = st.zweifelhafteTabellen, zs = streng.zweifelhafteTabellen;
      g.pruefe(`${name}: ein zweifelhafter Block vom Kopf bis zur letzten Zeile (mit „${wer}“), direkt aus dem Paket und gleich dem der strengen Regel; Text wie im Paket`,
        z.length === 1 && z[0].start === 0 && z[0].ende === st.text.length && z[0].art === "kopf" && st.text.slice(z[0].start, z[0].ende).includes(wer)
        && zs.length === 1 && zs[0].start === z[0].start && zs[0].ende === z[0].ende && streng.text === st.text,
        JSON.stringify(z) + " " + JSON.stringify(zs));
    }
    const mitBlock = [];
    for (const [name, datei] of Object.entries(pdf)) {
      const d = await getDocument({ data: new Uint8Array(readFileSync(datei)), verbosity: 0 }).promise;
      for (let nr = 1; nr <= d.numPages; nr++) {
        const s = await d.getPage(nr), els = (await s.getTextContent()).items.filter((x) => "str" in x);
        if (els.length && seitentextBauen(els, await glyphenVon(s)).zweifelhafteTabellen.length) mitBlock.push(`${name} S. ${nr}`);
      }
    }
    g.pruefe("Kein zweifelhafter Block auf den übrigen Test-PDFs (Tabellen, enge und sehr enge Tabellen, leere Zellen, Briefe)", !mitBlock.length, mitBlock.join(", "));

    // „Ottokar Wiesengrund“ auf der Seite (Anteile 0…1, etwas innerhalb der Glyphen)
    const [w, h] = [seite.view[2], seite.view[3]];
    const ottokar = elemente.find((e) => e.str.includes("Ottokar"));
    const [, , , gr, ox, oy] = ottokar.transform;
    const kasten = { x1: ox / w, x2: (ox + ottokar.width) / w, y1: 1 - (oy + 0.7 * gr) / h, y2: 1 - (oy - 0.15 * gr) / h };

    const { p, zu } = await kontext();
    await laden(p, datei, 1);
    await einstellen(p, 100, false);
    const original = await speichern(p, 1); // vor der Suche: nichts bekannt, nichts gesperrt
    await vorschlagen(p, true);
    const karte = await p.$$eval(".sw-tabelle", (l) => l.map((k) => ({ text: k.textContent, knoepfe: [...k.querySelectorAll("button")].map((b) => b.textContent), erste: k === k.parentElement.parentElement.firstElementChild?.firstElementChild })));
    const flaeche = await p.$$eval(".sw-zweifel", (l) => l.map((d) => ({ farbe: getComputedStyle(d).outlineColor, hg: getComputedStyle(d).backgroundColor, klick: getComputedStyle(d).pointerEvents })));
    g.pruefe("Block im Editor: Fläche in eigener Farbe (Violett, nicht Gelb), Karte ganz oben in der Leiste mit Warnung und zwei Entscheidungen",
      karte.length === 1 && karte[0].erste && karte[0].text.includes("Diese Tabelle konnte nicht sicher gelesen werden. Namen darin können fehlen. Bitte prüfen.")
      && karte[0].knoepfe.join("|") === "Ganzen Block schwärzen|Geprüft, so lassen"
      && flaeche.length === 1 && flaeche[0].farbe === "rgb(124, 58, 237)" && /124, 58, 237/.test(flaeche[0].hg) && flaeche[0].klick === "none",
      JSON.stringify({ karte, flaeche }));
    await p.screenshot({ path: join(TMP, "sw-zweifel-editor.png") });
    const unsicher = await p.$$eval(".sw-rechteck.unsicher", (l) => l.length);
    const pruefen = await p.textContent(".sw-pruefen");
    g.pruefe("„Unsichere prüfen“ zählt den offenen Block mit und springt zuerst zu ihm (Stelle 0)", pruefen === `Unsichere prüfen (${unsicher + 1})` && unsicher > 0, pruefen);
    await p.click(".sw-pruefen");
    await p.waitForSelector(".sw-tabelle.gewaehlt");
    g.pruefe("Sprung zum Block: Karte und Fläche hervorgehoben, Warnung in der Beschreibung", (await p.$$(".sw-zweifel.gewaehlt")).length === 1 && (await p.textContent(".sw-info")).includes("nicht sicher gelesen"),
      await p.textContent(".sw-info"));
    await p.click(".sw-fertig");
    g.pruefe("Kachel sagt, was fehlt", ((await p.textContent(".sw-kachelhinweis")) ?? "").includes("Tabelle noch nicht geprüft"), await p.textContent(".sw-kachelhinweis"));

    // Speichern und Kopieren gesperrt: Meldung, was fehlt, Editor springt zum Block, Fokus auf der ersten Entscheidung
    let downloads = 0;
    p.on("download", () => downloads++);
    const gesperrt = [];
    for (const [name, klick] of [["Als PNG speichern", () => p.locator(".kachel").first().getByText("Als PNG speichern").click()], ["Alle Seiten speichern", () => p.click("#alleSpeichern")],
      ["Kopieren", () => p.locator(".kachel").first().getByRole("button", { name: /kopieren/i }).click()]]) {
      await frei(p);
      await klick();
      await p.waitForSelector(".sw-dialog[open] .sw-tabelle.gewaehlt");
      const info = await p.textContent(".sw-info"), fokus = await p.evaluate(() => document.activeElement?.textContent);
      if (!info.startsWith("Noch nicht möglich: Eine Tabelle auf Seite 1 ist nicht geprüft.") || fokus !== "Ganzen Block schwärzen") gesperrt.push(`${name}: ${info.slice(0, 80)} · Fokus ${fokus}`);
      await p.keyboard.press("Escape");
    }
    await frei(p);
    await p.waitForTimeout(500);
    const meldung = await p.textContent("#meldung").catch(() => "");
    g.pruefe("Speichern, Alle Seiten speichern und Kopieren gesperrt: nichts heruntergeladen, Editor zeigt den Block, Fokus auf „Ganzen Block schwärzen“",
      !gesperrt.length && downloads === 0, gesperrt.join(" | ") || `${downloads} Downloads · ${meldung}`);

    // „Ganzen Block schwärzen“: Fläche wird schwarz, Speichern geht, „Ottokar Wiesengrund“ im PNG rein schwarz
    await oeffnen(p, 1);
    await p.locator(".sw-tabelle").getByRole("button", { name: "Ganzen Block schwärzen" }).click();
    const nachher = await p.textContent(".sw-pruefen");
    const eintrag = await p.locator(".sw-zeile.block b").allTextContents();
    g.pruefe("Nach „Ganzen Block schwärzen“: Eintrag „Tabelle, ganz geschwärzt“, ein offener Block weniger, Karte mit „Entscheidung ändern“",
      nachher === `Unsichere prüfen (${unsicher})` && eintrag.length === 1 && eintrag[0].endsWith("Tabelle, ganz geschwärzt")
      && (await p.locator(".sw-tabelle button").allTextContents()).join() === "Entscheidung ändern", `${nachher} · ${eintrag}`);
    await p.click(".sw-fertig");
    const bild = await speichern(p, 1);
    let tinte = 0;
    for (let y = Math.ceil(kasten.y1 * original.h); y < Math.floor(kasten.y2 * original.h); y++) for (let x = Math.ceil(kasten.x1 * original.w); x < Math.floor(kasten.x2 * original.w); x++) if (dunkel(original, x, y, 160)) tinte++;
    g.pruefe("PNG 100 dpi: „Ottokar Wiesengrund“ ganz schwarz (vorher Schrift an dieser Stelle)", tinte > 50 && nurSchwarz(bild, kasten) && !nurSchwarz(original, kasten), `${tinte} Tintenpixel vorher`);

    // „Entscheidung ändern“ → wieder gesperrt; „Geprüft, so lassen“ → Speichern geht, der Block bleibt lesbar
    await oeffnen(p, 1);
    await p.locator(".sw-tabelle").getByRole("button", { name: "Entscheidung ändern" }).click();
    g.pruefe("„Entscheidung ändern“: Block wieder offen, die Schwärzung der Fläche ist weg", (await p.locator(".sw-tabelle button").allTextContents()).join("|") === "Ganzen Block schwärzen|Geprüft, so lassen"
      && !(await p.$(".sw-zeile.block")));
    // Englische Fassung der Texte, wenn die Seite als englisch ausgezeichnet ist
    await p.evaluate(() => { document.documentElement.lang = "en"; });
    await p.click(".sw-fertig");
    await oeffnen(p, 1); // zeichnet die Leiste neu
    const englisch = await p.$eval(".sw-tabelle", (k) => k.textContent);
    await p.evaluate(() => { document.documentElement.lang = "de"; });
    await p.click(".sw-fertig");
    await oeffnen(p, 1);
    g.pruefe("Englische Texte: Warnung und Entscheidungen ohne Fachbegriffe", englisch.includes("This table could not be read reliably. Names in it may be missing. Please check.")
      && englisch.includes("Black out whole block") && englisch.includes("Checked, leave as is"), englisch);
    await p.locator(".sw-tabelle").getByRole("button", { name: "Geprüft, so lassen" }).click();
    await p.click(".sw-fertig");
    const gelassen = await speichern(p, 1);
    g.pruefe("„Geprüft, so lassen“: Speichern geht, „Ottokar Wiesengrund“ bleibt lesbar, kein Hinweis mehr an der Kachel",
      !nurSchwarz(gelassen, kasten) && !((await p.textContent(".sw-kachelhinweis").catch(() => "")) ?? "").includes("Tabelle"));
    await p.screenshot({ path: join(TMP, "sw-zweifel.png") });
    await zu();

    // telefonRechts.pdf im Browser: Sperre greift, „Ganzen Block schwärzen“ deckt auch die letzte Zeile („Konrad Ulmenhof“)
    {
      const tr = join(PROJEKT, "tests/dateien/telefonRechts.pdf"), l = await seitenlesen(tr);
      const [tw, th] = [l.seite.view[2], l.seite.view[3]], konrad = l.elemente.find((e) => e.str.includes("Konrad"));
      const [, , , kg, kx, ky] = konrad.transform;
      const kk = { x1: kx / tw, x2: (kx + konrad.width) / tw, y1: 1 - (ky + 0.7 * kg) / th, y2: 1 - (ky - 0.15 * kg) / th };
      const { p, zu } = await kontext();
      await laden(p, tr, 1);
      await einstellen(p, 100, false);
      const vorher = await speichern(p, 1);
      await vorschlagen(p, true);
      await p.click(".sw-fertig");
      let geladen = 0;
      p.on("download", () => geladen++);
      await frei(p);
      await p.locator(".kachel").first().getByText("Als PNG speichern").click();
      await p.waitForSelector(".sw-dialog[open] .sw-tabelle.gewaehlt");
      const info = await p.textContent(".sw-info");
      await p.waitForTimeout(300);
      g.pruefe("telefonRechts.pdf: Speichern gesperrt, Editor zeigt den Block", info.startsWith("Noch nicht möglich: Eine Tabelle auf Seite 1 ist nicht geprüft.") && geladen === 0, `${info.slice(0, 90)} · ${geladen}`);
      await p.locator(".sw-tabelle").getByRole("button", { name: "Ganzen Block schwärzen" }).click();
      await p.click(".sw-fertig");
      const bild = await speichern(p, 1);
      g.pruefe("telefonRechts.pdf: nach „Ganzen Block schwärzen“ ist die letzte Zeile („Konrad Ulmenhof“) im PNG ganz schwarz", nurSchwarz(bild, kk) && !nurSchwarz(vorher, kk));
      await zu();
    }
  }

  // ---------- Neue Stufe passwort-kontext:unbestaetigt (personendaten-erkennung 1.6.1) ----------
  async function passwort() {
    const { sicherheitVon } = await import("../src/schwaerzen/texte.ts");
    const stufen = [["sicher", "sicher"], ["wahrscheinlich", "wahrscheinlich"], ["unsicher", "unsicher"], [undefined, "unsicher"], ["passwort-kontext:unbestaetigt", "unsicher"], ["fraglich", "unsicher"]];
    g.pruefe("Unbekannte und künftige Stufen gelten als unsicher, nie als „nicht vorschlagen“", stufen.every(([a, b]) => sicherheitVon(a) === b));
    const { p, zu } = await kontext();
    await laden(p, pdf.passwort, 1);
    await vorschlagen(p, true);
    const r = await p.$$eval(".sw-rechteck", (l) => l.map((d) => ({ title: d.title, unsicher: d.classList.contains("unsicher"), aus: d.classList.contains("aus"), rand: getComputedStyle(d).boxShadow })));
    const wort = r.filter((x) => x.title.includes("Passwort"));
    g.pruefe(`„Das Passwort ist ${PASSWORT.wort}“: vorgeschlagen und vorausgewählt, gelber Rand, verständliche Begründung mit „(Sicherheit: unsicher)“`,
      wort.length === 1 && wort[0].unsicher && !wort[0].aus && /255, 214, 10/.test(wort[0].rand) && /vielleicht ein Passwort.*\(Sicherheit: unsicher\)$/.test(wort[0].title)
      && r.some((x) => x.title.includes("Herr") && !x.unsicher), JSON.stringify(r.map((x) => x.title)));
    await zu();
  }

  // ---------- Neu in personendaten-erkennung 1.5.0: Berufe, Einrichtungen, Stationen, Durchwahl, ungefähre Daten ----------
  async function neu150() {
    const { seitentextBauen, stelleZuRechtecken } = await import("../src/schwaerzen/text.ts");
    const erkennung = await import("personendaten-erkennung");
    await erkennung.ladeWoerterbuecher();
    const doc = await getDocument({ data: new Uint8Array(readFileSync(pdf.neu150)), verbosity: 0 }).promise;
    const seite = await doc.getPage(1), inhalt = await seite.getTextContent(), glyphen = await glyphenVon(seite);
    const st = seitentextBauen(inhalt.items.filter((x) => "str" in x), glyphen);
    const falsch = [], verrutscht = [], frei = [];
    g.pruefe("v1.5.2: die erste Zeile bricht im PDF nach „zuletzt“ um, der Beruf steht am Anfang der nächsten Zeile",
      st.text.includes("zuletzt\nGärtnermeisterin."), JSON.stringify(st.text.slice(st.text.indexOf("zuletzt"), st.text.indexOf("zuletzt") + 26)));
    for (const [art, spalte] of [["medizin", 1], ["allgemein", 2]]) {
      const funde = erkennung.erkenneStufe1(st.text, { kontext: art });
      for (const zeile of NEU_150) {
        const [wert, , , sicherheit] = zeile, typ = zeile[spalte];
        const f = funde.find((x) => x.text.replace(/\s+/g, " ") === wert);
        if (!f || f.typ !== typ || f.sicherheit !== sicherheit) { falsch.push(`${art} „${wert}“: ${f ? `${f.typ} (${f.sicherheit})` : "kein Vorschlag"} statt ${typ} (${sicherheit})`); continue; }
        // Lage: ein Rechteck auf der Grundlinie, innerhalb der Elemente, auf die die Stelle fällt
        const el = st.stuecke.filter((s) => s.start < f.ende && s.start + s.element.str.length > f.start).map((s) => s.element);
        const r = stelleZuRechtecken(st, f.start, f.ende, inhalt.styles, glyphen.breite);
        const sitzt = r.length === 1 && el.length && el.every((e) => {
          const [, , , d, x, y] = e.transform;
          return r[0].y1 <= y && r[0].y1 >= y - 0.45 * d && r[0].y2 >= y + 0.6 * d;
        }) && r[0].x1 >= Math.min(...el.map((e) => e.transform[4])) - 2 && r[0].x2 <= Math.max(...el.map((e) => e.transform[4] + e.width)) + 2
          && r[0].x2 - r[0].x1 < wert.length * 10; // nicht die ganze Zeile
        if (!sitzt) verrutscht.push(`${art} „${wert}“: ${JSON.stringify(r)}`);
      }
      for (const w of FREI_150) {
        const k = st.text.indexOf(w);
        const f = funde.find((x) => x.start < k + w.length && x.ende > k);
        if (k < 0 || f) frei.push(`${art} „${w}“: ${k < 0 ? "nicht im Text" : `${f.typ} „${f.text}“`}`);
      }
    }
    g.pruefe("v1.5.0 und v1.5.2, Verlaufsnotiz: Berufe (auch „zuletzt⏎Gärtnermeisterin“), Arbeitgeber, Einrichtung, Station „G 3 B“, Durchwahl, „Mitte Januar 2027“, Initialen, Probennummer mit Art und Sicherheit, in beiden Arten des Dokuments",
      !falsch.length, falsch.join(" | ") || `${NEU_150.length} Stellen je Art`);
    g.pruefe("v1.5.0: keine falschen Treffer bei „Nichtraucher“, „Haus der Tochter“, „Mitte des Monats“, „auf der 7“, „Raucher“, „Diabetiker“", !frei.length, frei.join(" | "));
    g.pruefe("v1.5.0: jedes neue Rechteck auf seiner Zeile und nur über der Stelle, auch bei Stellen mit Leerzeichen („G 3 B“, „LB 2207-118“)", !verrutscht.length, verrutscht.join(" | "));

    // Im Browser: alle Stellen im gespeicherten Bild vollständig schwarz (Vorgabe „Medizinisch“)
    const [a, b] = await Promise.all([kontext(), kontext()]);
    await Promise.all([laden(a.p, pdf.neu150, 1), laden(b.p, pdf.neu150Nur, 1)]);
    await Promise.all([einstellen(a.p, 100, false), einstellen(b.p, 100, false)]);
    await vorschlagen(a.p, true);
    await a.p.click(".sw-fertig");
    const [bild, nur] = await Promise.all([speichern(a.p, 1), speichern(b.p, 1)]);
    const d = durchgesickert(bild, nur);
    g.pruefe("v1.5.0, PNG 100 dpi: alle Tintenpixel der neuen Stellen sind reines Schwarz", d.gleichGross && d.tinte >= 100 && !d.offen, `${d.offen} von ${d.tinte} Pixeln offen`);
    await Promise.all([a.zu(), b.zu()]);
  }

  try {
    // Jeder Typ des Pakets hat eine eigene Bezeichnung (tsc prüft das schon über Record<ErsetzTyp, string>; hier zur Laufzeit)
    const { ERSETZ_TYPEN } = await import("personendaten-erkennung");
    const { typName } = await import("../src/schwaerzen/texte.ts");
    const namen = ERSETZ_TYPEN.map((t) => typName(t));
    const ohne = ERSETZ_TYPEN.filter((t) => (typName(t) === t && t !== "IBAN") || !typName(t).trim()); // typName fällt sonst auf den Typ zurück; „IBAN“ heißt so
    g.pruefe(`Jeder der ${ERSETZ_TYPEN.length} Typen aus personendaten-erkennung hat eine Bezeichnung, keine doppelt (auch KONTONUMMER)`,
      !ohne.length && new Set(namen).size === namen.length && ERSETZ_TYPEN.includes("KONTONUMMER"), ohne.join(", ") || namen.join(" | "));
    g.pruefe("Bezeichnungen wie im Anonymitäts-Check: „Straße, Postfach“, „Auftrags- oder Labornummer“, Personen als „Person (…)“",
      typName("ADRESSE") === "Straße, Postfach" && typName("AUFTRAGSNUMMER") === "Auftrags- oder Labornummer" && typName("PATIENT") === "Person (Patient, Betroffene)"
      && ["ANGEHOERIGER", "ARZT", "PFLEGE", "PERSONAL", "PERSON"].every((t) => typName(t).startsWith("Person (")));
    const paket = JSON.parse(readFileSync(join(PROJEKT, "node_modules/personendaten-erkennung/package.json"), "utf8")).version;
    g.pruefe("personendaten-erkennung installiert in Version 1.6.2", paket === "1.6.2", paket);
    const aufbereitung = JSON.parse(readFileSync(join(PROJEKT, "node_modules/pdf-textaufbereitung/package.json"), "utf8")).version;
    g.pruefe("pdf-textaufbereitung installiert in Version 1.1.1", aufbereitung === "1.1.1", aufbereitung);
    const quelle = readFileSync(join(PROJEKT, "src/schwaerzen/vorschlaege.ts"), "utf8");
    const ops = [...quelle.match(/OPS = \{([^}]*)\}/)[1].matchAll(/(\w+): (\d+)/g)];
    g.pruefe("OPS-Nummern (Glyphenbreiten und Unterschneidung) stimmen mit der installierten pdf.js-Version überein", ops.length === 11 && ops.every(([, k, v]) => PDFJS_OPS[k] === Number(v)));
    const lauf = async (name, fn) => {
      try { await fn(); } catch (e) { g.pruefe(`${name}: läuft durch`, false, String(e.message).split("\n").slice(0, 3).join(" ")); }
    };
    // Höchstens fünf Abschnitte zugleich, damit der Rechner nicht überlastet und nichts nur aus Zeitnot scheitert
    await Promise.all([lauf("Druck-PDF", druck), lauf("Sonderfälle", sonderfaelle), lauf("Schalten", schalten), lauf("Von Hand", vonHand), lauf("Arztbrief", arztbrief)]);
    await Promise.all([
      ...["hell"].flatMap((s) => [375, 1280].map((b) => lauf(`Bedienung ${s} ${b}`, () => bedienung(s, b)))),
      lauf("Nachladen", nachladen),
    ]);
    await Promise.all([lauf("Fehlerfall", fehlerfall), lauf("Unterbrechen", unterbrechen), lauf("Ränder", raender), lauf("Lebenslauf", lebenslauf), lauf("Ohne Funde", ohneFunde), lauf("Warnung", warnung)]);
    await Promise.all([lauf("Neu in 1.5.0", neu150), lauf("Sehr enge Tabellen", () => engeTabellen(true))]);
    await Promise.all([lauf("Tabelle", tabelle), lauf("Enge Tabellen", () => engeTabellen()), lauf("Sicherheit", sicherheit), lauf("Leere Zellen", leereZellen)]);
    await Promise.all([lauf("Zweifelhafte Tabellen", zweifel), lauf("Passwort", passwort)]);
    g.pruefe("Keine CSP-Verstöße und Skriptfehler", !befunde.fehler.length, befunde.fehler.join(" | "));
    g.pruefe("Keine Anfragen an andere Adressen", !befunde.fremd.length, befunde.fremd.join(", "));
    const falsch = server.protokoll.filter((a) => a.status !== 200 && a.status !== 0);
    g.pruefe("Server: keine fehlenden Dateien", !falsch.length, JSON.stringify(falsch));
  } finally {
    await browser.close();
    await server.schliessen();
  }
  return g;
}
