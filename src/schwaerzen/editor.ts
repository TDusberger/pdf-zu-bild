// Modus „Schwärzen“ für eine Seite: großes Dialogfenster mit der Seite, Rechtecken und einer Liste.
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { seiteRendern } from "../pdf";
import { el, knopf } from "./dom";
import type { Eintrag, Modell, Zweifel } from "./modell";
import type { Rechteck } from "./text";
import { ART_HINWEIS, ART_TITEL, ARTEN, ERKLAERUNG, MIT_FORMULAR, OHNE_TEXT, SICHERHEIT, typName, zweifelTexte, type Art } from "./texte";
import { uebersichtZeichnen } from "./uebersicht";

/** Rechteck in Seitenansicht bei Maßstab 1 (Ursprung oben links, Seitendrehung berücksichtigt). */
interface Kasten { l: number; o: number; r: number; u: number }
type Ansicht = ReturnType<PDFPageProxy["getViewport"]>;

export function zuKasten(v: Ansicht, { x1, y1, x2, y2 }: Rechteck): Kasten {
  const [a, b] = v.convertToViewportPoint(x1, y1), [c, d] = v.convertToViewportPoint(x2, y2);
  return { l: Math.min(a, c), o: Math.min(b, d), r: Math.max(a, c), u: Math.max(b, d) };
}
function zuRechteck(v: Ansicht, k: Kasten): Rechteck {
  const [a, b] = v.convertToPdfPoint(k.l, k.o), [c, d] = v.convertToPdfPoint(k.r, k.u);
  return { x1: Math.min(a, c), y1: Math.min(b, d), x2: Math.max(a, c), y2: Math.max(b, d) };
}

const ZOOM = [1, 1.5, 2, 3, 4];
const GRIFF = 44; // Kantenlänge der Anfasser in Bildschirmpixeln
const MINDEST = 3; // kleinste Kantenlänge eines Rechtecks in Punkt
const klemmen = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

/** Einstellung „Art des Dokuments“: liegt außerhalb des Editors (gilt für alle Dokumente bis zum Neuladen, nicht gespeichert). */
export interface ArtWahl { lesen: () => Art; setzen: (art: Art) => void }

interface Zug { art: "neu" | "schieben" | "ziehen"; x: number; y: number; start: Kasten; ecke: string; bewegt: boolean }

export class Editor {
  private dialog = el("dialog", "sw-dialog");
  private titel = el("h2", "sw-titel");
  private buehne = el("div", "sw-buehne");
  private blatt = el("div", "sw-blatt");
  private info = el("p", "sw-info");
  private liste = el("div", "sw-liste");
  private hinweis = el("div", "sw-hinweise");
  /** Zweifelhafte Tabellen der Seite, ganz oben in der Leiste */
  private tabellen = el("div", "sw-tabellen");
  /** Zuletzt mit „Unsichere prüfen“ oder von außen angesprungener Block */
  private blockWahl: number | null = null;
  private zurueck = knopf("‹", () => void this.zeigen(this.nr - 1));
  private weiter = knopf("›", () => void this.zeigen(this.nr + 1));
  private kleiner = knopf("−", () => this.zoomen(-1));
  private groesser = knopf("+", () => this.zoomen(1));
  private zeichnen = knopf("Aufziehen", () => this.zeichenmodus(!this.zeichnet));
  private alleWeg = knopf("Alle Schwärzungen der Seite entfernen", () => this.modell.entfernen(this.modell.aufSeite(this.nr).filter((e) => e.aktiv)));
  private pruefen = knopf("Unsichere prüfen", () => void this.naechsteUnsichere(), "sw-pruefen");
  private artFeld = el("fieldset", "sw-art");
  private leiste = el("div", "sw-leiste");
  private status = el("span");
  private schritt = el("span", "sw-schritt");
  private dokument = el("details", "sw-dokument");
  private uebersicht = el("div");
  private nr = 0;
  private seite: PDFPageProxy | null = null;
  private v: Ansicht | null = null;
  private stufe = 0;
  private lauf = 0;
  private zeichnet = true;
  private wahl: { id: number; i: number } | null = null;
  private zug: Zug | null = null;

