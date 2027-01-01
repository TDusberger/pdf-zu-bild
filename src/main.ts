import "./style.css";
import { pdfOeffnen, seiteRendern, type PDFDocumentProxy } from "./pdf";
import { alsPngBlob } from "./bild";
import { plattformStarten } from "#plattform";
import { T } from "./texte";

// ---------- DOM ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ablage = $<HTMLElement>("ablage");
const dateiwahl = $<HTMLInputElement>("dateiwahl");
const dateiinfo = $<HTMLElement>("dateiinfo");
const dpiFeld = $<HTMLSelectElement>("dpi");
const zielbreiteFeld = $<HTMLInputElement>("zielbreite");
const zuschneidenFeld = $<HTMLInputElement>("zuschneiden");
const zusammenFeld = $<HTMLInputElement>("zusammenfuegen");
const werkzeuge = $<HTMLElement>("werkzeuge");
const auswahlInfo = $<HTMLElement>("auswahlInfo");
const meldung = $<HTMLElement>("meldung");
const seitenBereich = $<HTMLElement>("seiten");
const btnAlleWaehlen = $<HTMLButtonElement>("alleWaehlen");
const btnKeineWaehlen = $<HTMLButtonElement>("keineWaehlen");
const btnAuswahlKopieren = $<HTMLButtonElement>("auswahlKopieren");
const btnAuswahlSpeichern = $<HTMLButtonElement>("auswahlSpeichern");
const btnAlleSpeichern = $<HTMLButtonElement>("alleSpeichern");

// ---------- Zustand ----------
interface Seite {
  nr: number;
  gewaehlt: boolean;
  kachel: HTMLElement;
  haken: HTMLInputElement;
}
let dokument: PDFDocumentProxy | null = null;
/** Abbruchsignal der aktuellen Datei: schließt ihre PDF, auch während sie noch geöffnet wird. */
let offenesPdf: AbortController | null = null;
let pdfName = "dokument";
let seiten: Seite[] = [];
let ladeLauf = 0; // erhöht sich bei jedem neuen PDF, um alte Vorschau-Läufe abzubrechen
let beschaeftigt = false;
// Schwärzen (src/schwaerzen/) ist ein eigener Programmteil und wird erst mit der ersten PDF geladen
let schwaerzen: typeof import("./schwaerzen") | null = null;

// ---------- Meldungen ----------
let meldungTimer = 0;
function zeigeMeldung(text: string, art: "info" | "ok" | "fehler" = "info", dauerMs = 0): void {
  window.clearTimeout(meldungTimer);
  meldung.textContent = text;
  // Die Meldung schwebt am unteren Rand (verschiebt die Kacheln nicht) – daher schließbar
  const zu = document.createElement("button");
  zu.type = "button";
  zu.className = "meldung-zu";
  zu.textContent = "×";
  zu.title = "Meldung schließen";
  zu.setAttribute("aria-label", "Meldung schließen");
  zu.addEventListener("click", versteckeMeldung);
  meldung.append(zu);
  meldung.className = `meldung ${art}`;
  meldung.hidden = false;
  if (dauerMs > 0) meldungTimer = window.setTimeout(() => (meldung.hidden = true), dauerMs);
}
function versteckeMeldung(): void {
  window.clearTimeout(meldungTimer);
  meldung.hidden = true;
}

/** Kurzzeitige Rückmeldung direkt auf dem Knopf (z. B. „Kopiert ✓“). */
function knopfRueckmeldung(knopf: HTMLButtonElement, text: string, art: "erfolg" | "misserfolg"): void {
  const original = knopf.dataset.text ?? knopf.textContent ?? "";
  knopf.dataset.text = original;
  knopf.textContent = text;
  knopf.classList.add(art);
  window.setTimeout(() => {
    knopf.textContent = original;
    knopf.classList.remove(art);
  }, 2000);
}

