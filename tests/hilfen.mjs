// Gemeinsame Hilfen für alle automatisierten Tests.
//
// Sicherheitsregeln (gelten für ALLE Tests):
//  - Edge läuft immer headless (kein sichtbares Fenster).
//  - showDirectoryPicker / showOpenFilePicker / showSaveFilePicker sind in jedem Kontext
//    durch eine Attrappe ersetzt, die sofort mit AbortError abbricht. Tests, die einen
//    Ordner brauchen, überschreiben sie gezielt (z. B. mit OPFS-Ordnern). Es öffnet sich
//    nie ein nativer Windows-Dialog, der auf Eingaben wartet.
//  - Temporäre Dateien nur unter tests/.tmp (in .gitignore). Playwright legt Downloads
//    zusätzlich im System-Temp-Ordner ab und räumt sie beim Schließen weg.
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PROJEKT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TMP = join(PROJEKT, "tests", ".tmp");

const STARTOPTIONEN = { channel: "msedge", headless: true };

/** Ersetzt alle Datei-/Ordnerdialoge durch eine sofort abbrechende Attrappe. */
function dialogeSperren() {
  const abbruch = async () => {
    throw new DOMException("Test-Attrappe: kein nativer Dialog", "AbortError");
  };
  window.showDirectoryPicker = abbruch;
  window.showOpenFilePicker = abbruch;
  window.showSaveFilePicker = abbruch;
}

/** Startet Edge headless; jeder neue Kontext bekommt die Dialog-Sperre. Playwright blendet Bildlaufleisten sonst aus. */
export async function browserStarten({ bildlaufleisten = false } = {}) {
  const browser = await chromium.launch({ ...STARTOPTIONEN, ignoreDefaultArgs: bildlaufleisten ? ["--hide-scrollbars"] : [] });
  const original = browser.newContext.bind(browser);
  browser.newContext = async (opt) => {
    const ctx = await original(opt);
    await ctx.addInitScript(dialogeSperren);
    return ctx;
  };
  return browser;
}

/** Testgruppe mit Zähler. */
export function gruppe(titel) {
  const g = {
    titel, ok: 0, nok: 0, fehlschlaege: [],
    pruefe(text, bedingung, info = "") {
      if (bedingung) g.ok++;
      else { g.nok++; g.fehlschlaege.push(text); }
      console.log(`  ${bedingung ? "✓" : "✗"} ${text}${info ? "  – " + info : ""}`);
    },
    abschnitt(text) { console.log(`  == ${text}`); },
  };
  console.log(`\n### ${titel}`);
  return g;
}

/**
 * Erzeugt die Test-PDFs (per Edge-Druck) unter tests/.tmp/fixtures:
 *  - test.pdf:   3 Seiten A4 mit 30 mm Rand, Überschriften (ohne Hintergründe)
 *  - breite.pdf: 2 Seiten; Seite 1 schmaler, Seite 2 breiter Inhalt, gleiche Schrift,
 *                je ein 8 mm hoher schwarzer Balken (Maßstabsvergleich)
 */
export async function fixturesErzeugen() {
  const ordner = join(TMP, "fixtures");
  const test = join(ordner, "test.pdf"), breite = join(ordner, "breite.pdf");
  if (existsSync(test) && existsSync(breite)) return { test, breite };
  mkdirSync(ordner, { recursive: true });
  const b = await browserStarten();
  try {
    const p = await b.newPage();
    await p.setContent(`<style>@page{size:A4;margin:30mm}body{font:14pt Arial}.b{height:60mm;background:#3366cc}</style>
      <h1>Seite eins</h1><div class=b></div><div style="break-after:page"></div>
      <h1>Seite zwei</h1><p>Text Text Text</p><div style="break-after:page"></div>
      <h1>Seite drei</h1><div class=b style="background:#c33"></div>`);
    writeFileSync(test, await p.pdf({ format: "A4", preferCSSPageSize: true }));
    await p.setContent(`<style>@page{size:A4;margin:25mm}body{margin:0;font:14pt Arial}
      .bar{height:8mm;background:#000;margin-top:6mm}</style>
      <div>Kurz gÜ</div><div class=bar style="width:30mm"></div><div style="break-after:page"></div>
      <div>Kurz gÜ – diese Zeile ist deutlich breiter als die erste</div><div class=bar style="width:155mm"></div>`);
    writeFileSync(breite, await p.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true }));
  } finally {
    await b.close();
  }
  return { test, breite };
}

/** Breite/Höhe aus dem PNG-Header. */
export function pngGroesse(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