  constructor(private doc: PDFDocumentProxy, private modell: Modell, suchen: () => void, geschlossen: () => void, private art: ArtWahl) {
    this.titel.id = "swTitel";
    this.dialog.setAttribute("aria-labelledby", "swTitel");
    const benennen = (k: HTMLElement, name: string) => { k.title = name; k.setAttribute("aria-label", name); };
    benennen(this.zurueck, "Vorherige Seite");
    benennen(this.weiter, "Nächste Seite");
    benennen(this.kleiner, "Verkleinern");
    benennen(this.groesser, "Vergrößern");
    this.zeichnen.title = "Eingeschaltet: Ziehen zeichnet ein Rechteck. Ausgeschaltet: Ziehen mit dem Finger verschiebt die Ansicht.";
    const einfuegen = knopf("Einfügen", () => this.einfuegen());
    benennen(einfuegen, "Rechteck einfügen (ohne Maus)");
    const kopf = el("div", "sw-kopf");
    // Der Fortschritt (Seite x von y) steht außerhalb des Bereichs, den Screenreader vorlesen
    const stand = el("p", "sw-stand");
    this.status.setAttribute("role", "status");
    this.schritt.setAttribute("aria-hidden", "true");
    stand.append(this.status, this.schritt);
    kopf.append(this.titel, this.zurueck, this.weiter, this.kleiner, this.groesser, stand, knopf("Erneut suchen", suchen),
      this.zeichnen, einfuegen, knopf("Fertig", () => this.dialog.close(), "primaer sw-fertig"));
    this.buehne.append(this.blatt);
    this.info.setAttribute("aria-live", "polite");
    this.pruefen.title = "Springt der Reihe nach zu den unsicheren Vorschlägen und den ungeprüften Tabellen im ganzen Dokument. Eine Seite, zu der gesprungen wird, gilt als geöffnet.";
    this.artFeld.append(el("legend", "", ART_TITEL));
    for (const [wert, name] of ARTEN) {
      const label = el("label", "sw-artwahl"), r = el("input");
      r.type = "radio";
      r.name = "swArt";
      r.value = wert;
      r.addEventListener("change", () => { if (r.checked) this.art.setzen(wert); });
      label.append(r, el("span", "", name));
      this.artFeld.append(label);
    }
    this.artFeld.append(el("small", "", ART_HINWEIS));
    const leiste = this.leiste;
    this.dokument.append(el("summary", "", "Alle geöffneten Seiten, nach Art der Angabe"), this.uebersicht);
    leiste.append(this.tabellen, this.info, this.pruefen, this.hinweis, el("p", "sw-warnung", ERKLAERUNG), this.artFeld, this.dokument, this.alleWeg, this.liste);
    const mitte = el("div", "sw-mitte");
    mitte.append(this.buehne, leiste);
    this.dialog.append(kopf, mitte);
    document.body.append(this.dialog);
    this.dialog.addEventListener("close", geschlossen);

    this.blatt.addEventListener("pointerdown", (ev) => this.runter(ev));
    this.blatt.addEventListener("pointermove", (ev) => this.bewegen(ev));
    this.blatt.addEventListener("pointerup", (ev) => this.hoch(ev));
    this.blatt.addEventListener("pointercancel", () => {
      const verschoben = this.zug?.bewegt;
      this.zug = null;
      this.blatt.querySelector(".sw-neu")?.remove();
      if (verschoben) this.modell.verschoben();
    });
    this.blatt.addEventListener("pointerleave", () => this.zeigeInfo());
    this.blatt.addEventListener("keydown", (ev) => this.taste(ev));
    this.blatt.addEventListener("focusin", (ev) => {
      const w = this.kennung(ev.target);
      if (w && !this.istWahl(w)) this.waehlen(w);
    });
    window.addEventListener("resize", this.neuGroesse);
  }

  get offen(): boolean {
    return this.dialog.open;
  }
  /** Stand der Suche in einem Satz. */
  stand(): string {
    if (this.modell.suche === "offen") return "";
    if (this.modell.suche === "laeuft") return "Personendaten werden gesucht …";
    if (this.modell.suche === "fehler") return "Suche fehlgeschlagen, siehe Hinweis";
    const alle = this.modell.funde;
    if (!alle.length) return "Keine Personendaten gefunden, bitte trotzdem prüfen";
    const zurueck = this.modell.vorschlaege().filter((e) => !e.aktiv).length;
    return `${alle.length} ${alle.length === 1 ? "Vorschlag" : "Vorschläge"} im Dokument, ${alle.filter((e) => e.nr === this.nr).length} auf dieser Seite` +
      (zurueck ? `, ${zurueck} zurückgenommen` : "");
  }
  fortschritt(text: string): void {
    this.schritt.textContent = text;
    this.zeichneStand();
  }
  private zeichneStand(): void {
    if (this.status.textContent !== this.stand()) this.status.textContent = this.stand();
    if (this.modell.suche !== "laeuft") this.schritt.textContent = "";
  }

