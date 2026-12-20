// Erzeugt web/public/icon-192.png und icon-512.png aus web/public/icon.svg
// (einmalig bzw. nach Änderung des Icons ausführen: node scripts/icons-erzeugen.mjs).
// Nutzt Edge headless über Playwright – kein sichtbares Fenster.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ordner = resolve(import.meta.dirname, "../web/public");
const svg = readFileSync(resolve(ordner, "icon.svg"), "utf8");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const groesse of [192, 512]) {
    const p = await browser.newPage({ viewport: { width: groesse, height: groesse } });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${groesse}px;height:${groesse}px}</style>${svg}`);
    writeFileSync(resolve(ordner, `icon-${groesse}.png`), await p.screenshot({ omitBackground: true }));
    await p.close();
    console.log(`✓ icon-${groesse}.png`);
  }
} finally {
  await browser.close();
}
