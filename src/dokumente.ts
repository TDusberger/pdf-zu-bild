// Dokumentlisten aus zwei Ordnern: „Downloads“ und „Favoriten“.
import { T } from "./texte";
import {
  dateiExistiert,
  dateiKopieren,
  downloadsAuflisten,
  favoritenAuflisten,
  ordnerApiVerfuegbar,
  ordnerLaden,
  ordnerSpeichern,
  ordnerWaehlen,
  zugriffAbfragen,
  zugriffAnfordern,
  type OrdnerHandle,
  type OrdnerSchluessel,
  type PdfEintrag,
} from "./ordner";

const TAGE_DOWNLOADS = 14;
/** Steht unter „Zugriff erneuern“ – laut manueller Prüfung (23.11.2026) normales Verhalten nach jedem Edge-Neustart. */
const NEUSTART_HINWEIS = T.neustartHinweis;
const ABFRAGE_INTERVALL_MS = 5000;
const EIN_KLICK_SCHLUESSEL = "pdf-zu-bild.einKlickBeideOrdner"; // "nein", wenn der Browser es nicht zulässt

type Zustand = "nichtVerbunden" | "prompt" | "granted" | "fehler";

interface Bereich {
  k: OrdnerSchluessel;
  titel: string;
  el: HTMLElement;
  handle: OrdnerHandle | null;
  /** Vom Anwender vergebene Bezeichnung (der Browser liefert nur den Ordnernamen, keinen Pfad). */
  bezeichnung: string;
  zustand: Zustand;
  fehler: string;
  eintraege: PdfEintrag[];
  signatur: string;
  laeuft: boolean;
}