  schliessen(): void {
    this.lauf++;
    window.removeEventListener("resize", this.neuGroesse);
    this.dialog.close();
    this.dialog.remove();
  }
  private neuGroesse = () => { if (this.dialog.open) void this.rendern(); };

  async zeigen(nr: number): Promise<void> {
    if (nr < 1 || nr > this.doc.numPages) return;
    const lauf = ++this.lauf;
    // Scheitert, wenn währenddessen eine andere PDF geladen wird – dann gibt es nichts mehr zu zeigen
    const seite = await this.doc.getPage(nr).catch((e: unknown) => { if (lauf === this.lauf) throw e; });
    if (!seite || lauf !== this.lauf) return;
    this.nr = nr;
    this.seite = seite;
    this.v = seite.getViewport({ scale: 1 });
    this.wahl = null;
    this.zug = null;
    this.blockWahl = null;
    this.titel.textContent = `Seite ${nr} schwärzen`;
    this.zurueck.disabled = nr === 1;
    this.weiter.disabled = nr === this.doc.numPages;
    this.blatt.textContent = "";
    if (!this.dialog.open) this.dialog.showModal();
    this.zeichenmodus(this.zeichnet);
    this.modell.oeffnen(nr);
    this.aktualisieren();
    await this.rendern();
  }

  // ---------- Darstellung ----------
  private zoomen(schritt: number): void {
    const b = this.buehne;
    const mx = (b.scrollLeft + b.clientWidth / 2) / b.scrollWidth, my = (b.scrollTop + b.clientHeight / 2) / b.scrollHeight;
    this.stufe = klemmen(this.stufe + schritt, 0, ZOOM.length - 1);
    void this.rendern();
    b.scrollTo(mx * b.scrollWidth - b.clientWidth / 2, my * b.scrollHeight - b.clientHeight / 2);
  }
  /** Bildschirmpixel je Punkt */
  private massstab(): number {
    return this.blatt.clientWidth / this.v!.width;
  }
  private async rendern(): Promise<void> {
    if (!this.v || !this.seite) return;
    const lauf = ++this.lauf;
    this.kleiner.disabled = this.stufe === 0;
    this.groesser.disabled = this.stufe === ZOOM.length - 1;
    const platz = 2 * GRIFF + 2;
    const breit = (this.buehne.clientWidth - platz) / this.v.width, hoch = (this.buehne.clientHeight - platz) / this.v.height;
    const m = Math.max(0.1, Math.min(breit, Math.max(hoch, 1))) * ZOOM[this.stufe];
    this.blatt.style.width = `${this.v.width * m}px`;
    this.blatt.style.height = `${this.v.height * m}px`;
    this.zeichneRechtecke();
    // Höchstens rund 16 Mio. Pixel, damit auch Handys mitkommen
    const scharf = Math.min(m * Math.min(2, devicePixelRatio || 1), Math.sqrt(16e6 / (this.v.width * this.v.height)));
    try {
      const bild = await seiteRendern(this.seite, scharf);
      if (lauf !== this.lauf) return;
      this.blatt.querySelector("canvas")?.remove();
      this.blatt.prepend(bild);
    } catch (e) {
      if (lauf !== this.lauf) return; // inzwischen andere Seite, anderer Zoom oder andere PDF
      this.info.textContent = "Die Seite konnte nicht dargestellt werden.";
      console.error(e);
    }
  }

  /** Nach jeder Änderung am Modell. */
  aktualisieren(): void {
    if (!this.dialog.open || !this.v) return;
    if (this.wahl && !this.gewaehlt()) this.wahl = null;
    this.zeichneRechtecke();
    this.zeichneListe();
    this.zeigeInfo();
    this.zeichneStand();
    this.dokument.hidden = !this.modell.vorschlaege().length;
    const zupruefen = this.modell.pruefliste().length, t = zweifelTexte();
    this.pruefen.hidden = !zupruefen;
    this.pruefen.textContent = t.pruefen(zupruefen);
    this.pruefen.setAttribute("aria-label", t.pruefenName(zupruefen));
    for (const r of this.artFeld.querySelectorAll("input")) r.checked = r.value === this.art.lesen();
    uebersichtZeichnen(this.uebersicht, this.modell);
  }