function fehlerText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// ---------- Einstellungen ----------
interface Einstellungen {
  dpi: number;
  zielbreite: number | null;
  zuschneiden: boolean;
}
function einstellungen(): Einstellungen {
  const zb = parseInt(zielbreiteFeld.value, 10);
  return {
    dpi: parseInt(dpiFeld.value, 10) || 150,
    zielbreite: Number.isFinite(zb) && zb >= 50 ? Math.min(zb, 10000) : null,
    zuschneiden: zuschneidenFeld.checked,
  };
}

// ---------- Bild einer Seite erzeugen ----------
/** Pixel pro Millimeter bei einem Render-Faktor (Faktor 1 = 72 dpi). */
const pxProMm = (faktor: number) => (faktor * 72) / 25.4;

/**
 * Rendert eine Seite. Der Maßstab bezieht sich immer auf die VOLLE Seite:
 * Mit Zielbreite wird die volle Seitenbreite auf die Zielbreite gebracht; das
 * Zuschneiden geschieht danach. Dadurch haben alle Seiten dieselbe Schriftgröße,
 * zugeschnittene Seiten sind entsprechend schmaler als die Zielbreite.
 */
async function seitenBild(nr: number, e: Einstellungen): Promise<{ bild: HTMLCanvasElement; faktor: number }> {
  if (!dokument) throw new Error("Kein PDF geladen.");
  const seite = await dokument.getPage(nr);
  const breite72 = seite.getViewport({ scale: 1 }).width;
  const faktor = e.zielbreite ? e.zielbreite / breite72 : e.dpi / 72;
  let bild = await seiteRendern(seite, faktor);
  schwaerzen?.einbrennen(nr, bild, seite.getViewport({ scale: faktor })); // vor dem Zuschneiden: Koordinaten der vollen Seite
  if (e.zuschneiden) bild = (await import("./zuschnitt")).raenderAbschneiden(bild, Math.max(1, Math.round(pxProMm(faktor)))); // ca. 1 mm Rand
  return { bild, faktor };
}

async function bildFuerSeiten(nrn: number[], e: Einstellungen): Promise<HTMLCanvasElement> {
  if (nrn.length === 1) return (await seitenBild(nrn[0], e)).bild;
  const bilder: HTMLCanvasElement[] = [];
  let faktor = 0;
  for (const nr of nrn) {
    const r = await seitenBild(nr, e);
    bilder.push(r.bild);
    faktor = Math.max(faktor, r.faktor);
  }
  // Linksbündig stapeln, ca. 2,5 mm Abstand (aus dem tatsächlichen Render-Faktor)
  return (await import("./zuschnitt")).untereinander(bilder, Math.round(2.5 * pxProMm(faktor)));
}

// ---------- Dateinamen ----------
function seitenKuerzel(nr: number): string {
  const stellen = Math.max(2, String(seiten.length).length);
  return "S" + String(nr).padStart(stellen, "0");
}
function dateiname(nrn: number[]): string {
  if (nrn.length === 1) return `${pdfName}_${seitenKuerzel(nrn[0])}.png`;
  return `${pdfName}_${seitenKuerzel(nrn[0])}-${seitenKuerzel(nrn[nrn.length - 1])}.png`;
}

