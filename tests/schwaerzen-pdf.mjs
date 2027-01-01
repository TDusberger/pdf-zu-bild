// Test-PDFs für das Schwärzen. Alle Personen und Angaben sind erfunden.
//  - Edge-Druck (eingebettete Teilschriften): voll; „nur“ (dieselbe Seite, aber alles andere weiß: zeigt genau die
//    Pixel, die abgedeckt sein müssen); „text“ (alles andere unsichtbar: nur diese Wörter in der Textebene)
//  - von Hand geschriebenes PDF (Helvetica): Zeichenabstand, Wortabstand, Schriftbreite, gedrehte Seite, Formularfeld
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TMP } from "./hilfen.mjs";

export const ANGABEN = [
  "Ludwig Brandstätter", "14.03.1958", "Lindenweg 12", "34117", "Kassel", "0561 1234567", "4711882", "DE02 1203 0000 0000 2020 51", "03.02.2026", "Brandstätter",
];
const p = (t) => `<span class="p">${t}</span>`;
const zeile = (name, wert) => `<div><span class="f">${name}</span>${wert}</div>`;
const SEITEN = `<h1>Entlassungsbericht</h1>
  ${zeile("Name:", p("Ludwig Brandstätter"))}${zeile("Geburtsdatum:", p("14.03.1958"))}
  ${zeile("Anschrift:", `${p("Lindenweg 12")}, ${p("34117")} ${p("Kassel")}`)}${zeile("Telefon:", p("0561 1234567"))}
  ${zeile("Fallnummer:", p("4711882"))}${zeile("IBAN:", p("DE02 1203 0000 0000 2020 51"))}
  <p>Sehr geehrte Kollegin, sehr geehrter Kollege, wir berichten über Herrn ${p("Ludwig")}<br>${p("Brandstätter")}, der sich am ${p("03.02.2026")} in der Ambulanz vorstellte.</p>
  <p class="j">Der Patient klagte seit drei Tagen über Husten und Fieber. Die Blutwerte waren unauffällig, daher wurde Herr ${p("Brandstätter")} am selben Tag wieder entlassen. Eine Kontrolle wurde empfohlen, falls die Beschwerden anhalten.</p>
  <div class="u"></div><p>Verlauf: Herr ${p("Brandstätter")} erschien zur Kontrolle und war beschwerdefrei.</p>
  <div class="u"></div><div class="bild"></div>`;

// Lebenslauf im üblichen Aufbau: Name allein als Überschrift, Kontaktzeile, Zeitraum links, Arbeitgeber und Ort rechts
const LEBENSLAUF = `<h1>Henrike Falkenrath</h1><h2>Dr. med. Henrike Falkenrath, Fachärztin für Innere Medizin</h2>
  <p>Ahornstraße 27, 35037 Marburg<br>Telefon 06421 5550123 · Mobil 0151 23456789<br>henrike.falkenrath@example.org</p>
  <h3>Persönliche Angaben</h3>
  ${zeile("Geburtsdatum", "22.07.1984")}${zeile("Geburtsort", "Gießen")}${zeile("Familienstand", "verheiratet, zwei Kinder")}${zeile("Staatsangehörigkeit", "deutsch")}
  <h3>Berufserfahrung</h3>
  ${zeile("04/2019 – heute", "Oberärztin, Krankenhaus Lahnblick, Marburg")}${zeile("01/2013 – 03/2019", "Assistenzärztin, Klinik am Schlosspark, Kassel")}
  ${zeile("2011 – 2012", "Wissenschaftliche Mitarbeiterin, Institut Rosenhain, Gießen")}
  <h3>Ausbildung</h3>
  ${zeile("10/2004 – 11/2010", "Medizinstudium, Philipps-Universität Marburg")}${zeile("2003", "Abitur, Elisabethschule Marburg")}
  <h3>Referenz</h3><p>Prof. Dr. Joachim Wendelstein, Krankenhaus Lahnblick</p>
  <p>Marburg, 12.01.2026</p><p>Henrike Falkenrath</p>`;

