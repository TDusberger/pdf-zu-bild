// Übersicht der Vorschläge auf den geöffneten Seiten (rechte Leiste des Editors).
import { el, knopf } from "./dom";
import type { Eintrag, Modell } from "./modell";
import { typName as typNameMit, unsicherZahl } from "./texte";

function seitenliste(liste: Eintrag[]): string {
  const nrn = [...new Set(liste.map((e) => e.nr))];
  return `${nrn.length === 1 ? "Seite" : "Seiten"} ${nrn.join(", ")}`;
}

const offen = new Set<string>();

/** Zeichnet die Übersicht aller Vorschläge auf den geöffneten Seiten, je Typ und je Angabe schaltbar. */
export function uebersichtZeichnen(ziel: HTMLElement, modell: Modell): void {
  const merke = ziel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.taste : undefined;
  ziel.textContent = "";
  const typName = (t: string) => typNameMit(t, modell.art);
  const unsicher = (l: Eintrag[]) => l.filter((e) => e.vorschlag?.sicherheit === "unsicher").length;
  const jeTyp = gruppieren(modell.vorschlaege(), (e) => e.vorschlag.typ);
  for (const [typ, stellen] of [...jeTyp].sort((a, b) => typName(a[0]).localeCompare(typName(b[0]), "de"))) {
    const an = stellen.filter((e) => e.aktiv).length;
    const zeile = el("div", "sw-typ");
    const d = el("details");
    d.open = offen.has(typ);
    d.addEventListener("toggle", () => void (d.open ? offen.add(typ) : offen.delete(typ)));
    const kopf = el("summary", "", `${typName(typ)}: ${an} von ${stellen.length} geschwärzt${unsicherZahl(unsicher(stellen.filter((e) => e.aktiv)))}`);
    kopf.dataset.taste = `t${typ}`;
    d.append(kopf);
    for (const [entitaet, gleiche] of gruppieren(stellen, (e) => e.vorschlag.entitaet)) {
      // Schaltet die Angabe auf allen geöffneten Seiten, auch wenn sie anderswo unter einem anderen Typ steht
      const alle = modell.gleiche(gleiche[0]);
      const label = el("label", "sw-angabe");
      const haken = el("input");
      haken.type = "checkbox";
      haken.dataset.taste = `e${typ}|${entitaet}`;
      haken.checked = alle.every((e) => e.aktiv);
      haken.indeterminate = !haken.checked && alle.some((e) => e.aktiv);
      haken.addEventListener("change", () => modell.setzen(alle, haken.checked));
      const texte = [...new Set(gleiche.map((e) => e.vorschlag.text))].join(" / ");
      label.append(haken, el("span", "", texte), el("small", "", `${alle.length} ${alle.length === 1 ? "Stelle" : "Stellen"}, ${seitenliste(alle)}${alle.length === 1 ? (unsicher(alle) ? ", unsicher" : "") : unsicherZahl(unsicher(alle))}`));
      d.append(label);
    }
    const weg = knopf("Alle zurücknehmen", () => modell.setzen(stellen, false));
    const her = knopf("Alle annehmen", () => modell.setzen(stellen, true));
    weg.dataset.taste = `w${typ}`;
    her.dataset.taste = `a${typ}`;
    weg.setAttribute("aria-label", `${typName(typ)}: alle zurücknehmen`);
    her.setAttribute("aria-label", `${typName(typ)}: alle annehmen`);
    const knoepfe = el("div", "sw-typknoepfe");
    if (an > 0) knoepfe.append(weg);
    if (an < stellen.length) knoepfe.append(her);
    zeile.append(d, knoepfe);
    ziel.append(zeile);
  }
  if (merke) {
    // Der eben gedrückte Knopf ist jetzt weg → Fokus auf sein Gegenstück
    const suchen = (t: string) => [...ziel.querySelectorAll<HTMLElement>("[data-taste]")].find((e) => e.dataset.taste === t);
    (suchen(merke) ?? suchen((merke[0] === "w" ? "a" : "w") + merke.slice(1)))?.focus({ preventScroll: true });
  }
}

function gruppieren<T>(liste: T[], schluessel: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const t of liste) {
    const g = m.get(schluessel(t));
    if (g) g.push(t);
    else m.set(schluessel(t), [t]);
  }
  return m;
}