// ---------- Speichern ----------
function herunterladen(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function bildSpeichern(bild: HTMLCanvasElement, nrn: number[]): Promise<void> {
  const name = dateiname(nrn);
  herunterladen(await alsPngBlob(bild), name);
  zeigeMeldung(`${name} gespeichert (Download-Ordner).`, "ok", 5000);
}

const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** Speichert mehrere Seiten als einzelne PNG-Dateien. Nutzt – wenn verfügbar – einen Ordnerdialog. */
async function mehrereSpeichern(nrn: number[]): Promise<void> {
  const e = einstellungen();
  type OrdnerHandle = { getFileHandle(n: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> };
  const picker = (window as unknown as { showDirectoryPicker?: (o?: object) => Promise<OrdnerHandle> }).showDirectoryPicker;

  let ordner: OrdnerHandle | null = null;
  if (picker && nrn.length > 1) {
    try {
      ordner = await picker({ mode: "readwrite", id: "pdf-zu-bild" });
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return; // Benutzer hat abgebrochen
      ordner = null; // z. B. nicht erlaubt -> auf Einzel-Downloads ausweichen
    }
  }

  for (let i = 0; i < nrn.length; i++) {
    zeigeMeldung(`Seite ${i + 1} von ${nrn.length} wird erzeugt …`);
    const blob = await alsPngBlob((await seitenBild(nrn[i], e)).bild);
    const name = dateiname([nrn[i]]);
    if (ordner) {
      const datei = await (await ordner.getFileHandle(name, { create: true })).createWritable();
      await datei.write(blob);
      await datei.close();
    } else {
      herunterladen(blob, name);
      await pause(300); // Browser verwerfen sonst gelegentlich schnell aufeinanderfolgende Downloads
    }
  }
  zeigeMeldung(
    ordner
      ? `${nrn.length} Bild(er) im gewählten Ordner gespeichert.`
      : `${nrn.length} Bild(er) gespeichert (Download-Ordner). Falls der Browser fragt, „Mehrere Downloads zulassen“ bestätigen.`,
    "ok",
    8000,
  );
}

// ---------- Kopieren ----------
const KOPIER_HINWEIS = T.kopierHinweis;

async function kopieren(knopf: HTMLButtonElement, nrn: number[]): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined" || !window.isSecureContext) {
    knopfRueckmeldung(knopf, "Nicht möglich", "misserfolg");
    zeigeMeldung(KOPIER_HINWEIS, "fehler");
    return;
  }
  const e = einstellungen();
  let bildFehler: unknown = null;
  // Das Bild wird als Promise übergeben: so bleibt die Benutzeraktion (Klick) für die
  // Zwischenablage gültig, auch wenn das Rendern einen Moment dauert.
  const pngPromise = bildFuerSeiten(nrn, e)
    .then(alsPngBlob)
    .catch((err) => {
      bildFehler = err;
      throw err;
    });
  pngPromise.catch(() => {}); // unbehandelte Ablehnung vermeiden
  zeigeMeldung("Bild wird erzeugt …");
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngPromise })]);
    knopfRueckmeldung(knopf, "Kopiert ✓", "erfolg");
    zeigeMeldung(T.kopiert, "ok", 5000);
  } catch (err) {
    knopfRueckmeldung(knopf, "Fehlgeschlagen", "misserfolg");
    if (bildFehler) zeigeMeldung("Bild konnte nicht erzeugt werden: " + fehlerText(bildFehler), "fehler");
    else zeigeMeldung(`${KOPIER_HINWEIS} (Technische Meldung: ${fehlerText(err)})`, "fehler");
  }
}

// ---------- Aktionen absichern ----------
/** Mit nrn: sperrt bei ungeprüften Tabellen und fragt nach, wenn nur ein Teil dieser Seiten geschwärzt ist (schwaerzen/index.ts). */
async function aktion(fn: () => Promise<void>, nrn?: number[], kopie = false): Promise<void> {
  if (beschaeftigt) return;
  beschaeftigt = true;
  document.body.style.cursor = "progress";
  try {
    if (nrn && (await schwaerzen?.abgebrochen(nrn, kopie))) return;
    await fn();
  } catch (err) {
    zeigeMeldung("Fehler: " + fehlerText(err), "fehler");
  } finally {
    beschaeftigt = false;
    document.body.style.cursor = "";
  }
}

// ---------- Auswahl ----------
function gewaehlteNrn(): number[] {
  return seiten.filter((s) => s.gewaehlt).map((s) => s.nr);
}
function auswahlAktualisieren(): void {
  const n = gewaehlteNrn().length;
  auswahlInfo.textContent = `${n} von ${seiten.length} Seite(n) ausgewählt`;
  btnAuswahlKopieren.disabled = n === 0;
  btnAuswahlSpeichern.disabled = n === 0;
  for (const s of seiten) s.kachel.classList.toggle("gewaehlt", s.gewaehlt);
}
function alleSetzen(wert: boolean): void {
  for (const s of seiten) {
    s.gewaehlt = wert;
    s.haken.checked = wert;
  }
  auswahlAktualisieren();
}