// Gegentest im Stil eines Arztbriefs: Fachabteilungen, „Rückenschule“ und die Sozialanamnese sind keine Personendaten
// („Nichtraucher“ nach „2 Kinder“ war bis 1.5.0 eine unsichere Angehörige)
export const ARZTBRIEF_FREI = ["Innere Medizin", "Pathologie", "Rückenschule", "verheiratet", "Kinder", "Nichtraucher"];
const ARZTBRIEF = `<h1>Klinik für Innere Medizin</h1><p>Krankenhaus Lahnblick · Ahornstraße 27 · 35037 Marburg</p><h2>Arztbrief</h2>
  <p>Sehr geehrte Frau Kollegin,<br>wir berichten über Herrn Ludwig Brandstätter, geb. 14.03.1958, der vom 02.02.2026 bis 05.02.2026 bei uns stationär behandelt wurde.</p>
  <p>Diagnosen: Lumbago, arterielle Hypertonie.</p>
  <p>Sozialanamnese: verheiratet, 2 Kinder, Nichtraucher, lebt mit seiner Ehefrau im eigenen Haus.</p>
  <p>Histologie (Institut für Pathologie): kein Anhalt für Malignität.</p>
  <p>Empfehlung: Teilnahme an einer Rückenschule, Wiedervorstellung in der Klinik für Innere Medizin in sechs Wochen.</p>
  <p>Mit freundlichen Grüßen<br>Dr. med. Joachim Wendelstein</p>`;

// Tabelle Name/Personalnummer/Fallnummer (personendaten-erkennung 1.3.0: Werte bekommen den Typ ihrer Spalte), darunter
// die neuen Fälle KONTONUMMER (Konto, BLZ) und VORGANGSNUMMER (Kundennummer)
export const TABELLE = [["Ludwig Brandstätter", "483920", "4711882"], ["Henrike Falkenrath", "519034", "4711883"]];
export const TABELLE_ZUSATZ = { konto: "1234567890", blz: "37040044", kunde: "884213" };
const TABELLENSEITE = `<h1>Belegungsliste</h1>
  <table><tr><th>Name</th><th>Personalnummer</th><th>Fallnummer</th></tr>
  ${TABELLE.map((z) => `<tr>${z.map((w) => `<td>${w}</td>`).join("")}</tr>`).join("")}</table>
  <p>Erstattung auf Konto ${TABELLE_ZUSATZ.konto}, BLZ ${TABELLE_ZUSATZ.blz}.</p><p>Kundennummer ${TABELLE_ZUSATZ.kunde}</p>`;

// Enge Tabellen wie aus Word (linksbündig, 11 pt) und Excel (Zahlen rechtsbündig, 10 pt): je Seite eine Art und ein
// Spaltenabstand, einmal mit und einmal ohne Rahmenlinien. Leere Zellen, eine Zeile nur mit Namen, ein umbrochener Name
// und mehrzeilige Bemerkungen. Jede Tabelle hat eigene Nummern; „nur“ zeigt allein Namen und Nummern.
export const ENGE_SEITEN = [6, 10, 20].flatMap((abstand) => ["word", "excel"].map((art) => ({ abstand, art })));
// Sehr enge Spalten (2 bis 12 pt, wie Anonymisierer-Auftrag 31): eigene PDF, Seiten zählen nach ENGE_SEITEN weiter
// (eigene Nummern je Tabelle, siehe engeTabelle).
export const SEHR_ENGE_SEITEN = [2, 4, 6, 12].flatMap((abstand) => ["word", "excel"].map((art) => ({ abstand, art })));
const NAMEN = ["Ludwig Brandstätter", "Henrike Falkenrath", "Klara Birkenfeld", "Paula Eschenbach", "Yasemin Oberreit"];
/** Zeilen einer Tabelle: [Name, Personalnummer, Fallnummer, Bemerkung]; null = leere Zelle. */
export function engeTabelle(seite, rahmen) {
  const n = seite * 2 + (rahmen ? 1 : 0), pnr = (k) => String(480000 + n * 1000 + k * 37), fnr = (k) => String(4711000 + n * 100 + k);
  return [
    [NAMEN[0], pnr(1), fnr(1), "Kontrolle in<br>sechs Wochen"],
    [NAMEN[1], pnr(2), null, null],
    [NAMEN[2], null, null, null], // nur eine Zelle gefüllt (personendaten-erkennung Nr. 18)
    [NAMEN[3], null, fnr(4), "Visite<br>am Montag"], // leere Mitte
    ["Yasemin<br>Oberreit", pnr(5), fnr(5), null], // Name umbrochen: Word und Edge schreiben die Zelle ganz, dann die nächste
  ];
}
function engeSeite({ abstand, art }, seite, nur) {
  const tabelle = (rahmen) => `<table class="${rahmen ? "r" : ""}"><tr><th>Name</th><th>Personalnummer</th><th>Fallnummer</th><th>Bemerkung</th></tr>
    ${engeTabelle(seite, rahmen).map((z) => `<tr>${z.map((w, s) => `<td class="${s === 0 ? "n" : s < 3 ? "z" : ""}">${w === null ? "" : s < 3 ? w.split("<br>").map((t) => `<span class="p">${t}</span>`).join("<br>") : w}</td>`).join("")}</tr>`).join("")}</table>`;
  const s = `.s${seite}`; // Stile nur für diese Seite
  return `<style>@page{size:A4;margin:20mm}body{margin:0}${s}{font:${art === "excel" ? 10 : 11}pt Arial;color:#000;break-after:page}
    ${s} table{border-collapse:collapse;margin:4mm 0 10mm}${s} th,${s} td{padding:0 ${abstand / 2}pt;text-align:left;vertical-align:top}
    ${art === "excel" ? `${s} td.z{text-align:right}` : ""}
    ${s} table.r td,${s} table.r th{border:0.5pt solid ${nur ? "#fff" : "#000"}}${nur ? "*{color:#fff} .p{color:#000}" : ""}</style>
    <h1>Belegungsliste (${art === "excel" ? "wie Excel" : "wie Word"}, ${abstand} pt)</h1><p>Mit Rahmenlinien:</p>${tabelle(true)}<p>Ohne Rahmenlinien:</p>${tabelle(false)}`;
}

