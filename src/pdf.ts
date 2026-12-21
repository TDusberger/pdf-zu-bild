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
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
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

/** Laufender Abbau geschlossener Dokumente. pdf.js lehnt ein neues Dokument ab, solange der gemeinsame Worker noch abgebaut wird. */
let abbau: Promise<unknown> = Promise.resolve();
function abbauen(task: { destroy(): Promise<void> }): Promise<void> {
  const fertig = task.destroy().catch(() => {});
  abbau = Promise.all([abbau, fertig]);
  return fertig;
}

/** Beendet den Worker, damit beim nächsten Versuch ein frischer gestartet wird. */
function workerZuruecksetzen(): void {
  worker?.terminate();
  worker = null;
  pdfjs.GlobalWorkerOptions.workerPort = null;
}

export type { PDFDocumentProxy, PDFPageProxy };

export interface GeoeffnetesPdf {
  doc: PDFDocumentProxy;
  schliessen: () => Promise<void>;
}

export async function pdfOeffnen(daten: ArrayBuffer): Promise<GeoeffnetesPdf> {
  await Promise.race([abbau, new Promise((r) => window.setTimeout(r, 3000))]); // nie stumm hängen
  workerStarten();
  if (workerFehler) {
    const f = workerFehler;
    workerZuruecksetzen();
    throw new Error(f);
  }
  const task = pdfjs.getDocument({
    data: new Uint8Array(daten),
    // Keine Nachlade-Ressourcen (CMaps, Standardschriften, WASM) aus dem Netz:
    useSystemFonts: true,
    disableAutoFetch: true,
    disableStream: true,
  });

  let timer = 0;
  let zeitUeberschritten = false;
  const abbruch = new Promise<never>((_, ablehnen) => {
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
    const doc = await Promise.race([task.promise, abbruch]);
    return { doc, schliessen: () => abbauen(task) };
  } catch (err) {
    void abbauen(task);
    // Bei Worker-Absturz oder Zeitüberschreitung: frischer Worker für den nächsten Versuch
    if (workerFehler || zeitUeberschritten) workerZuruecksetzen();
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