// ---------- PDF laden ----------
function kachelErstellen(nr: number): Seite {
  const kachel = document.createElement("article");
  kachel.className = "kachel";

  const kopf = document.createElement("div");
  kopf.className = "kachel-kopf";
  const label = document.createElement("label");
  const haken = document.createElement("input");
  haken.type = "checkbox";
  label.append(haken, document.createTextNode(`Seite ${nr}`));
  kopf.append(label);

  const vorschau = document.createElement("div");
  vorschau.className = "vorschau";
  vorschau.textContent = "…";

  const btnKopieren = document.createElement("button");
  btnKopieren.type = "button";
  btnKopieren.className = "knopf primaer";
  btnKopieren.textContent = "In Zwischenablage kopieren";

  const btnSpeichern = document.createElement("button");
  btnSpeichern.type = "button";
  btnSpeichern.className = "knopf";
  btnSpeichern.textContent = "Als PNG speichern";

  kachel.append(kopf, vorschau, btnKopieren, btnSpeichern);

  const seite: Seite = { nr, gewaehlt: false, kachel, haken };
  haken.addEventListener("change", () => {
    seite.gewaehlt = haken.checked;
    auswahlAktualisieren();
  });
  btnKopieren.addEventListener("click", () => aktion(() => kopieren(btnKopieren, [nr]), [nr], true));
  btnSpeichern.addEventListener("click", () =>
    aktion(async () => {
      zeigeMeldung("Bild wird erzeugt …");
      await bildSpeichern((await seitenBild(nr, einstellungen())).bild, [nr]);
      knopfRueckmeldung(btnSpeichern, "Gespeichert ✓", "erfolg");
    }, [nr]),
  );
  return seite;
}

async function vorschauenRendern(lauf: number): Promise<void> {
  const doc = dokument;
  if (!doc) return;
  for (const s of seiten) {
    if (lauf !== ladeLauf) return;
    try {
      const page = await doc.getPage(s.nr);
      const zielBreite = 200 * Math.min(2, window.devicePixelRatio || 1);
      const faktor = zielBreite / page.getViewport({ scale: 1 }).width;
      const canvas = await seiteRendern(page, faktor);
      if (lauf !== ladeLauf) return;
      const box = s.kachel.querySelector(".vorschau")!;
      box.textContent = "";
      box.append(canvas);
      void schwaerzen?.vorschauZeichnen(s.nr);
    } catch (err) {
      if (lauf !== ladeLauf) return; // abgebrochen, weil inzwischen eine andere PDF geladen wird
      s.kachel.querySelector(".vorschau")!.textContent = "Vorschau fehlgeschlagen";
      console.error(err);
    }
  }
}

async function pdfLaden(datei: File): Promise<void> {
  if (!/\.pdf$/i.test(datei.name) && datei.type !== "application/pdf") {
    zeigeMeldung("Bitte eine PDF-Datei auswählen.", "fehler");
    return;
  }
  const lauf = ++ladeLauf;
  versteckeMeldung();
  dateiinfo.textContent = `${datei.name} wird geöffnet …`;
  seitenBereich.textContent = "";
  werkzeuge.hidden = true;
  seiten = [];
  // Schließt die vorige PDF sofort, auch mitten im Öffnen; die neue wartet in pdfOeffnen, bis sie ganz zu ist
  offenesPdf?.abort();
  const abbruch = (offenesPdf = new AbortController());
  dokument = null;
  schwaerzen?.verwerfen();

  try {
    const doc = await pdfOeffnen(await datei.arrayBuffer(), abbruch.signal);
    if (!doc || lauf !== ladeLauf) return; // inzwischen eine andere Datei gewählt: sie schließt diese
    dokument = doc;
  } catch (err) {
    if (lauf !== ladeLauf) return; // Fehler einer alten Datei nicht bei der neuen melden
    const name = (err as { name?: string })?.name;
    dateiinfo.textContent = "";
    zeigeMeldung(
      name === "PasswordException"
        ? "Das PDF ist passwortgeschützt und kann nicht geöffnet werden."
        : "Das PDF konnte nicht geöffnet werden: " + fehlerText(err),
      "fehler",
    );
    return;
  }

  ablage.classList.add("ablage--kompakt"); // flache Leiste, damit die Seiten oben bleiben
  pdfName = datei.name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]+/g, "_").trim() || "dokument";
  const anzahl = dokument.numPages;
  dateiinfo.textContent = `${datei.name} – ${anzahl} Seite${anzahl === 1 ? "" : "n"}`;

  const frag = document.createDocumentFragment();
  for (let nr = 1; nr <= anzahl; nr++) {
    const s = kachelErstellen(nr);
    seiten.push(s);
    frag.append(s.kachel);
  }
  seitenBereich.append(frag);
  werkzeuge.hidden = false;
  alleSetzen(anzahl === 1);
  void vorschauenRendern(lauf);
  try {
    schwaerzen ??= await import("./schwaerzen");
    if (lauf === ladeLauf) schwaerzen.starten({ doc: dokument, kacheln: seiten.map((s) => s.kachel), aktion, zeigeMeldung });
  } catch (err) {
    console.error(err);
    zeigeMeldung("„Schwärzen“ konnte nicht geladen werden. Bitte die Seite neu laden.", "fehler");
  }
}