// Leere Zellen (Nr. 19 an der Ursache): fünf Spalten, viele Zeilen mit nur einer oder zwei gefüllten Zellen, auch
// leere Zellen am Zeilenanfang. Einmal wie Word (11 pt, 10 pt Abstand, Rahmen), einmal wie Excel (10 pt, 6 pt Abstand,
// Zahlen rechtsbündig, ohne Rahmen). Alle Werte erfunden und je Tabelle verschieden.
export const LEERE_SPALTEN = ["Name", "Personalnummer", "Fallnummer", "Station", "Bemerkung"];
/** Art je Spalte, wie personendaten-erkennung sie mit dem Kopf vergibt; null = kein Vorschlag erwartet. */
export const LEERE_ARTEN = ["PATIENT", "PERSONALNUMMER", "FALLNUMMER", "STATION", null];
export function leereTabelle(k) {
  const p = (n) => String(560000 + k * 1000 + n * 41), f = (n) => String(4712000 + k * 100 + n);
  const namen = [["Ludwig Brandstätter", "Klara Birkenfeld", "Henrike Falkenrath"], ["Paula Eschenbach", "Yasemin Oberreit", "Konrad Ulmenhof"]][k];
  const st = [["4C", "3B", "2A"], ["5D", "1E", "6F"]][k];
  return [
    [namen[0], p(1), f(1), st[0], "Kontrolle"],
    [null, p(2), null, null, null], // nur Personalnummer
    [null, null, f(3), null, null], // nur Fallnummer
    [null, null, null, st[1], null], // nur Station
    [namen[1], null, null, null, "Visite"], // Name und Bemerkung, dazwischen drei leere Zellen
    [null, p(6), f(6), null, null],
    [null, null, f(7), null, "Rückruf"],
    [namen[2], p(8), f(8), st[2], null],
  ];
}
function leereSeite(nur) {
  const tabelle = (k) => `<table class="t${k}"><tr>${LEERE_SPALTEN.map((s) => `<th>${s}</th>`).join("")}</tr>
    ${leereTabelle(k).map((z) => `<tr>${z.map((w, s) => `<td class="${s > 0 && s < 3 ? "z" : ""}">${w === null ? "" : s < 4 ? `<span class="p">${w}</span>` : w}</td>`).join("")}</tr>`).join("")}</table>`;
  return `<style>@page{size:A4;margin:20mm}body{margin:0;color:#000}table{border-collapse:collapse;margin:4mm 0 12mm}th,td{text-align:left;vertical-align:top}
    .t0{font:11pt Arial}.t0 th,.t0 td{padding:0 5pt;border:0.5pt solid ${nur ? "#fff" : "#000"}}
    .t1{font:10pt Arial}.t1 th,.t1 td{padding:0 3pt}.t1 td.z{text-align:right}${nur ? "*{color:#fff} .p{color:#000}" : ""}</style>
    <h1 style="font:16pt Arial">Belegung mit leeren Zellen</h1><p style="font:11pt Arial">Wie Word:</p>${tabelle(0)}<p style="font:11pt Arial">Wie Excel:</p>${tabelle(1)}`;
}

