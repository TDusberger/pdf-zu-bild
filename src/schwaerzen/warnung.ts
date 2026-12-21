// Rückfrage vor dem Kopieren und Speichern mehrerer Seiten, wenn nur ein Teil davon geschwärzt ist.
import { el, knopf } from "./dom";

let offen: HTMLDialogElement | null = null;

/** Schließt eine offene Rückfrage wie „Abbrechen“ (z. B. weil eine andere PDF geladen wird). */
export function warnungSchliessen(): void {
  offen?.close();
}

/** Liefert true bei „Trotzdem …“; „Abbrechen“ ist vorausgewählt, Esc bricht ab. */
export function warnen(text: string, weiter: string): Promise<boolean> {
  return new Promise((fertig) => {
    const d = el("dialog", "dialog sw-frage");
    const satz = el("p", "", text);
    satz.id = "swFrage";
    d.setAttribute("role", "alertdialog");
    d.setAttribute("aria-labelledby", satz.id);
    const abbrechen = knopf("Abbrechen", () => d.close());
    abbrechen.autofocus = true;
    // Direkt im Klick antworten: Die Zwischenablage verlangt eine frische Benutzeraktion
    const ja = knopf(weiter, () => { fertig(true); d.close(); }, "primaer");
    const knoepfe = el("div", "dialog-knoepfe");
    knoepfe.append(abbrechen, ja);
    d.append(satz, knoepfe);
    d.addEventListener("close", () => {
      fertig(false); // ohne Wirkung, wenn schon bestätigt
      d.remove();
      if (offen === d) offen = null;
    });
    document.body.append(d);
    offen = d;
    d.showModal();
  });
}
