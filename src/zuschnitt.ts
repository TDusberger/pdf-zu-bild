// Ränder abschneiden und Bilder zusammenfügen. Wird erst beim Erzeugen eines Bildes geladen (main.ts),
// damit die Startdatei klein bleibt.
import { ctx2d, neuesCanvas } from "./bild";

/**
 * Schneidet (nahezu) weiße Ränder ab. Pixel gelten als „weiß“, wenn alle Kanäle
 * über dem Schwellwert liegen oder sie (fast) transparent sind.
 * Ein kleiner Rand (`abstand` Pixel) bleibt stehen.
 */
export function raenderAbschneiden(quelle: HTMLCanvasElement, abstand: number, schwelle = 245): HTMLCanvasElement {
  const { width: w, height: h } = quelle;
  const daten = ctx2d(quelle).getImageData(0, 0, w, h).data;

  const istInhalt = (i: number) =>
    daten[i + 3] > 16 && (daten[i] < schwelle || daten[i + 1] < schwelle || daten[i + 2] < schwelle);

  let oben = -1, unten = -1, links = w, rechts = -1;
  for (let y = 0; y < h; y++) {
    const zeile = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (istInhalt(zeile + x * 4)) {
        if (oben < 0) oben = y;
        unten = y;
        if (x < links) links = x;
        break;
      }
    }
    if (oben >= 0 && unten === y) {
      for (let x = w - 1; x > rechts; x--) {
        if (istInhalt(zeile + x * 4)) { rechts = x; break; }
      }
    }
  }
  if (oben < 0) return quelle; // leere Seite: unverändert lassen

  const x0 = Math.max(0, links - abstand);
  const y0 = Math.max(0, oben - abstand);
  const x1 = Math.min(w - 1, rechts + abstand);
  const y1 = Math.min(h - 1, unten + abstand);
  const ziel = neuesCanvas(x1 - x0 + 1, y1 - y0 + 1);
  ctx2d(ziel).drawImage(quelle, x0, y0, ziel.width, ziel.height, 0, 0, ziel.width, ziel.height);
  return ziel;
}

/** Fügt Bilder untereinander zu einem Bild zusammen (weißer Hintergrund, linksbündig). */
export function untereinander(bilder: HTMLCanvasElement[], luecke: number): HTMLCanvasElement {
  const breite = Math.max(...bilder.map((b) => b.width));
  const hoehe = bilder.reduce((s, b) => s + b.height, 0) + luecke * (bilder.length - 1);
  const ziel = neuesCanvas(breite, hoehe);
  const c = ctx2d(ziel);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, breite, hoehe);
  let y = 0;
  for (const b of bilder) {
    c.drawImage(b, 0, y);
    y += b.height + luecke;
  }
  return ziel;
}