// Neu in personendaten-erkennung 1.5.0 (erfundene Verlaufsnotiz): [Stelle, Typ medizinisch, Typ allgemein, Sicherheit].
// v1.4.2 fand davon nur „Orgelbauerin“, „Marlene Quastberg“ und Teile von „Mitte Januar 2027“ und „LB 2207-118“.
// Erst seit 1.5.2: „Lageristin“ nach „früher“ und „Gärtnermeisterin“ nach dem Umbruch hinter „zuletzt“ (die erste Zeile ist so
// lang, dass sie im PDF genau dort umbricht; der Test prüft das).
export const NEU_150 = [
  ["Lageristin", "BERUF", "BERUF", "wahrscheinlich"],
  ["Spedition Ostermann", "ARBEITGEBER", "ARBEITGEBER", "wahrscheinlich"],
  ["Gärtnermeisterin", "BERUF", "BERUF", "wahrscheinlich"],
  ["Orgelbauerin", "BERUF", "BERUF", "sicher"],
  ["Residenz Am Lindenpark", "EINRICHTUNG", "EINRICHTUNG", "wahrscheinlich"],
  ["G 3 B", "STATION", "STATION", "sicher"],
  ["4471", "TELEFON", "TELEFON", "sicher"],
  ["Mitte Januar 2027", "DATUM", "DATUM", "wahrscheinlich"],
  ["K.M.", "PATIENT", "PERSON", "wahrscheinlich"],
  ["Radiologie am Markt Speyer", "EINRICHTUNG", "EINRICHTUNG", "wahrscheinlich"],
  ["LB 2207-118", "AUFTRAGSNUMMER", "AUFTRAGSNUMMER", "sicher"],
  ["Marlene Quastberg", "PERSON", "PERSON", "unsicher"],
];
/** Gegenbeispiele aus den Änderungen von 1.5.0: dürfen nicht vorgeschlagen werden. */
export const FREI_150 = ["Nichtraucher", "Haus der Tochter", "Mitte des Monats", "auf der 7", "Raucher", "Diabetiker"];
function seite150(nur) {
  const p = (t) => NEU_150.some(([w]) => w === t) ? `<span class="p">${t}</span>` : t;
  return `<style>@page{size:A4;margin:20mm}body{margin:0;font:10pt Arial;color:#000}${nur ? "*{color:#fff} .p{color:#000}" : ""}</style>
    <h1 style="font:14pt Arial">Verlaufsnotiz</h1>
    <p>Sozialanamnese: verwitwet, früher ${p("Lageristin")} bei ${p("Spedition Ostermann")}, danach im Gartenbau, zuletzt ${p("Gärtnermeisterin")}.</p>
    <p>Beruf: ${p("Orgelbauerin")}</p>
    <p>Die Patientin lebt seit März in der ${p("Residenz Am Lindenpark")} und war vorher im Haus der Tochter.</p>
    <p>Aufnahme auf Station ${p("G 3 B")}, Rückfragen unter Durchwahl ${p("4471")}.</p>
    <p>Wiedervorstellung ${p("Mitte Januar 2027")}, Kontrolle Mitte des Monats.</p>
    <p>Fall 1: ${p("K.M.")}, 54 Jahre. Röntgen bei ${p("Radiologie am Markt Speyer")}.</p>
    <p>Probennummer ${p("LB 2207-118")} an das Labor.</p>
    <p>Vielen Dank, Ihre ${p("Marlene Quastberg")} (Nachtdienst)</p>
    <p>Er war Raucher, ist jetzt Nichtraucher und Diabetiker, die Werte lagen auf der 7.</p>`;
}

