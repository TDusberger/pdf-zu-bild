// Canvas-Grundlagen. Ränder abschneiden und Zusammenfügen: src/zuschnitt.ts.

/** Maximale Kantenlänge / Fläche, die Chromium-Browser sicher als Canvas erlauben. */
const MAX_KANTE = 32767;
const MAX_FLAECHE = 268_000_000;

export function neuesCanvas(breite: number, hoehe: number): HTMLCanvasElement {
  breite = Math.max(1, Math.round(breite));
  hoehe = Math.max(1, Math.round(hoehe));
  if (breite > MAX_KANTE || hoehe > MAX_KANTE || breite * hoehe > MAX_FLAECHE) {
    throw new Error(
      `Das Bild wäre mit ${breite} × ${hoehe} Pixeln zu groß für den Browser. ` +
        "Bitte Auflösung oder Zielbreite verringern bzw. weniger Seiten zusammenfügen.",
    );
  }
  const c = document.createElement("canvas");
  c.width = breite;
  c.height = hoehe;
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas-2D-Kontext nicht verfügbar.");
  return ctx;
}

export function alsPngBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, fehler) =>
    c.toBlob((b) => (b ? ok(b) : fehler(new Error("PNG konnte nicht erzeugt werden."))), "image/png"),
  );
}