// ---------- Ereignisse ----------
dateiwahl.addEventListener("change", () => {
  const f = dateiwahl.files?.[0];
  if (f) void pdfLaden(f);
  dateiwahl.value = "";
});

// Drag & Drop: überall auf der Seite annehmen, damit nichts versehentlich im Browser geöffnet wird
let ziehZaehler = 0;
window.addEventListener("dragenter", (ev) => {
  ev.preventDefault();
  ziehZaehler++;
  ablage.classList.add("ziehen");
});
window.addEventListener("dragleave", () => {
  if (--ziehZaehler <= 0) {
    ziehZaehler = 0;
    ablage.classList.remove("ziehen");
  }
});
window.addEventListener("dragover", (ev) => ev.preventDefault());
window.addEventListener("drop", (ev) => {
  ev.preventDefault();
  ziehZaehler = 0;
  ablage.classList.remove("ziehen");
  const f = ev.dataTransfer?.files?.[0];
  if (f) void pdfLaden(f);
});
// Klick irgendwo auf das Feld öffnet die Dateiauswahl (der Knopf ist ein <label> und öffnet sie selbst)
ablage.addEventListener("click", (ev) => {
  if (!(ev.target as Element).closest("label")) dateiwahl.click();
});
ablage.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" || ev.key === " ") {
    ev.preventDefault();
    dateiwahl.click();
  }
});

btnAlleWaehlen.addEventListener("click", () => alleSetzen(true));
btnKeineWaehlen.addEventListener("click", () => alleSetzen(false));

btnAuswahlKopieren.addEventListener("click", () => {
  const nrn = gewaehlteNrn();
  if (nrn.length > 1 && !zusammenFeld.checked) {
    zeigeMeldung(
      "Die Zwischenablage kann nur ein Bild aufnehmen. Bitte „Ausgewählte Seiten untereinander zu einem Bild zusammenfügen“ aktivieren oder die Seiten einzeln kopieren.",
      "fehler",
    );
    return;
  }
  void aktion(() => kopieren(btnAuswahlKopieren, nrn), nrn, true);
});

btnAuswahlSpeichern.addEventListener("click", () => {
  const nrn = gewaehlteNrn();
  void aktion(async () => {
    if (nrn.length > 1 && zusammenFeld.checked) {
      zeigeMeldung(`${nrn.length} Seiten werden zusammengefügt …`);
      await bildSpeichern(await bildFuerSeiten(nrn, einstellungen()), nrn);
    } else {
      await mehrereSpeichern(nrn);
    }
  }, nrn);
});

btnAlleSpeichern.addEventListener("click", () => {
  const nrn = seiten.map((s) => s.nr);
  void aktion(() => mehrereSpeichern(nrn), nrn);
});

