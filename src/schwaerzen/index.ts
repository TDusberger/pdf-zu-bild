// Programmteil „Schwärzen“: wird von main.ts mit der ersten PDF nachgeladen (die Startdateien wachsen nicht).
//  - Knopf „Schwärzen“ je Seite (editor.ts), darin Vorschläge aus der Textebene (vorschlaege.ts) und Übersicht (uebersicht.ts)
//  - einbrennen(): deckt die Rechtecke in den Pixeln des erzeugten Bildes schwarz ab
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import stilAdresse from "./schwaerzen.css?url";
import { ctx2d, neuesCanvas } from "../bild";
import { el, knopf } from "./dom";
import { Editor, zuKasten } from "./editor";
import { Modell } from "./modell";
import { frage, gesamtstand, kachelKnopf, LADEFEHLER, MIT_FORMULAR, OHNE_TEXT, seitenKurz, SUCHE_LAEUFT, zweifelTexte, type Art } from "./texte";
import { warnen, warnungSchliessen } from "./warnung";

export interface Umgebung {
  doc: PDFDocumentProxy;
  kacheln: HTMLElement[]; // Seite 1 zuerst
  aktion: (fn: () => Promise<void>) => Promise<void>;
  zeigeMeldung: (text: string, art?: "info" | "ok" | "fehler", dauerMs?: number) => void;
}

// Eigenes <link>, damit die Gestaltung nicht in der Startdatei landet (CSP: style-src 'self')
const stil = document.createElement("link");
stil.rel = "stylesheet";
stil.href = stilAdresse;
document.head.append(stil);

interface Sitzung { u: Umgebung; modell: Modell; editor: Editor; seiten: Map<number, PDFPageProxy>; knoepfe: HTMLButtonElement[]; gesamt: HTMLElement; gesucht: boolean }
let sitzung: Sitzung | null = null;
/** Art des Dokuments: gilt bis zum Neuladen der Seite, auch für weitere PDFs, und wird nirgends gespeichert. */
let art: Art = "medizin";

/** Vorschau ohne Schwärzungen, angelegt beim ersten Schwärzen der Seite. */
const roh = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** Deckt alle geltenden Schwärzungen der Seite in den Pixeln ab. Kanten werden nach außen auf ganze Pixel gerundet. */
export function einbrennen(nr: number, bild: HTMLCanvasElement, ansicht: ReturnType<PDFPageProxy["getViewport"]>): void {
  const ctx = ctx2d(bild);
  ctx.fillStyle = "#000000";
  for (const { r } of sitzung?.modell.aktiveRechtecke(nr) ?? []) {
    const k = zuKasten(ansicht, r);
    const x = Math.floor(k.l), y = Math.floor(k.o);
    ctx.fillRect(x, y, Math.ceil(k.r) - x, Math.ceil(k.u) - y);
  }
}

/** Teilt Seiten danach auf, ob auf ihnen mindestens eine Schwärzung gilt. */
function aufteilen(modell: Modell, nrn: number[]): { mit: number[]; ohne: number[] } {
  const geschwaerzt = new Set(modell.eintraege.filter((e) => e.aktiv).map((e) => e.nr));
  return { mit: nrn.filter((nr) => geschwaerzt.has(nr)), ohne: nrn.filter((nr) => !geschwaerzt.has(nr)) };
}

/**
 * Vor dem Kopieren und Speichern. true = nicht fortfahren.
 * - Ungeprüfte Tabellen auf diesen Seiten sperren: Meldung, was fehlt, und Sprung zur ersten in den Editor.
 * - Rückfrage, wenn unter den Seiten geschwärzte und ungeschwärzte sind.
 */
export async function abgebrochen(nrn: number[], kopieren: boolean): Promise<boolean> {
  if (!sitzung) return false;
  const offen = sitzung.modell.offeneZweifel(nrn);
  if (offen.length) {
    const text = zweifelTexte().gesperrt(seitenKurz([...new Set(offen.map((z) => z.nr))]), offen.length);
    sitzung.u.zeigeMeldung(text, "fehler", 10000);
    void sitzung.editor.zweifelZeigen(offen[0], true, text);
    return true;
  }
  const { mit, ohne } = aufteilen(sitzung.modell, nrn);
  return !!mit.length && !!ohne.length && !(await warnen(frage(mit, ohne), kopieren ? "Trotzdem kopieren" : "Trotzdem speichern"));
}

/** Neues oder kein Dokument: alle Schwärzungen verwerfen. */
export function verwerfen(): void {
  warnungSchliessen();
  sitzung?.editor.schliessen();
  sitzung?.gesamt.remove();
  sitzung = null;
}

export function starten(u: Umgebung): void {
  verwerfen();
  const modell = new Modell(() => aktualisieren());
  const s: Sitzung = {
    u, modell, seiten: new Map(), knoepfe: [], gesamt: el("p", "sw-warnung sw-gesamt"), gesucht: false,
    editor: new Editor(u.doc, modell, () => void suchen(s), () => { if (sitzung === s && modell.suche === "laeuft") u.zeigeMeldung(SUCHE_LAEUFT); }, {
      lesen: () => art,
      // Neue Vorschläge mit der neuen Art; läuft gerade eine Suche, folgt die neue danach (siehe suchen)
      setzen: (neu) => { art = neu; if (modell.suche !== "laeuft" && modell.suche !== "offen") void suchen(s); },
    }),
  };
  sitzung = s;

  u.kacheln.forEach((kachel, i) => {
    const k = knopf("Schwärzen", () => {
      void s.editor.zeigen(i + 1);
      if (modell.suche === "offen") void suchen(s); // einmal je Dokument, beim ersten Öffnen
    }, "sw-oeffnen");
    s.knoepfe.push(k);
    kachel.querySelector(".vorschau")!.after(k);
  });
}