// Mietsache (erfunden) für Sicherheit und Art des Dokuments: Seite 1 mit einer unsicheren Nummer, Seite 2 mit zwei unsicheren
// Namen. „Herrn Konrad Ulmenhof“ ist medizinisch PATIENT, allgemein PERSON.
export const MIETE = {
  unsicher: ["48213", "Quorvald Brinkeslau", "Mareike"], // in dieser Reihenfolge (Seite, Stelle)
  anrede: "Konrad Ulmenhof",
};
const MIETSEITEN = `<h1>Übergabeprotokoll</h1>
  <p>Zwischen Herrn Konrad Ulmenhof, Birkenallee 8, 34119 Kassel, und der Mieterin Rita Moll.</p>
  <p>Lagernummer 48213</p><p class="u">Abgerechnet über Kundennummer 772341.</p>
  <p>Vermieter Quorvald Brinkeslau übergibt die Schlüssel.</p><p>Ansprechpartnerin ist Mareike.</p>`;

/** Neue Stufe in personendaten-erkennung 1.6.1: ein Wort nach „Passwort ist“ ist ein unsicherer Fund (passwort-kontext:unbestaetigt). */
export const PASSWORT = { wort: "Nordlicht", sicher: "Ludwig Brandstätter" };
const PASSWORTSEITE = `<p>Zugang zum Patientenportal für Herrn ${PASSWORT.sicher}, Station 4B.</p><p>Das Passwort ist ${PASSWORT.wort}.</p>`;