  private zeichneRechtecke(): void {
    if (!this.v) return;
    const fokus = document.activeElement instanceof HTMLElement && this.blatt.contains(document.activeElement) ? this.kennung(document.activeElement) : null;
    this.blatt.querySelectorAll(".sw-rechteck, .sw-griff, .sw-zweifel").forEach((e) => e.remove());
    // Ungeprüfte und als geprüft belassene Tabellen: Fläche in eigener Farbe; geschwärzte sind ein Eintrag (unten)
    for (const z of this.modell.zweifel) {
      if (z.nr !== this.nr || z.entscheidung === "geschwaerzt") continue;
      const d = el("div", `sw-zweifel ${z.entscheidung}`);
      d.classList.toggle("gewaehlt", this.blockWahl === z.id);
      d.dataset.block = String(z.id);
      d.setAttribute("aria-hidden", "true");
      this.lege(d, zuKasten(this.v, z.rechteck));
      this.blatt.append(d);
    }
    let n = 0;
    for (const e of this.modell.aufSeite(this.nr)) {
      n++;
      e.rechtecke.forEach((r, i) => {
        const d = el("div", "sw-rechteck");
        d.classList.toggle("vorschlag", !!e.vorschlag);
        d.classList.toggle("unsicher", e.vorschlag?.sicherheit === "unsicher");
        d.classList.toggle("aus", !e.aktiv);
        d.classList.toggle("gewaehlt", this.istWahl({ id: e.id, i }));
        d.dataset.id = String(e.id);
        d.dataset.i = String(i);
        d.tabIndex = 0;
        d.setAttribute("role", "button");
        d.setAttribute("aria-label", `${n}. ${this.beschreiben(e)}`);
        d.title = this.beschreiben(e);
        if (e.vorschlag && e.aktiv) d.append(el("span", "", e.vorschlag.sicherheit === "unsicher" ? "Unsicher" : "Vorschlag"));
        this.lege(d, zuKasten(this.v!, r));
        this.blatt.append(d);
        if (fokus?.id === e.id && fokus.i === i) d.focus({ preventScroll: true });
      });
    }
    this.zeichneGriffe();
  }
  private lege(d: HTMLElement, k: Kasten): void {
    const v = this.v!;
    d.style.left = `${(k.l / v.width) * 100}%`;
    d.style.top = `${(k.o / v.height) * 100}%`;
    d.style.width = `${((k.r - k.l) / v.width) * 100}%`;
    d.style.height = `${((k.u - k.o) / v.height) * 100}%`;
  }
  /** Anfasser liegen außen an den Ecken: Auch ein flaches Rechteck lässt sich so noch selbst anfassen. */
  private zeichneGriffe(): void {
    this.blatt.querySelectorAll(".sw-griff").forEach((e) => e.remove());
    const g = this.gewaehlt();
    if (!g?.eintrag.aktiv) return;
    for (const ecke of ["lo", "ro", "lu", "ru"]) {
      const d = el("div", `sw-griff ${ecke}`);
      d.dataset.ecke = ecke;
      this.blatt.append(d);
    }
    this.legeGriffe(zuKasten(this.v!, g.r));
  }
  private legeGriffe(k: Kasten): void {
    const m = this.massstab();
    this.blatt.querySelectorAll<HTMLElement>(".sw-griff").forEach((g) => {
      g.style.left = `${g.dataset.ecke![0] === "l" ? k.l * m - GRIFF : k.r * m}px`;
      g.style.top = `${g.dataset.ecke![1] === "o" ? k.o * m - GRIFF : k.u * m}px`;
    });
  }

  private beschreiben(e: Eintrag): string {
    if (e.block !== undefined) return zweifelTexte().eintrag;
    if (!e.vorschlag) return "Schwärzung von Hand";
    return `Vorschlag${e.aktiv ? "" : " (zurückgenommen)"} – ${typName(e.vorschlag.typ, this.modell.art)}: ${e.vorschlag.begruendung} ` +
      `(Sicherheit: ${SICHERHEIT[e.vorschlag.sicherheit]})`;
  }
  /** „Unsichere Stelle 2 von 5. “, wenn e ein unsicherer Vorschlag ist (gezählt mit den ungeprüften Tabellen) */
  private reihe(e: Eintrag): string {
    const liste = this.modell.pruefliste(), i = e.vorschlag?.sicherheit === "unsicher" ? liste.findIndex((x) => x.fund && this.modell.eintragZu(x.fund) === e) : -1;
    return i < 0 ? "" : `Unsichere Stelle ${i + 1} von ${liste.length}. `;
  }
  private zeigeInfo(e = this.gewaehlt()?.eintrag): void {
    const text = e ? this.reihe(e) + this.beschreiben(e) : "Rechteck mit Maus oder Finger aufziehen. Antippen zeigt den Grund eines Vorschlags. " +
      "Tastatur: Pfeile verschieben, Umschalt+Pfeile ändern die Größe, Entf entfernt.";
    if (this.info.textContent !== text) this.info.textContent = text;
  }