// ---------- Einstellungen merken + Kurzinfo ----------
const SPEICHER_EINSTELLUNGEN = "pdf-zu-bild.einstellungen";
const SPEICHER_OFFEN = "pdf-zu-bild.offen.";
// localStorage kann gesperrt sein (z. B. Richtlinien) – dann einfach ohne Merken weiterarbeiten
const speicherLesen = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const speicherSchreiben = (k: string, v: string): void => {
  try { localStorage.setItem(k, v); } catch { /* ignorieren */ }
};

function einstellungenLaden(): void {
  const roh = speicherLesen(SPEICHER_EINSTELLUNGEN);
  if (!roh) return;
  try {
    const e = JSON.parse(roh) as Partial<{ dpi: string; zielbreite: string; zuschneiden: boolean; zusammenfuegen: boolean }>;
    if (e.dpi && [...dpiFeld.options].some((o) => o.value === String(e.dpi))) dpiFeld.value = String(e.dpi);
    if (typeof e.zielbreite === "string") zielbreiteFeld.value = e.zielbreite;
    if (typeof e.zuschneiden === "boolean") zuschneidenFeld.checked = e.zuschneiden;
    if (typeof e.zusammenfuegen === "boolean") zusammenFeld.checked = e.zusammenfuegen;
  } catch { /* beschädigter Eintrag – Standardwerte behalten */ }
}

function kurzinfoAktualisieren(): void {
  const e = einstellungen();
  const teile = [
    e.zielbreite ? `Zielbreite ${e.zielbreite} px` : `${e.dpi} dpi`,
    e.zuschneiden ? "Ränder abschneiden" : "Ränder behalten",
    zusammenFeld.checked ? "Auswahl zusammenfügen" : "ohne Zusammenfügen",
  ];
  $<HTMLElement>("einstellungenInfo").textContent = "– " + teile.join(" · ");
}

function einstellungenMerken(): void {
  speicherSchreiben(SPEICHER_EINSTELLUNGEN, JSON.stringify({
    dpi: dpiFeld.value,
    zielbreite: zielbreiteFeld.value,
    zuschneiden: zuschneidenFeld.checked,
    zusammenfuegen: zusammenFeld.checked,
  }));
  kurzinfoAktualisieren();
}

einstellungenLaden();
kurzinfoAktualisieren();
for (const feld of [dpiFeld, zielbreiteFeld, zuschneidenFeld, zusammenFeld]) feld.addEventListener("change", einstellungenMerken);
zielbreiteFeld.addEventListener("input", einstellungenMerken);

// Auf-/Zugeklappt-Zustand von „Einstellungen“ merken
for (const id of ["einstellungen"]) {
  const d = $<HTMLDetailsElement>(id);
  const gemerkt = speicherLesen(SPEICHER_OFFEN + id);
  if (gemerkt !== null) d.open = gemerkt === "1";
  d.addEventListener("toggle", () => speicherSchreiben(SPEICHER_OFFEN + id, d.open ? "1" : "0"));
}

// ---------- Aufräumen: früherer Bereich „Dokumente aus Ordnern“ (bis Auftrag 13) ----------
// Gespeicherte Ordner-Freigaben (IndexedDB „pdf-zu-bild“) und Merker dieses Bereichs einmalig löschen.
const SPEICHER_AUFGERAEUMT = "pdf-zu-bild.ordnerEntfernt";
if (speicherLesen(SPEICHER_AUFGERAEUMT) !== "1") {
  try { indexedDB.deleteDatabase("pdf-zu-bild"); } catch { /* ohne IndexedDB nichts zu löschen */ }
  try {
    localStorage.removeItem(SPEICHER_OFFEN + "dokumente");
    localStorage.removeItem("pdf-zu-bild.einKlickBeideOrdner");
  } catch { /* localStorage gesperrt */ }
  speicherSchreiben(SPEICHER_AUFGERAEUMT, "1");
}

// ---------- Lizenzen der Wortlisten (erst beim Aufklappen) ----------
$("lizenzen").addEventListener("toggle", () => void import("./lizenzen"), { once: true });

// ---------- Plattform (Kopfleiste, Service Worker für Offline-Nutzung) ----------
plattformStarten();