export interface DokumenteOptionen {
  oeffnen: (datei: File) => Promise<void> | void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const rolle = <T extends HTMLElement>(el: HTMLElement, r: string) => el.querySelector(`[data-rolle="${r}"]`) as T;

const datumFormat = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
function groesseText(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024).toLocaleString("de-DE")} KB`;
  return `${(b / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}
const fehlerText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// localStorage kann gesperrt sein – dann ohne Merker weiterarbeiten
const merkerLesen = (): string | null => {
  try { return localStorage.getItem(EIN_KLICK_SCHLUESSEL); } catch { return null; }
};
const merkerSchreiben = (v: string): void => {
  try { localStorage.setItem(EIN_KLICK_SCHLUESSEL, v); } catch { /* ignorieren */ }
};

export function dokumenteStarten(opt: DokumenteOptionen): void {
  const panel = $<HTMLDetailsElement>("dokumente");
  if (!ordnerApiVerfuegbar()) {
    // Firefox, Safari: Bereich ganz ausblenden, Ablage nimmt die volle Breite ein, kurzer Hinweis dort
    panel.hidden = true;
    panel.closest(".oben")?.classList.add("ohne-ordner");
    $("ordnerOhneApi").hidden = false;
    return;
  }

  const suche = $<HTMLInputElement>("dokSuche");
  const alleAnzeigen = $<HTMLInputElement>("dokAlle");
  const meldung = $<HTMLElement>("dokMeldung");
  const btnBeide = $<HTMLButtonElement>("dokBeideErneuern");
  const tabs: Record<OrdnerSchluessel, HTMLButtonElement> = { downloads: $("tabDownloads"), favoriten: $("tabFavoriten") };
  const zahlen: Record<OrdnerSchluessel, HTMLElement> = { downloads: $("zahlDownloads"), favoriten: $("zahlFavoriten") };

  const neu = (k: OrdnerSchluessel, titel: string, id: string): Bereich => ({
    k, titel, el: $(id), handle: null, bezeichnung: "", zustand: "nichtVerbunden", fehler: "", eintraege: [], signatur: "", laeuft: false,
  });
  const B: Record<OrdnerSchluessel, Bereich> = {
    downloads: neu("downloads", T.titelDownloads, "bereichDownloads"),
    favoriten: neu("favoriten", "Favoriten", "bereichFavoriten"),
  };
  let geladenSchluessel = ""; // markiert die zuletzt geöffnete Datei

  // ---------- Meldungen ----------
  // Eine Meldung kann an einen Reiter gebunden sein („fuer“): Sie ist dann nur sichtbar,
  // solange dieser Reiter aktiv ist (z. B. „… verbunden. Bezeichnung vergeben …“).
  let meldungTimer = 0;
  let meldungAktiv = false;
  let meldungFuer: OrdnerSchluessel | null = null;
  let aktiverReiter: OrdnerSchluessel = "downloads";
  const meldungSichtbarkeit = () => {
    meldung.hidden = !meldungAktiv || (meldungFuer !== null && meldungFuer !== aktiverReiter);
  };
  function zeige(
    text: string,
    art: "info" | "ok" | "fehler" = "info",
    dauer = 0,
    aktion?: { text: string; fn: () => void },
    fuer: OrdnerSchluessel | null = null,
  ): void {
    window.clearTimeout(meldungTimer);
    meldung.textContent = text;
    meldung.dataset.reiter = fuer ?? "";
    if (aktion) {
      const k = document.createElement("button");
      k.type = "button";
      k.className = "knopf primaer";
      k.textContent = aktion.text;
      k.addEventListener("click", () => {
        meldungAktiv = false;
        meldungSichtbarkeit();
        aktion.fn();
      });
      meldung.append(k);
    }
    meldung.className = `meldung ${art}`;
    meldungAktiv = true;
    meldungFuer = fuer;
    meldungSichtbarkeit();
    if (dauer) {
      meldungTimer = window.setTimeout(() => {
        meldungAktiv = false;
        meldungSichtbarkeit();
      }, dauer);
    }
  }

  // ---------- Tabs ----------
  function tabWaehlen(k: OrdnerSchluessel): void {
    aktiverReiter = k;
    for (const x of Object.values(B)) {
      const aktiv = x.k === k;
      x.el.hidden = !aktiv;
      tabs[x.k].classList.toggle("aktiv", aktiv);
      tabs[x.k].setAttribute("aria-selected", String(aktiv));
    }
    meldungSichtbarkeit();
  }
  tabs.downloads.addEventListener("click", () => tabWaehlen("downloads"));
  tabs.favoriten.addEventListener("click", () => tabWaehlen("favoriten"));

  // ---------- Darstellung ----------
  function sichtbareEintraege(b: Bereich): PdfEintrag[] {
    const q = suche.value.trim().toLocaleLowerCase("de");
    let l = b.eintraege;
    if (b.k === "downloads" && !alleAnzeigen.checked) {
      const grenze = Date.now() - TAGE_DOWNLOADS * 24 * 3600 * 1000;
      l = l.filter((e) => e.geaendert >= grenze);
    }
    if (q) l = l.filter((e) => e.name.toLocaleLowerCase("de").includes(q));
    return l;
  }

  function eintragZeile(b: Bereich, e: PdfEintrag, neueste: boolean): HTMLElement {
    const zeile = document.createElement("div");
    zeile.className = "eintrag";
    const schluessel = `${b.k}|${e.pfad}|${e.name}`;
    if (neueste) zeile.classList.add("neueste");
    if (schluessel === geladenSchluessel) zeile.classList.add("geladen");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "eintrag-oeffnen";
    btn.title = `${e.name} öffnen`;
    const n = document.createElement("span");
    n.className = "dname";
    n.textContent = e.name;
    const d = document.createElement("span");
    d.className = "meta";
    d.textContent = datumFormat.format(e.geaendert);
    const g = document.createElement("span");
    g.className = "meta";
    g.textContent = groesseText(e.groesse);
    btn.append(n, d, g);
    btn.addEventListener("click", async () => {
      try {
        const datei = await e.handle.getFile();
        geladenSchluessel = schluessel;
        darstellen(B.downloads);
        darstellen(B.favoriten);
        await opt.oeffnen(datei);
      } catch (err) {
        zeige(`„${e.name}“ konnte nicht gelesen werden: ${fehlerText(err)}`, "fehler");
        void aktualisieren(b);
      }
    });
    zeile.append(btn);

    if (b.k === "downloads") {
      const fav = document.createElement("button");
      fav.type = "button";
      fav.className = "knopf";
      fav.textContent = "In Favoriten ablegen";
      fav.addEventListener("click", () => void inFavoritenAblegen(e));
      zeile.append(fav);
    }
    return zeile;
  }

  function darstellen(b: Bereich): void {
    const name = rolle<HTMLElement>(b.el, "name");
    const liste = rolle<HTMLElement>(b.el, "liste");
    rolle<HTMLElement>(b.el, "verbinden").hidden = !(b.zustand === "nichtVerbunden" || b.zustand === "fehler");
    rolle<HTMLElement>(b.el, "erneuern").hidden = b.zustand !== "prompt";
    rolle<HTMLElement>(b.el, "aendern").hidden = b.zustand !== "granted" && b.zustand !== "prompt";
    const alleLabel = b.el.querySelector<HTMLElement>('[data-rolle="alleLabel"]');
    if (alleLabel) alleLabel.hidden = b.zustand !== "granted";
    // Hinweis „Unterordner wählen“ nur, solange kein Ordner verbunden ist (danach als Tooltip am Knopf)
    rolle<HTMLElement>(b.el, "unterordner").hidden = !(b.zustand === "nichtVerbunden" || b.zustand === "fehler");

    liste.textContent = "";
    zahlen[b.k].textContent = "";
    const leer = (text: string) => {
      const p = document.createElement("div");
      p.className = "leer";
      p.textContent = text;
      liste.append(p);
    };

    switch (b.zustand) {
      case "nichtVerbunden":
        name.textContent = "Noch kein Ordner verbunden.";
        name.title = "";
        return;
      case "fehler":
        name.textContent = `Ordner nicht verfügbar: ${b.fehler}`;
        name.title = name.textContent;
        return;
      case "prompt":
        ordnerAnzeigen(b, name, " – Freigabe nötig");
        leer(NEUSTART_HINWEIS);
        liste.lastElementChild?.setAttribute("data-rolle", "neustartHinweis");
        return;
    }

    ordnerAnzeigen(b, name);
    const sichtbar = sichtbareEintraege(b);
    zahlen[b.k].textContent = `(${sichtbar.length})`;

    if (b.eintraege.length === 0) return leer("Keine PDF-Dateien in diesem Ordner.");
    if (sichtbar.length === 0) {
      if (suche.value.trim()) return leer("Keine Treffer für die Suche.");
      return leer(`Keine PDFs der letzten ${TAGE_DOWNLOADS} Tage – „alle anzeigen“ aktivieren.`);
    }

    const frag = document.createDocumentFragment();
    if (b.k === "downloads") {
      const neuesteDatei = b.eintraege[0];
      for (const e of sichtbar) frag.append(eintragZeile(b, e, e === neuesteDatei));
    } else {
      let pfad: string | null = null;
      for (const e of sichtbar) {
        if (e.pfad !== pfad) {
          pfad = e.pfad;
          const t = document.createElement("div");
          t.className = "gruppe-titel";
          t.textContent = pfad || "Hauptordner";
          frag.append(t);
        }
        frag.append(eintragZeile(b, e, false));
      }
    }
    liste.append(frag);
  }

  // ---------- Ordner-Bezeichnung ----------
  const PFAD_HINWEIS = "Der Browser zeigt aus Datenschutzgründen nur den Ordnernamen, nicht den vollständigen Pfad.";

  /** „Ordner: <Bezeichnung> (<echter Name>)“ + Stift-Knopf. */
  function ordnerAnzeigen(b: Bereich, name: HTMLElement, zusatz = ""): void {
    name.textContent = "Ordner: ";
    name.title = PFAD_HINWEIS;
    const bz = document.createElement("b");
    bz.dataset.rolle = "bezeichnung";
    bz.textContent = b.bezeichnung || b.handle?.name || "";
    name.append(bz);
    if (b.handle && b.bezeichnung && b.bezeichnung !== b.handle.name) {
      const echt = document.createElement("span");
      echt.className = "echtname";
      echt.dataset.rolle = "echtname";
      echt.textContent = `(${b.handle.name})`;
      name.append(echt);
    }
    if (zusatz) name.append(zusatz);
    const stift = document.createElement("button");
    stift.type = "button";
    stift.className = "stift";
    stift.dataset.rolle = "stift";
    stift.textContent = "✎";
    stift.title = "Bezeichnung ändern (ändert nicht den Ordner auf der Festplatte)";
    stift.setAttribute("aria-label", "Bezeichnung ändern");
    stift.addEventListener("click", () => bezeichnungBearbeiten(b));
    name.append(stift);
  }

  function bezeichnungBearbeiten(b: Bereich): void {
    if (!b.handle) return;
    const feld = rolle<HTMLInputElement>(b.el, "bezFeld");
    feld.value = b.bezeichnung || b.handle.name;
    rolle<HTMLElement>(b.el, "bezForm").hidden = false;
    rolle<HTMLElement>(b.el, "name").hidden = true;
    feld.focus();
    feld.select();
  }

  function bezeichnungSchliessen(b: Bereich): void {
    rolle<HTMLElement>(b.el, "bezForm").hidden = true;
    rolle<HTMLElement>(b.el, "name").hidden = false;
  }

  async function bezeichnungSpeichern(b: Bereich): Promise<void> {
    if (!b.handle) return;
    const wert = rolle<HTMLInputElement>(b.el, "bezFeld").value.trim() || b.handle.name;
    try {
      await ordnerSpeichern(b.k, { handle: b.handle, bezeichnung: wert });
      b.bezeichnung = wert;
    } catch (err) {
      zeige(`Bezeichnung konnte nicht gespeichert werden: ${fehlerText(err)}`, "fehler", 6000);
    }
    bezeichnungSchliessen(b);
    darstellen(b);
  }

  function beideKnopfAktualisieren(): void {
    const beidePrompt = B.downloads.zustand === "prompt" && B.favoriten.zustand === "prompt";
    btnBeide.hidden = !beidePrompt || merkerLesen() === "nein";
  }

  // ---------- Laden ----------
  async function aktualisieren(b: Bereich, mitBerechtigungspruefung = true): Promise<void> {
    if (b.laeuft || !b.handle) return;
    b.laeuft = true;
    try {
      if (mitBerechtigungspruefung || b.zustand !== "granted") {
        b.zustand = (await zugriffAbfragen(b.handle)) === "granted" ? "granted" : "prompt";
      }
      if (b.zustand !== "granted") {
        b.signatur = "";
        darstellen(b);
        return;
      }
      const liste = b.k === "downloads" ? await downloadsAuflisten(b.handle) : await favoritenAuflisten(b.handle);
      const sig = liste.map((e) => `${e.pfad}|${e.name}|${e.geaendert}|${e.groesse}`).join("\n");
      b.eintraege = liste;
      if (sig !== b.signatur) {
        b.signatur = sig;
        darstellen(b); // nur bei Änderungen neu zeichnen (kein Flackern bei der 5-s-Abfrage)
      }
    } catch (err) {
      const n = (err as DOMException)?.name;
      if (n === "NotAllowedError" || n === "SecurityError") {
        b.zustand = "prompt";
      } else {
        b.zustand = "fehler";
        b.fehler = n === "NotFoundError" ? "Der Ordner wurde verschoben oder gelöscht." : fehlerText(err);
      }
      b.signatur = "";
      darstellen(b);
    } finally {
      b.laeuft = false;
      beideKnopfAktualisieren();
    }
  }

  async function bereichStarten(b: Bereich): Promise<void> {
    try {
      const gespeichert = await ordnerLaden(b.k);
      b.handle = gespeichert?.handle ?? null;
      b.bezeichnung = gespeichert?.bezeichnung ?? "";
    } catch (err) {
      b.handle = null;
      b.zustand = "fehler";
      b.fehler = "Gespeicherter Ordner konnte nicht gelesen werden (" + fehlerText(err) + ").";
      darstellen(b);
      return;
    }
    if (!b.handle) {
      b.zustand = "nichtVerbunden";
      darstellen(b);
      return;
    }
    await aktualisieren(b);
  }

  // ---------- Aktionen ----------
  async function verbinden(b: Bereich): Promise<void> {
    try {
      const eintrag = await ordnerWaehlen(b.k);
      b.handle = eintrag.handle;
      b.bezeichnung = eintrag.bezeichnung;
      b.zustand = "granted";
      b.signatur = "";
      await aktualisieren(b);
      // Automatisch zum Reiter dieses Ordners wechseln; Meldung und Bezeichnungsfeld gehören dorthin
      tabWaehlen(b.k);
      zeige(`${b.titel}: Ordner „${b.handle.name}“ verbunden. Bezeichnung vergeben oder mit OK bestätigen.`, "ok", 8000, undefined, b.k);
      bezeichnungBearbeiten(b); // Bezeichnung inline abfragen, vorbelegt mit dem Ordnernamen
    } catch (err) {
      tabWaehlen(b.k);
      const n = (err as DOMException)?.name;
      // Abbruch oder gesperrter Ordner: Edge lehnt u. a. „Downloads“ oder „Dokumente“ selbst ab
      // und meldet das (nach der Edge-Meldung „Dieser Ordner kann nicht geöffnet werden“) als Abbruch.
      if (n === "AbortError" || n === "SecurityError") {
        zeige(
          b.k === "downloads" ? T.abbruchDownloads : T.abbruchFavoriten,
          "info",
          0,
          { text: "Ordner erneut wählen", fn: () => void verbinden(b) },
          b.k,
        );
        return;
      }
      zeige(`${b.titel}: Ordner konnte nicht verbunden werden – ${fehlerText(err)}`, "fehler", 0, {
        text: "Erneut versuchen",
        fn: () => void verbinden(b),
      }, b.k);
    }
  }

  async function erneuern(b: Bereich): Promise<void> {
    if (!b.handle) return;
    try {
      const z = await zugriffAnfordern(b.handle);
      if (z !== "granted") zeige(`${b.titel}: Zugriff wurde nicht erteilt.`, "fehler", 6000, undefined, b.k);
    } catch (err) {
      zeige(`${b.titel}: Zugriff konnte nicht angefordert werden – ${fehlerText(err)}`, "fehler", 0, undefined, b.k);
    }
    await aktualisieren(b);
  }

  /** Beide Ordner mit EINEM Klick erneuern: requestPermission nacheinander in derselben Benutzeraktion. */
  async function beideErneuern(): Promise<void> {
    const offen = [B.downloads, B.favoriten].filter((b) => b.handle && b.zustand === "prompt");
    let blockiert: Bereich | null = null;
    for (const b of offen) {
      try {
        await zugriffAnfordern(b.handle!);
      } catch (err) {
        // Typisch: „User activation is required“ – der Browser verbraucht die Benutzeraktion beim ersten Dialog
        const n = (err as DOMException)?.name;
        if (n === "SecurityError" || n === "NotAllowedError") blockiert ??= b;
        else zeige(`${b.titel}: ${fehlerText(err)}`, "fehler");
      }
    }
    for (const b of offen) await aktualisieren(b);
    if (blockiert) {
      merkerSchreiben("nein");
      zeige(
        `Der Browser erlaubt nur eine Freigabe pro Klick. Bitte bei „${blockiert.titel}“ zusätzlich „Zugriff erneuern“ klicken.`,
        "info",
        10000,
      );
      tabWaehlen(blockiert.k);
    } else if (offen.every((b) => b.zustand === "granted")) {
      merkerSchreiben("ja");
      zeige("Zugriff auf beide Ordner erneuert.", "ok", 4000);
    }
    beideKnopfAktualisieren();
  }

  const dialog = $<HTMLDialogElement>("konflikt");
  function frageUeberschreiben(name: string): Promise<boolean> {
    $("konfliktText").textContent = `Im Favoriten-Ordner gibt es bereits eine Datei „${name}“. Überschreiben?`;
    dialog.returnValue = "";
    dialog.showModal();
    return new Promise((ok) => dialog.addEventListener("close", () => ok(dialog.returnValue === "ueberschreiben"), { once: true }));
  }

  async function inFavoritenAblegen(e: PdfEintrag): Promise<void> {
    const fav = B.favoriten;
    if (!fav.handle) {
      zeige("Bitte zuerst einen Favoriten-Ordner verbinden.", "fehler", 6000);
      tabWaehlen("favoriten");
      return;
    }
    try {
      // Schreibrecht in derselben Benutzeraktion anfordern (zeigt ggf. einen Browser-Dialog)
      if ((await zugriffAbfragen(fav.handle, "readwrite")) !== "granted" &&
          (await zugriffAnfordern(fav.handle, "readwrite")) !== "granted") {
        zeige("Ohne Schreibrecht kann nicht in den Favoriten-Ordner kopiert werden.", "fehler", 8000);
        return;
      }
      if (await dateiExistiert(fav.handle, e.name)) {
        if (!(await frageUeberschreiben(e.name))) {
          zeige("Ablegen abgebrochen – nichts verändert.", "info", 4000);
          return;
        }
      }
      await dateiKopieren(e.handle, fav.handle);
      zeige(`„${e.name}“ in Favoriten („${fav.handle.name}“) abgelegt. Das Original bleibt im Download-Ordner.`, "ok", 6000);
      fav.signatur = "";
      await aktualisieren(fav);
    } catch (err) {
      zeige(`Ablegen fehlgeschlagen: ${fehlerText(err)}`, "fehler");
    }
  }

  // ---------- Ereignisse ----------
  for (const b of Object.values(B)) {
    rolle(b.el, "verbinden").addEventListener("click", () => void verbinden(b));
    rolle(b.el, "aendern").addEventListener("click", () => void verbinden(b));
    rolle(b.el, "erneuern").addEventListener("click", () => void erneuern(b));
    const form = rolle<HTMLFormElement>(b.el, "bezForm");
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void bezeichnungSpeichern(b);
    });
    rolle(b.el, "bezFeld").addEventListener("keydown", (ev) => {
      if ((ev as KeyboardEvent).key === "Escape") {
        ev.preventDefault();
        bezeichnungSchliessen(b);
      }
    });
  }

  // „Einrichtung“ (schwebendes Feld) bei Klick daneben oder Esc schließen
  const einrichtung = $<HTMLDetailsElement>("einrichtung");
  document.addEventListener("click", (ev) => {
    if (einrichtung.open && !einrichtung.contains(ev.target as Node)) einrichtung.open = false;
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && einrichtung.open) {
      einrichtung.open = false;
      einrichtung.querySelector("summary")?.focus();
    }
  });
  btnBeide.addEventListener("click", () => void beideErneuern());
  suche.addEventListener("input", () => {
    darstellen(B.downloads);
    darstellen(B.favoriten);
  });
  alleAnzeigen.addEventListener("change", () => darstellen(B.downloads));
  $("dokAktualisieren").addEventListener("click", () => {
    B.downloads.signatur = B.favoriten.signatur = ""; // sichtbar neu zeichnen
    void aktualisieren(B.downloads);
    void aktualisieren(B.favoriten);
  });

  // Beim Zurückkehren in den Tab: beide Listen (inkl. Berechtigungsprüfung)
  let letzteRueckkehr = 0;
  const rueckkehr = () => {
    if (document.visibilityState !== "visible" || Date.now() - letzteRueckkehr < 1000) return;
    letzteRueckkehr = Date.now();
    void aktualisieren(B.downloads);
    void aktualisieren(B.favoriten);
  };
  document.addEventListener("visibilitychange", rueckkehr);
  window.addEventListener("focus", rueckkehr);

  // Alle 5 s nur die Download-Liste, solange der Tab sichtbar ist
  window.setInterval(() => {
    if (document.visibilityState === "visible" && B.downloads.zustand === "granted" && panel.open) {
      void aktualisieren(B.downloads, false);
    }
  }, ABFRAGE_INTERVALL_MS);

  void bereichStarten(B.downloads);
  void bereichStarten(B.favoriten);
}