  /** Karten der zweifelhaften Tabellen dieser Seite: Warnung und die zwei Entscheidungen */
  private zeichneTabellen(): void {
    const t = zweifelTexte(), alle = this.modell.zweifel.filter((z) => z.nr === this.nr);
    this.tabellen.textContent = "";
    alle.forEach((z, i) => {
      const karte = el("div", `sw-tabelle ${z.entscheidung}`);
      karte.classList.toggle("gewaehlt", this.blockWahl === z.id);
      karte.dataset.block = String(z.id);
      karte.setAttribute("role", "group");
      const titel = t.titel(i + 1, alle.length);
      karte.setAttribute("aria-label", titel);
      karte.append(el("b", "", titel));
      const knoepfe = el("div", "sw-tabelleknoepfe");
      const taste = (k: HTMLButtonElement, name: string) => { k.dataset.taste = `b${z.id}${name}`; return k; };
      if (z.entscheidung === "offen") {
        karte.append(el("p", "", t.warnung));
        knoepfe.append(
          taste(knopf(t.schwaerzen, () => this.entscheiden(z, "geschwaerzt"), "primaer"), "s"),
          taste(knopf(t.lassen, () => this.entscheiden(z, "gelassen")), "l"),
        );
      } else {
        karte.append(el("p", "", `${t.warnung} ${z.entscheidung === "geschwaerzt" ? t.geschwaerzt : t.gelassen}`));
        knoepfe.append(taste(knopf(t.aendern, () => this.entscheiden(z, "offen")), "a"));
      }
      karte.append(knoepfe);
      this.tabellen.append(karte);
    });
  }
  private entscheiden(z: Zweifel, entscheidung: Zweifel["entscheidung"]): void {
    this.blockWahl = z.id;
    this.modell.entscheiden(z, entscheidung);
    // Fokus auf den ersten Knopf der Karte (die gedrückten sind jetzt weg)
    this.tabellen.querySelector<HTMLElement>(`.sw-tabelle[data-block="${z.id}"] button`)?.focus({ preventScroll: true });
  }

  /** Von außen (Speichern gesperrt, grund = was fehlt): Seite des Blocks zeigen, Block markieren und seine Karte in den Blick */
  async zweifelZeigen(z: Zweifel, fokus = true, grund = ""): Promise<void> {
    if (z.nr !== this.nr || !this.dialog.open) await this.zeigen(z.nr);
    if (this.nr !== z.nr) return;
    this.wahl = null;
    this.blockWahl = z.id;
    this.aktualisieren();
    this.blatt.querySelector(".sw-zweifel.gewaehlt")?.scrollIntoView({ block: "center", inline: "center" });
    this.leiste.scrollTop = 0;
    const t = zweifelTexte();
    this.info.textContent = grund ? `${grund} ${t.warnung}` : `${this.zaehler(z)}${t.warnung}`;
    if (fokus) this.tabellen.querySelector<HTMLElement>(`.sw-tabelle[data-block="${z.id}"] button`)?.focus({ preventScroll: true });
  }
  private zaehler(z: Zweifel): string {
    const liste = this.modell.pruefliste(), i = liste.findIndex((x) => x.zweifel === z);
    return i < 0 ? "" : `${zweifelTexte().titel(1, 1)} – ${i + 1} / ${liste.length}. `;
  }

