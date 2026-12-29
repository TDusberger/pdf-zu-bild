// pdf.js-Anbindung. Wie der Worker gestartet wird, steht in der Plattformdatei
// src/plattform-web.ts (eigene Datei, Modul-Worker); vite.config.ts bindet sie als „#plattform“ ein.
//
// WICHTIG: pdfjs-dist ist in package.json exakt auf 6.5.438 festgelegt.
// Updates nur bewusst durchführen und danach „npm test“ ausführen.
//
// Zu „isEvalSupported: false“: Diese Option gibt es in pdf.js 6.5.438 nicht mehr (weder im
// Code noch in den Typdefinitionen). Die Bibliothek enthält keinen eval-/new-Function-Aufruf
// (geprüft in build/pdf.mjs und build/pdf.worker.mjs). Abgesichert wird das zusätzlich
// durch die Content-Security-Policy ohne 'unsafe-eval'.
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { workerErzeugen } from "#plattform";
import { ctx2d, neuesCanvas } from "./bild";

/** Maximale Wartezeit für das Öffnen eines PDFs, damit das Tool nie stumm hängt. */
const OEFFNEN_ZEITGRENZE_MS = 20_000;

let worker: Worker | null = null;
let workerFehler: string | null = null;
let workerFehlerMelden: ((meldung: string) => void) | null = null;

function workerStarten(): void {
  if (worker) return;
  const w = workerErzeugen();
  workerFehler = null;
  w.addEventListener("error", (ev) => {
    ev.preventDefault();
    workerFehler =
      "Der pdf.js-Worker ist abgestürzt bzw. konnte nicht starten" + (ev.message ? ` (${ev.message})` : "") + ".";
    workerFehlerMelden?.(workerFehler);
  });
  pdfjs.GlobalWorkerOptions.workerPort = w;
  worker = w;
}

/**
 * Alle PDFs teilen sich einen pdf.js-Worker, deshalb ist immer höchstens eine offen: Die nächste wartet, bis die vorige
 * vollständig abgebaut ist. Sonst lehnt pdf.js sie ab („the worker is being destroyed“) oder verliert mit der alten
 * auch die neue. (Wie im Anonymitäts-Check, src/format/pdf.ts.)
 */
let belegt: Promise<void> = Promise.resolve();
const ABBAU_MS = 5_000;

/** destroy() bricht laufende Zeichen- und Textaufgaben ab und wartet auf ihr Ende. Hängt der Worker, kommt ein frischer. */
async function abbauen(task: PDFDocumentLoadingTask): Promise<void> {
  const w = worker;
  let uhr = 0;
  const haengt = new Promise<true>((r) => { uhr = window.setTimeout(() => r(true), ABBAU_MS); });
  if ((await Promise.race([task.destroy().catch(() => {}), haengt])) && worker === w) workerZuruecksetzen();
  window.clearTimeout(uhr);
}

/** Beendet den Worker, damit beim nächsten Versuch ein frischer gestartet wird. */
function workerZuruecksetzen(): void {
  worker?.terminate();
  worker = null;
  pdfjs.GlobalWorkerOptions.workerPort = null;
}

export type { PDFDocumentProxy, PDFPageProxy };

/**
 * Öffnet eine PDF. Sie bleibt offen, bis abbruch ausgelöst wird – auch schon während des Öffnens (Ergebnis dann null).
 * Die nächste PDF wartet, bis diese ganz geschlossen ist.
 */
export async function pdfOeffnen(daten: ArrayBuffer, abbruch: AbortSignal): Promise<PDFDocumentProxy | null> {
  const davor = belegt;
  let freigeben = () => {};
  belegt = new Promise((r) => { freigeben = r; });
  await davor;
  if (abbruch.aborted) {
    freigeben();
    return null;
  }
  let task: PDFDocumentLoadingTask;
  try {
    workerStarten();
    if (workerFehler) {
      const f = workerFehler;
      workerZuruecksetzen();
      throw new Error(f);
    }
    task = pdfjs.getDocument({
      data: new Uint8Array(daten),
      // Keine Nachlade-Ressourcen (CMaps, Standardschriften, WASM) aus dem Netz:
      useSystemFonts: true,
      disableAutoFetch: true,
      disableStream: true,
    });
  } catch (e) {
    freigeben();
    throw e;
  }
  const schliessen = () => void abbauen(task).then(freigeben);

  let timer = 0;
  let zeitUeberschritten = false;
  const grenze = new Promise<never>((_, ablehnen) => {
    abbruch.addEventListener("abort", () => ablehnen(new Error("abgebrochen")), { once: true });
    workerFehlerMelden = (m) => ablehnen(new Error(m));
    timer = window.setTimeout(() => {
      zeitUeberschritten = true;
      ablehnen(
          new Error(
            `Das PDF konnte nicht innerhalb von ${OEFFNEN_ZEITGRENZE_MS / 1000} Sekunden geöffnet werden ` +
              "(pdf.js antwortet nicht). Bitte die Seite neu laden und es erneut versuchen.",
          ),
        );
    }, OEFFNEN_ZEITGRENZE_MS);
  });
  try {
    const doc = await Promise.race([task.promise, grenze]);
    if (abbruch.aborted) throw new Error("abgebrochen");
    abbruch.addEventListener("abort", schliessen, { once: true });
    return doc;
  } catch (err) {
    if (workerFehler || zeitUeberschritten) {
      // Worker abgestürzt oder antwortet nicht: frischer Worker für den nächsten Versuch, nicht auf den alten warten
      workerZuruecksetzen();
      void task.destroy().catch(() => {});
      freigeben();
    } else schliessen();
    if (abbruch.aborted) return null;
    throw err;
  } finally {
    window.clearTimeout(timer);
    workerFehlerMelden = null;
  }
}

/** Rendert eine Seite mit dem gegebenen Skalierungsfaktor (1 = 72 dpi) auf weißen Hintergrund. */
export async function seiteRendern(seite: PDFPageProxy, faktor: number): Promise<HTMLCanvasElement> {
  const viewport = seite.getViewport({ scale: faktor });
  const canvas = neuesCanvas(viewport.width, viewport.height);
  const ctx = ctx2d(canvas);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await seite.render({ canvas, canvasContext: ctx, viewport, background: "#ffffff" }).promise;
  return canvas;
}