export async function druckPdfs(browser) {
  const ordner = join(TMP, "fixtures");
  mkdirSync(ordner, { recursive: true });
  const seite = await browser.newPage();
  const aus = {};
  for (const [name, css] of Object.entries({
    voll: "", nur: "*{color:#fff} .p{color:#000} .bild{background:none!important}", text: "body{visibility:hidden} .p{visibility:visible}",
  })) {
    await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:12pt Arial;color:#000}h1{font:18pt Georgia}.f{display:inline-block;width:45mm}
      .j{text-align:justify}.u{break-after:page}.bild{width:80mm;height:40mm;background:#36c}${css}</style>${SEITEN}`);
    aus[name] = join(ordner, `schwaerzen-${name}.pdf`);
    writeFileSync(aus[name], await seite.pdf({ preferCSSPageSize: true, printBackground: true }));
  }
  await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:11pt Arial}.f{display:inline-block;width:45mm}</style>${LEBENSLAUF}`);
  aus.lebenslauf = join(ordner, "schwaerzen-lebenslauf.pdf");
  writeFileSync(aus.lebenslauf, await seite.pdf({ preferCSSPageSize: true }));
  await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:11pt Arial}</style>${ARZTBRIEF}`);
  aus.arztbrief = join(ordner, "schwaerzen-arztbrief.pdf");
  writeFileSync(aus.arztbrief, await seite.pdf({ preferCSSPageSize: true }));
  await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:11pt Arial}table{border-collapse:collapse;margin-bottom:8mm}
    th,td{padding:2mm 8mm 2mm 0;text-align:left}th{font-weight:bold}</style>${TABELLENSEITE}`);
  aus.tabelle = join(ordner, "schwaerzen-tabelle.pdf");
  writeFileSync(aus.tabelle, await seite.pdf({ preferCSSPageSize: true }));
  for (const nur of [false, true]) {
    await seite.setContent(ENGE_SEITEN.map((s, i) => `<section class="s${i}">${engeSeite(s, i, nur)}</section>`).join(""));
    aus[nur ? "engNur" : "eng"] = join(ordner, `schwaerzen-eng${nur ? "-nur" : ""}.pdf`);
    // printBackground: sonst dunkelt Edge weißen Text ab, damit er auf Papier lesbar bleibt
    writeFileSync(aus[nur ? "engNur" : "eng"], await seite.pdf({ preferCSSPageSize: true, printBackground: true }));
  }
  for (const nur of [false, true]) {
    const n = ENGE_SEITEN.length;
    await seite.setContent(SEHR_ENGE_SEITEN.map((s, i) => `<section class="s${n + i}">${engeSeite(s, n + i, nur)}</section>`).join(""));
    aus[nur ? "sehrEngNur" : "sehrEng"] = join(ordner, `schwaerzen-sehr-eng${nur ? "-nur" : ""}.pdf`);
    writeFileSync(aus[nur ? "sehrEngNur" : "sehrEng"], await seite.pdf({ preferCSSPageSize: true, printBackground: true }));
  }
  for (const nur of [false, true]) {
    await seite.setContent(leereSeite(nur));
    aus[nur ? "leereNur" : "leere"] = join(ordner, `schwaerzen-leere-zellen${nur ? "-nur" : ""}.pdf`);
    writeFileSync(aus[nur ? "leereNur" : "leere"], await seite.pdf({ preferCSSPageSize: true, printBackground: true }));
  }
  for (const nur of [false, true]) {
    await seite.setContent(seite150(nur));
    aus[nur ? "neu150Nur" : "neu150"] = join(ordner, `schwaerzen-150${nur ? "-nur" : ""}.pdf`);
    writeFileSync(aus[nur ? "neu150Nur" : "neu150"], await seite.pdf({ preferCSSPageSize: true, printBackground: true }));
  }
  await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:11pt Arial}.u{break-after:page}</style>${MIETSEITEN}`);
  aus.miete = join(ordner, "schwaerzen-miete.pdf");
  writeFileSync(aus.miete, await seite.pdf({ preferCSSPageSize: true }));
  await seite.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:11pt Arial}</style>${PASSWORTSEITE}`);
  aus.passwort = join(ordner, "schwaerzen-passwort.pdf");
  writeFileSync(aus.passwort, await seite.pdf({ preferCSSPageSize: true }));
  await seite.setContent("<p>Der Tisch ist rund und das Wetter war gestern schön.</p>");
  aus.leer = join(ordner, "schwaerzen-leer.pdf");
  writeFileSync(aus.leer, await seite.pdf({ format: "A4" }));
  await seite.close();
  return aus;
}

/** Zeilen mit [[…]] um die Angaben. nur = true zeichnet alles andere unsichtbar (Tr 3), Positionen bleiben gleich. */
const HAND = [
  { vor: "1.2 Tc", dreh: 90 }, { vor: "7 Tw", dreh: 0 }, { vor: "70 Tz", dreh: 270 }, { vor: "", dreh: 0, feld: true },
];
const HANDTEXT = "Wir sahen Herrn [[Anton Kowalski]] am [[05.06.2025]] in der Ambulanz.";
export function handPdf(nur) {
  const teile = [];
  const objekt = (s) => teile.push(s) + 0; // Nummer ab 1
  const strom = (s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  objekt(""); objekt(""); // 1 Katalog, 2 Seitenbaum
  const schrift = objekt("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const seiten = [], felder = [];
  for (const { vor, dreh, feld } of HAND) {
    const text = nur
      ? HANDTEXT.split(/\[\[|\]\]/).map((t, i) => `${i % 2 ? 0 : 3} Tr (${t}) Tj`).join(" ")
      : `(${HANDTEXT.replace(/\[\[|\]\]/g, "")}) Tj`;
    const inhalt = objekt(strom(`BT /F1 12 Tf ${vor} 40 200 Td ${text} ET`));
    let anmerkung = "";
    if (feld) {
      const f = objekt(`<< /Type /Annot /Subtype /Widget /FT /Tx /T (ort) /V (Musterwert) /DA (/F1 12 Tf 0 g) /Rect [40 100 200 120] /F 4 >>`);
      felder.push(f);
      anmerkung = `/Annots [${f} 0 R]`;
    }
    seiten.push(objekt(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 300] /Rotate ${dreh} /Resources << /Font << /F1 ${schrift} 0 R >> >> /Contents ${inhalt} 0 R ${anmerkung} >>`));
  }
  teile[0] = `<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [${felder.map((f) => `${f} 0 R`).join(" ")}] /DR << /Font << /F1 ${schrift} 0 R >> >> >> >>`;
  teile[1] = `<< /Type /Pages /Count ${seiten.length} /Kids [${seiten.map((s) => `${s} 0 R`).join(" ")}] >>`;
  let pdf = "%PDF-1.7\n";
  const orte = teile.map((t, i) => { const o = pdf.length; pdf += `${i + 1} 0 obj\n${t}\nendobj\n`; return o; });
  const xref = pdf.length;
  pdf += `xref\n0 ${teile.length + 1}\n0000000000 65535 f \n${orte.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}` +
    `trailer\n<< /Size ${teile.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const ziel = join(TMP, "fixtures", `hand-${nur ? "nur" : "voll"}.pdf`);
  writeFileSync(ziel, pdf, "latin1");
  return ziel;
}