  private zeichneListe(): void {
    const merke = (document.activeElement as HTMLElement | null)?.dataset.taste;
    this.zeichneTabellen();
    this.hinweis.textContent = "";
    if (this.modell.ohneText.has(this.nr)) this.hinweis.append(el("p", "sw-warnung", OHNE_TEXT));
    if (this.modell.mitFormular.has(this.nr)) this.hinweis.append(el("p", "sw-warnung", MIT_FORMULAR));
    if (this.modell.suche === "fehler") this.hinweis.append(el("p", "sw-warnung", this.modell.fehler));
    const alle = this.modell.aufSeite(this.nr);
    this.alleWeg.disabled = !alle.some((e) => e.aktiv);
    this.liste.textContent = "";
    if (!alle.length) this.liste.append(el("p", "hinweis", "Noch keine Schwärzung auf dieser Seite."));
    alle.forEach((e, n) => {
      const zeile = el("div", "sw-zeile");
      zeile.classList.toggle("block", e.block !== undefined);
      zeile.classList.toggle("gewaehlt", this.wahl?.id === e.id);
      zeile.classList.toggle("aus", !e.aktiv);
      const zeig = el("button", "sw-stelle");
      zeig.type = "button";
      zeig.dataset.taste = `w${e.id}`;
      zeile.classList.toggle("unsicher", e.vorschlag?.sicherheit === "unsicher");
      zeig.append(el("b", "", `${n + 1}. ${e.vorschlag ? typName(e.vorschlag.typ, this.modell.art) : e.block !== undefined ? zweifelTexte().eintrag : "Von Hand"}`));
      if (e.vorschlag) {
        const unsicher = e.vorschlag.sicherheit === "unsicher" ? ", unsicher" : "";
        zeig.append(el("span", "", e.vorschlag.text), el("small", "", (e.aktiv ? "Vorschlag" : "zurückgenommen") + unsicher));
      }
      zeig.addEventListener("click", () => {
        this.waehlen({ id: e.id, i: 0 });
        this.blatt.querySelector(".sw-rechteck.gewaehlt")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      const schalter = !e.vorschlag ? knopf("Löschen", () => this.modell.entfernen([e]))
        : knopf(e.aktiv ? "Zurücknehmen" : "Schwärzen", () => this.modell.setzen([e], !e.aktiv));
      schalter.dataset.taste = `s${e.id}`;
      zeile.append(zeig, schalter);
      const gleiche = e.vorschlag ? this.modell.gleiche(e) : [];
      if (this.wahl?.id === e.id && gleiche.length > 1) {
        const ueberall = knopf(`Auf allen geöffneten Seiten ${e.aktiv ? "zurücknehmen" : "schwärzen"} (${gleiche.length} Stellen)`, () => this.modell.setzen(gleiche, !e.aktiv), "sw-ueberall");
        ueberall.dataset.taste = `u${e.id}`;
        zeile.append(ueberall);
      }
      this.liste.append(zeile);
    });
    if (merke && document.activeElement === document.body) {
      const ziel = this.leiste.querySelector<HTMLElement>(`[data-taste="${merke}"]`) ?? this.liste.querySelector<HTMLElement>("button") ?? this.zeichnen;
      ziel.focus({ preventScroll: true });
    }
  }

  /**
   * Nächster unsicherer Vorschlag oder ungeprüfter Block nach dem gewählten, sonst der erste ab dieser Seite; nach dem
   * letzten wieder der erste.
   */
  private async naechsteUnsichere(): Promise<void> {
    const liste = this.modell.pruefliste();
    if (!liste.length) return;
    const nr = (x: (typeof liste)[number]) => x.fund?.nr ?? x.zweifel!.nr;
    const stelle = (x: (typeof liste)[number]) => x.fund?.vorschlag.stelle ?? x.zweifel!.start;
    const jetzt = this.gewaehlt()?.eintrag;
    const block = this.modell.zweifel.find((z) => z.id === this.blockWahl);
    let k: number;
    const i = jetzt ? liste.findIndex((x) => x.fund && this.modell.eintragZu(x.fund) === jetzt) : -1;
    if (i >= 0) k = (i + 1) % liste.length;
    else if (block) {
      // nach dem gewählten Block; ist er eben entschieden worden, steht er nicht mehr in der Liste
      const n = liste.findIndex((x) => nr(x) > block.nr || (nr(x) === block.nr && stelle(x) > block.start));
      k = n < 0 ? 0 : n;
    } else k = Math.max(0, liste.findIndex((x) => nr(x) >= this.nr));
    const ziel = liste[k];
    if (ziel.zweifel) {
      await this.zweifelZeigen(ziel.zweifel, false);
      this.pruefen.focus({ preventScroll: true });
      return;
    }
    const f = ziel.fund;
    this.blockWahl = null;
    if (f.nr !== this.nr) await this.zeigen(f.nr);
    const e = this.modell.eintragZu(f);
    if (!e || this.nr !== f.nr) return;
    this.waehlen({ id: e.id, i: 0 });
    const d = this.blatt.querySelector<HTMLElement>(".sw-rechteck.gewaehlt");
    d?.scrollIntoView({ block: "center", inline: "center" });
    this.leiste.scrollTop = 0; // Beschreibung und Knopf bleiben sichtbar
    this.pruefen.focus({ preventScroll: true }); // nochmals drücken springt weiter
  }

  // ---------- Auswahl ----------
  private kennung(ziel: EventTarget | null): { id: number; i: number } | null {
    const d = (ziel as Element | null)?.closest?.<HTMLElement>(".sw-rechteck");
    return d ? { id: Number(d.dataset.id), i: Number(d.dataset.i) } : null;
  }
  private istWahl(w: { id: number; i: number }): boolean {
    return this.wahl?.id === w.id && this.wahl.i === w.i;
  }
  private gewaehlt(): { eintrag: Eintrag; r: Rechteck } | null {
    const eintrag = this.modell.aufSeite(this.nr).find((e) => e.id === this.wahl?.id);
    const r = eintrag?.rechtecke[this.wahl!.i];
    return eintrag && r ? { eintrag, r } : null;
  }
  private waehlen(w: { id: number; i: number } | null): void {
    this.wahl = w;
    if (w) this.blockWahl = null;
    this.blatt.querySelectorAll<HTMLElement>(".sw-rechteck").forEach((d) => d.classList.toggle("gewaehlt", this.istWahl(this.kennung(d)!)));
    this.zeichneGriffe();
    this.zeichneListe();
    this.zeigeInfo();
  }
  private aendern(k: Kasten): void {
    const g = this.gewaehlt();
    if (g) g.eintrag.rechtecke[this.wahl!.i] = zuRechteck(this.v!, k);
  }
  private einfuegen(): void {
    const v = this.v!, m = this.massstab(), b = this.buehne.getBoundingClientRect(), s = this.blatt.getBoundingClientRect();
    // In die Mitte des sichtbaren Ausschnitts
    const x = klemmen((b.left + b.width / 2 - s.left) / m, 40, v.width - 40), y = klemmen((b.top + b.height / 2 - s.top) / m, 10, v.height - 10);
    const e = this.modell.hinzufuegen(this.nr, zuRechteck(v, { l: x - 40, r: x + 40, o: y - 8, u: y + 8 }));
    this.waehlen({ id: e.id, i: 0 });
    this.blatt.querySelector<HTMLElement>(".sw-rechteck.gewaehlt")?.focus();
  }
  private zeichenmodus(an: boolean): void {
    this.zeichnet = an;
    this.zeichnen.setAttribute("aria-pressed", String(an));
    this.blatt.classList.toggle("zeichnet", an);
  }

  // ---------- Maus und Finger ----------
  private punkt(ev: PointerEvent): { x: number; y: number } {
    const s = this.blatt.getBoundingClientRect(), v = this.v!;
    return { x: klemmen(((ev.clientX - s.left) / s.width) * v.width, 0, v.width), y: klemmen(((ev.clientY - s.top) / s.height) * v.height, 0, v.height) };
  }
  private runter(ev: PointerEvent): void {
    if (ev.button !== 0 || !ev.isPrimary || !this.v) return;
    const p = this.punkt(ev), ecke = (ev.target as HTMLElement).dataset.ecke ?? "";
    const w = this.kennung(ev.target);
    let art: Zug["art"] = "neu";
    let start: Kasten = { l: p.x, r: p.x, o: p.y, u: p.y };
    if (ecke) {
      art = "ziehen";
      start = zuKasten(this.v, this.gewaehlt()!.r);
    } else if (w && this.modell.aufSeite(this.nr).find((e) => e.id === w.id)?.aktiv) {
      art = "schieben";
      this.waehlen(w);
      start = zuKasten(this.v, this.gewaehlt()!.r);
    }
    this.zug = { art, ...p, start, ecke, bewegt: false };
    // Im Verschiebe-Modus gehört die Fingergeste dem Browser (Scrollen)
    if (this.zeichnet || ev.pointerType === "mouse" || ecke) this.blatt.setPointerCapture(ev.pointerId);
  }
  private bewegen(ev: PointerEvent): void {
    const z = this.zug, v = this.v;
    if (!v) return;
    if (!z) {
      const w = this.kennung(ev.target);
      this.zeigeInfo(this.modell.eintraege.find((e) => e.id === w?.id) ?? this.gewaehlt()?.eintrag);
      return;
    }
    const p = this.punkt(ev), m = this.massstab();
    if (!z.bewegt && Math.hypot(p.x - z.x, p.y - z.y) * m < 4) return;
    if (z.art === "neu" && !this.zeichnet) return;
    z.bewegt = true;
    let k = { ...z.start };
    if (z.art === "neu") k = { l: Math.min(p.x, z.x), r: Math.max(p.x, z.x), o: Math.min(p.y, z.y), u: Math.max(p.y, z.y) };
    else if (z.art === "schieben") {
      const dx = klemmen(p.x - z.x, -k.l, v.width - k.r), dy = klemmen(p.y - z.y, -k.o, v.height - k.u);
      k = { l: k.l + dx, r: k.r + dx, o: k.o + dy, u: k.u + dy };
    } else {
      const dx = p.x - z.x, dy = p.y - z.y;
      if (z.ecke[0] === "l") k.l = klemmen(k.l + dx, 0, k.r - MINDEST); else k.r = klemmen(k.r + dx, k.l + MINDEST, v.width);
      if (z.ecke[1] === "o") k.o = klemmen(k.o + dy, 0, k.u - MINDEST); else k.u = klemmen(k.u + dy, k.o + MINDEST, v.height);
    }
    if (z.art === "neu") {
      const d = this.blatt.querySelector<HTMLElement>(".sw-neu") ?? this.blatt.appendChild(el("div", "sw-neu"));
      this.lege(d, k);
    } else {
      this.aendern(k);
      const d = this.blatt.querySelector<HTMLElement>(".sw-rechteck.gewaehlt");
      if (d) this.lege(d, k);
      // Nur versetzen, nicht neu anlegen: Der gezogene Anfasser muss erhalten bleiben
      this.legeGriffe(k);
    }
  }
  private hoch(ev: PointerEvent): void {
    const z = this.zug, v = this.v;
    this.zug = null;
    this.blatt.querySelector(".sw-neu")?.remove();
    if (!z || !v) return;
    const p = this.punkt(ev);
    if (z.art === "neu" && z.bewegt) {
      const k = { l: Math.min(p.x, z.x), r: Math.max(p.x, z.x), o: Math.min(p.y, z.y), u: Math.max(p.y, z.y) };
      if (k.r - k.l < MINDEST) k.r = Math.min(v.width, k.l + MINDEST);
      if (k.u - k.o < MINDEST) k.u = Math.min(v.height, k.o + MINDEST);
      const e = this.modell.hinzufuegen(this.nr, zuRechteck(v, k));
      this.waehlen({ id: e.id, i: 0 });
      this.blatt.querySelector<HTMLElement>(".sw-rechteck.gewaehlt")?.focus({ preventScroll: true });
    } else if (z.art === "neu") {
      this.waehlen(this.naechstes(p));
    } else if (z.bewegt) {
      this.modell.verschoben();
    }
  }
  /** Antippen: das nächste Rechteck, das höchstens 22 px entfernt ist – trifft auch schmale Zeilen (Ziel 44 px). */
  private naechstes(p: { x: number; y: number }): { id: number; i: number } | null {
    const nah = this.modell.aufSeite(this.nr).flatMap((e) => e.rechtecke.map((r, i) => {
      const k = zuKasten(this.v!, r);
      return { id: e.id, i, d: Math.hypot(Math.max(k.l - p.x, 0, p.x - k.r), Math.max(k.o - p.y, 0, p.y - k.u)) };
    })).sort((a, b) => a.d - b.d)[0];
    return nah && nah.d <= GRIFF / 2 / this.massstab() ? { id: nah.id, i: nah.i } : null;
  }

  // ---------- Tastatur ----------
  private taste(ev: KeyboardEvent): void {
    const g = this.gewaehlt(), v = this.v;
    if (!g || !v || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const e = g.eintrag;
    if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      if (!e.aktiv) return;
      this.modell.entfernen([e]);
      if (!e.vorschlag) (this.blatt.querySelector<HTMLElement>(".sw-rechteck") ?? this.zeichnen).focus({ preventScroll: true });
    } else if ((ev.key === "Enter" || ev.key === " ") && e.vorschlag) {
      ev.preventDefault();
      this.modell.setzen([e], !e.aktiv);
    } else if (ev.key.startsWith("Arrow") && e.aktiv) {
      ev.preventDefault();
      const s = 2, k = zuKasten(v, g.r);
      const dx = ev.key === "ArrowLeft" ? -s : ev.key === "ArrowRight" ? s : 0, dy = ev.key === "ArrowUp" ? -s : ev.key === "ArrowDown" ? s : 0;
      if (ev.shiftKey) {
        k.r = klemmen(k.r + dx, k.l + MINDEST, v.width);
        k.u = klemmen(k.u + dy, k.o + MINDEST, v.height);
      } else {
        const x = klemmen(dx, -k.l, v.width - k.r), y = klemmen(dy, -k.o, v.height - k.u);
        k.l += x; k.r += x; k.o += y; k.u += y;
      }
      this.aendern(k);
      this.modell.verschoben();
    }
  }
}