/** Sucht im ganzen Dokument. Läuft über aktion(): Währenddessen entsteht kein Bild ohne die Vorschläge. */
async function suchen(s: Sitzung): Promise<void> {
  const { modell, editor, u } = s;
  if (modell.suche === "laeuft") return;
  modell.suche = "laeuft";
  editor.fortschritt("");
  let dran = false;
  let fehler = false;
  const mit = art;
  while (!dran && sitzung === s) {
    await u.aktion(async () => {
      dran = true;
      try {
        const { vorschlaegeErmitteln } = await import("./vorschlaege");
        await vorschlaegeErmitteln(u.doc, modell, (t) => editor.fortschritt(t), () => sitzung === s, mit);
      } catch (e) {
        if (sitzung !== s) return; // inzwischen andere PDF
        console.error(e);
        fehler = true;
        modell.suche = "fehler";
        const text = e instanceof Error ? e.message : String(e);
        modell.fehler = text === LADEFEHLER ? text : `Die Suche ist fehlgeschlagen, Schwärzen von Hand geht weiterhin. (${text})`;
      }
    });
    if (!dran) await new Promise((r) => setTimeout(r, 300)); // es wird noch gespeichert oder kopiert
  }
  if (sitzung !== s) return;
  if (!fehler && art !== mit) return suchen(s); // Art wurde während der Suche geändert
  s.gesucht = true;
  aktualisieren();
  if (!editor.offen) u.zeigeMeldung(fehler ? modell.fehler : `Suche beendet. ${s.gesamt.textContent}`, fehler ? "fehler" : "ok", 8000);
}

/** Ab dem Ende der ersten Suche dauerhaft sichtbar: welche Seiten geschwärzt sind und welche nicht. */
function gesamtZeigen(s: Sitzung): void {
  const { modell, gesamt } = s;
  const stellen = modell.eintraege.filter((e) => e.aktiv).length;
  if (!s.gesucht || (modell.suche === "laeuft" && !stellen)) return; // Ergebnis der neuen Suche abwarten
  const { mit, ohne } = aufteilen(modell, s.u.kacheln.map((_, i) => i + 1));
  gesamt.textContent = gesamtstand(mit, ohne, stellen, modell.funde.length, modell.suche === "fehler");
  if (!gesamt.isConnected) document.getElementById("pruefHinweis")!.after(gesamt);
}

function aktualisieren(): void {
  const s = sitzung;
  if (!s) return;
  s.u.kacheln.forEach((kachel, i) => {
    const nr = i + 1;
    const n = s.modell.aufSeite(nr).filter((e) => e.aktiv).length;
    s.knoepfe[i].textContent = kachelKnopf(n);
    const text = [s.modell.offeneZweifel([nr]).length ? zweifelTexte().kachel : "", s.modell.ohneText.has(nr) ? OHNE_TEXT : s.modell.mitFormular.has(nr) ? MIT_FORMULAR : ""].filter(Boolean).join(" ");
    let hinweis = kachel.querySelector(".sw-kachelhinweis");
    if (text && !hinweis) s.knoepfe[i].after((hinweis = el("p", "hinweis sw-kachelhinweis")));
    if (hinweis) hinweis.textContent = text;
    void vorschauZeichnen(nr);
  });
  gesamtZeigen(s);
  s.editor.aktualisieren();
}

/** Zeichnet die Schwärzungen in die kleine Vorschau; Vorschläge bekommen einen orangefarbenen Rahmen (Zustandsfarbe „Vorschlag“). */
export async function vorschauZeichnen(nr: number): Promise<void> {
  const s = sitzung;
  const canvas = s?.u.kacheln[nr - 1]?.querySelector<HTMLCanvasElement>(".vorschau canvas");
  if (!s || !canvas) return;
  const rechtecke = s.modell.aktiveRechtecke(nr);
  if (!rechtecke.length && !roh.has(canvas)) return;
  if (!s.seiten.has(nr)) {
    const seite = await s.u.doc.getPage(nr).catch((e: unknown) => { if (sitzung === s) throw e; });
    if (seite) s.seiten.set(nr, seite);
  }
  if (sitzung !== s) return; // inzwischen andere PDF
  const seite = s.seiten.get(nr)!;
  if (!roh.has(canvas)) {
    const kopie = neuesCanvas(canvas.width, canvas.height);
    ctx2d(kopie).drawImage(canvas, 0, 0);
    roh.set(canvas, kopie);
  }
  const ctx = ctx2d(canvas);
  ctx.drawImage(roh.get(canvas)!, 0, 0);
  const ansicht = seite.getViewport({ scale: canvas.width / seite.getViewport({ scale: 1 }).width });
  einbrennen(nr, canvas, ansicht);
  ctx.strokeStyle = "#f0a350"; // wie --vorschlag in schwaerzen.css
  for (const { r, vorschlag } of s.modell.aktiveRechtecke(nr)) {
    if (!vorschlag) continue;
    const k = zuKasten(ansicht, r);
    ctx.strokeRect(k.l, k.o, k.r - k.l, k.u - k.o);
  }
}
