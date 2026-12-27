// Auftrag 08 (nur Web-Variante, dist-web über den Vercel-nahen Testserver): deckendes Aufklappmenü,
// Fußzeile am unteren Fensterrand, Name auf dem Handy ohne Abschneiden, geplante Werkzeuge neutral
// grau, mitlaufende Kopfleiste und Knopf „Nach oben“. Vorlage: ../dusberger-com/tests/feinheiten.test.mjs.
// Langer Inhalt entsteht über eine frisch erzeugte Test-PDF mit 24 Seiten (tests/.tmp/fixtures/lang.pdf),
// nicht über Platzhalter in der Seite. Bilder nach tests/.tmp/a08-*.png.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { browserStarten, gruppe, TMP } from "./hilfen.mjs";
import { serverStarten } from "./vercel-server.mjs";

const LANG_SEITEN = 24;

/** Test-PDF mit vielen Seiten (per Edge-Druck, frisch unter tests/.tmp/fixtures). */
async function langePdfErzeugen(browser) {
  const ordner = join(TMP, "fixtures"), ziel = join(ordner, "lang.pdf");
  if (existsSync(ziel)) return ziel;
  mkdirSync(ordner, { recursive: true });
  const p = await browser.newPage();
  const seiten = Array.from({ length: LANG_SEITEN }, (_, i) => `<h1>Testseite ${i + 1}</h1><p>Frisch erzeugte Seite für den Test.</p><div class=b></div>`);
  await p.setContent(`<style>@page{size:A4;margin:30mm}body{font:14pt Arial}.b{height:40mm;background:#3366cc}</style>` +
    seiten.join('<div style="break-after:page"></div>'));
  writeFileSync(ziel, await p.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true }));
  await p.close();
  return ziel;
}

/** rgb(a)-Text → [r, g, b, a] */
const rgba = (s) => { const z = s.match(/[\d.]+/g).map(Number); return [z[0], z[1], z[2], z[3] ?? 1]; };
const NEBEN = "rgb(93, 101, 116)"; // Nebentext #5D6574 (helle Kopfleiste, Auftrag 09)
const grauNeutral = (s) => s === NEBEN;
const leuchtdichte = ([r, g, b]) => {
  const k = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
};
/** Kontrast nach WCAG zweier deckender Farben (rgb-Texte). */
const kontrast = (a, b) => { const [h, d] = [leuchtdichte(rgba(a)), leuchtdichte(rgba(b))].sort((x, y) => y - x); return (h + 0.05) / (d + 0.05); };

/** Zwei Animationsbilder warten (Scroll-Ereignisse sind dann verarbeitet). */
const bilder = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function scrollen(p, y) {
  await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);
  await bilder(p);
}
const kopfZustand = (p) => p.evaluate(() => {
  const k = document.querySelector(".dk-kopf"), r = k.getBoundingClientRect(), cs = getComputedStyle(k);
  const knopf = document.getElementById("nach-oben"), kr = knopf?.getBoundingClientRect();
  // Liegt etwas über der Kopfleiste? Element in der Mitte des Logo-Links muss zur Kopfleiste gehören.
  const m = k.querySelector(".dk-marke").getBoundingClientRect();
  const oben = r.bottom > 0 ? document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2) : null;
  return { oben: r.top, unten: r.bottom, hg: cs.backgroundColor, linie: cs.boxShadow, position: cs.position, versteckt: k.classList.contains("dk-kopf--versteckt"),
    frei: oben ? !!oben.closest(".dk-kopf") : null, scrollY, vh: innerHeight,
    knopf: knopf && !knopf.hidden && getComputedStyle(knopf).display !== "none" ? { b: kr.width, h: kr.height, unten: kr.bottom, rechts: kr.right } : null };
});

export async function ausfuehren() {
  const g = gruppe("Auftrag 08 (Web): Menü deckend, Fußzeile, Name, Bald-Grau, mitlaufende Kopfleiste, „Nach oben“");
  const server = await serverStarten();
  const browser = await browserStarten();
  const start = server.url + "/";
  const lang = await langePdfErzeugen(browser);

  /** Kontext wie in der Vorlage: ohne Bewegung (Maße ohne Übergang), Maßstab 1, CSP- und Netzüberwachung. */
  async function kontext(schema, opt = {}) {
    const ctx = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce", deviceScaleFactor: 1, serviceWorkers: "block", ...opt });
    const befund = { fremd: [], fehler: [] };
    ctx.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(server.url)) befund.fremd.push(u); });
    await ctx.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP-Verstoß: ${e.violatedDirective} ${e.blockedURI}`)));
    ctx.on("page", (p) => {
      p.on("console", (m) => { if (m.type() === "error") befund.fehler.push(m.text()); });
      p.on("pageerror", (e) => befund.fehler.push(e.message));
    });
    return { ctx, befund };
  }
  const befundOk = (b) => !b.fremd.length && !b.fehler.length;
  const befundText = (b) => JSON.stringify(b);
  async function pdfLaden(p, datei, anzahl) {
    await p.setInputFiles("#dateiwahl", datei);
    await p.waitForFunction((n) => document.querySelectorAll(".vorschau canvas").length === n, anzahl, { timeout: 60000 }).catch(() => {});
    await bilder(p);
  }

  try {
    // ---------- 1. Aufklappmenü deckend ----------
    g.abschnitt("Aufklappmenü vollständig deckend (nichts scheint durch)");
    for (const schema of ["hell"]) {
      const { ctx, befund } = await kontext(schema, { viewport: { width: 1920, height: 950 } });
      const p = await ctx.newPage();
      await p.goto(start);
      await p.evaluate(() => document.fonts.ready);
      await p.click("#werkzeuge-knopf");
      const m = await p.evaluate(() => {
        const menue = document.getElementById("werkzeuge-menue"), cs = getComputedStyle(menue);
        // Die Seitenüberschrift liegt unter dem Menü: oben liegt an ihrer Stelle das Menü selbst
        const h1 = document.querySelector("main h1").getBoundingClientRect();
        const oben = document.elementFromPoint(h1.left + 40, h1.top + h1.height / 2);
        return { hg: cs.backgroundColor, filter: cs.backdropFilter, deckkraft: cs.opacity, ueberH1: !!oben?.closest("#werkzeuge-menue") };
      });
      g.pruefe(`${schema}: Hintergrund des Aufklappmenüs mit Alpha = 1 (${m.hg}), Deckkraft 1, Menü liegt über der Seitenüberschrift`,
        rgba(m.hg)[3] === 1 && m.deckkraft === "1" && m.ueberH1, JSON.stringify(m));
      if (schema === "hell") await p.screenshot({ path: join(TMP, "a08-pdf-zu-bild-1920x950-menue.png") });
      g.pruefe(`${schema}: Menü – keine CSP-Verstöße, Skriptfehler oder fremden Anfragen`, befundOk(befund), befundText(befund));
      await ctx.close();
    }

    // ---------- 2. Fußzeile am unteren Fensterrand ----------
    g.abschnitt("Fußzeile: bei kurzem Inhalt am unteren Fensterrand, bei langem darunter (Seitenende)");
    {
      const { ctx, befund } = await kontext("hell", { viewport: { width: 1920, height: 950 } });
      const p = await ctx.newPage();
      const kurz = [], langFaelle = [];
      for (const [w, h] of [[1920, 950], [390, 844]]) {
        await p.setViewportSize({ width: w, height: h });
        for (const fall of ["ohne PDF", `PDF mit ${LANG_SEITEN} Seiten`]) {
          await p.goto(start);
          await p.evaluate(() => document.fonts.ready);
          if (fall !== "ohne PDF") await pdfLaden(p, lang, LANG_SEITEN);
          const m = await p.evaluate(() => {
            const f = document.querySelector("footer").getBoundingClientRect(), doc = document.documentElement;
            // Ende des eigentlichen Inhalts (letztes sichtbares Kind von main)
            const kinder = [...document.querySelector("main").children].filter((e) => e.getClientRects().length);
            const inhaltEnde = Math.max(...kinder.map((e) => e.getBoundingClientRect().bottom)) + scrollY;
            return { fussUnten: f.bottom + scrollY, fussOben: f.top + scrollY, inhaltEnde: Math.round(inhaltEnde), seite: doc.scrollHeight, vh: innerHeight,
              inhaltKurz: doc.scrollHeight <= innerHeight + 1, breite: Math.round(document.querySelector("main").getBoundingClientRect().width) };
          });
          (m.inhaltKurz ? kurz : langFaelle).push(`${fall} ${w}×${h}`);
          const soll = Math.max(m.vh, m.seite);
          g.pruefe(`${fall} ${w}×${h}: Unterkante der Fußzeile ${Math.round(m.fussUnten)} = ${m.inhaltKurz ? "Fensterhöhe" : "Seitenende"} ${soll}` +
            (m.inhaltKurz ? `, Leerraum zwischen Inhalt (${m.inhaltEnde}) und Fußzeile (${Math.round(m.fussOben)})` : ""),
          Math.abs(m.fussUnten - soll) <= 1 && (m.inhaltKurz ? Math.abs(m.fussUnten - m.vh) <= 1 && m.inhaltEnde < m.fussOben - 24 : m.fussUnten > m.vh), JSON.stringify(m));
          // gemeinsame Inhaltsbreite aus dem Kopf-Modul: clamp(960px, 62vw, 1600px), höchstens Fensterbreite
          const sollBreite = Math.min(w, Math.min(1600, Math.max(960, Math.round(w * 0.62))));
          g.pruefe(`${fall} ${w}×${h}: Inhalt behält die gemeinsame Inhaltsbreite (main ${m.breite} px = ${sollBreite} px)`, Math.abs(m.breite - sollBreite) <= 1, String(m.breite));
          if (fall === "ohne PDF" && w === 1920) await p.screenshot({ path: join(TMP, "a08-pdf-zu-bild-1920x950-ohne-pdf.png") });
        }
      }
      g.pruefe("Mindestens ein kurzer und ein langer Fall wirklich geprüft", kurz.length > 0 && langFaelle.length > 0, `kurz: ${kurz.join(", ")} · lang: ${langFaelle.join(", ")}`);
      g.pruefe("Fußzeile: keine CSP-Verstöße, Skriptfehler oder fremden Anfragen", befundOk(befund), befundText(befund));
      await ctx.close();
    }

    // Bündig in beiden Schemata. 375 px mit hohem Fenster: Der Inhalt ohne PDF ist dort gut 900 px hoch,
    // in üblichen Handyhöhen wäre es kein kurzer Inhalt.
    for (const schema of ["hell"]) {
      const { ctx, befund } = await kontext(schema);
      const p = await ctx.newPage();
      for (const [w, h] of [[375, 1600], [1280, 900], [1920, 1080]]) {
        await p.setViewportSize({ width: w, height: h });
        await p.goto(start);
        await p.evaluate(() => document.fonts.ready);
        await bilder(p);
        const m = await p.evaluate(() => {
          const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { oben: b.top, unten: b.bottom, hoehe: b.height }; };
          const main = document.querySelector("main");
          const inhaltEnde = Math.max(...[...main.children].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom));
          return { schema: "hell", vh: innerHeight, seite: document.documentElement.scrollHeight,
            inhaltEnde, html: r("html"), body: r("body"), leiste: r(".dk-kopf"), main: r("main"), fuss: r(".dk-fuss") };
        });
        // Freier Platz über der Fußzeile belegt, dass der Inhalt wirklich kurz ist (nicht zufällig passend)
        g.pruefe(`${schema} ${w}×${h} ohne PDF: Fußzeile bündig mit dem Fensterrand (Abstand ${(m.vh - m.fuss.unten).toFixed(1)} px, höchstens 1), kein Scrollen`,
          m.schema === schema && Math.abs(m.vh - m.fuss.unten) <= 1 && m.seite <= m.vh + 1 && m.inhaltEnde < m.fuss.oben - 24, JSON.stringify(m));
      }
      g.pruefe(`${schema}: Fußzeile bündig – keine CSP-Verstöße, Skriptfehler oder fremden Anfragen`, befundOk(befund), befundText(befund));
      await ctx.close();
    }

    // ---------- 3. Name auf dem Handy ----------
    g.abschnitt("Name in der Kopfleiste: unter 430 px nur „Dusberger“, nichts abgeschnitten, eine Zeile mit „Menü“");
    {
      const { ctx } = await kontext("hell", { viewport: { width: 390, height: 844 } });
      const p = await ctx.newPage();
      await p.goto(start);
      await p.evaluate(() => document.fonts.ready);
      for (const w of [320, 360, 390, 429, 430]) {
        await p.setViewportSize({ width: w, height: 844 });
        const m = await p.evaluate(() => {
          const name = document.querySelector(".dk-kopf .dk-marke__name"), zusatz = name.querySelector(".dk-marke__zusatz");
          const marke = document.querySelector(".dk-kopf .dk-marke").getBoundingClientRect(), knopf = document.getElementById("menue-knopf").getBoundingClientRect();
          const zr = zusatz.getBoundingClientRect(), cs = getComputedStyle(name), zs = getComputedStyle(zusatz);
          return { linkname: document.querySelector(".dk-kopf .dk-marke").textContent.trim(), abgeschnitten: name.scrollWidth > name.clientWidth + 1,
            punkte: cs.textOverflow, zusatzSichtbar: zr.width > 2, zusatzAnzeige: zs.display, zusatzVis: zs.visibility,
            eineZeile: Math.abs((marke.top + marke.bottom) / 2 - (knopf.top + knopf.bottom) / 2) < 4 && marke.right <= knopf.left,
            rechts: knopf.right, vw: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        const zusatzSoll = w >= 430;
        g.pruefe(`${w} px: ${zusatzSoll ? "ganzer Name" : "nur „Dusberger“"} sichtbar, kein Abschneiden, keine Auslassungspunkte, eine Zeile mit „Menü“; Linkname vollständig`,
          !m.abgeschnitten && m.punkte !== "ellipsis" && m.zusatzSichtbar === zusatzSoll && m.zusatzAnzeige !== "none" && m.zusatzVis !== "hidden" &&
            m.eineZeile && m.rechts <= m.vw && m.scroll <= 0 && m.linkname === "Dusberger · Tools", JSON.stringify(m));
      }
      await ctx.close();
    }

    // ---------- 5. Geplante Werkzeuge neutral grau ----------
    g.abschnitt("Geplante Werkzeuge: Nebentext-Grau, kleiner als fertige, „In Arbeit“ als Etikett, kein Link, kein Hover");
    for (const schema of ["hell"]) {
      const { ctx } = await kontext(schema, { viewport: { width: 1920, height: 950 } });
      const p = await ctx.newPage();
      const anzahl = [];
      for (const [art, breite, oeffnen, wurzel] of [["Aufklappmenü", 1920, "#werkzeuge-knopf", "#werkzeuge-menue"], ["Vollbild-Menü", 390, "#menue-knopf", "#vollmenue"]]) {
        await p.setViewportSize({ width: breite, height: 950 });
        await p.goto(start);
        await p.evaluate(() => document.fonts.ready);
        await p.click(oeffnen);
        const m = await p.evaluate((wurzel) => {
          const w = document.querySelector(wurzel);
          const bald = [...w.querySelectorAll(".dk-menue__bald")].map((b) => {
            const cs = getComputedStyle(b), et = b.querySelector(".dk-menue__baldetikett");
            return { text: b.textContent, farbe: cs.color, schrift: parseFloat(cs.fontSize), gewicht: cs.fontWeight, links: b.querySelectorAll("a").length + (b.closest("a") ? 1 : 0),
              etikett: et?.textContent, etikettFarbe: et && getComputedStyle(et).color, etikettRahmen: et && getComputedStyle(et).borderTopStyle };
          });
          const live = [...w.querySelectorAll(".dk-menue__name")].map((n) => parseFloat(getComputedStyle(n).fontSize));
          return { bald, live, hg: getComputedStyle(w).backgroundColor };
        }, wurzel);
        anzahl.push(m.bald.length);
        const b0 = m.bald[0];
        g.pruefe(`${schema} ${art}: ${m.bald.length} geplante Einträge im Nebentext-Grau #5D6574, normales Gewicht, kleiner (${b0?.schrift} px) als fertige (${Math.min(...m.live)} px)`,
          m.bald.length > 0 && m.live.length > 0 && m.bald.every((b) => grauNeutral(b.farbe) && Number(b.gewicht) === 400 && b.schrift < Math.min(...m.live)), JSON.stringify(b0));
        g.pruefe(`${schema} ${art}: „In Arbeit“ als kleines graues Etikett hinter dem Namen, kein Pfeil, kein Link`,
          m.bald.every((b) => b.etikett === "In Arbeit" && grauNeutral(b.etikettFarbe) && b.etikettRahmen === "solid" && !b.text.includes("·") && !b.text.includes("→") && b.links === 0),
          JSON.stringify(b0));
        const k = b0 ? kontrast(b0.farbe, m.hg) : 0;
        g.pruefe(`${schema} ${art}: Kontrast der geplanten Einträge ≥ 4,5:1 auf ${m.hg} (${k.toFixed(2)}:1), Menü deckend`,
          rgba(m.hg)[3] === 1 && m.bald.every((b) => kontrast(b.farbe, m.hg) >= 4.5), k.toFixed(2));
        const eintrag = p.locator(`${wurzel} .dk-menue__bald`).first();
        const zustand = (e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor, getComputedStyle(e).textDecorationLine, getComputedStyle(e).cursor].join();
        const vorher = await eintrag.evaluate(zustand);
        await eintrag.hover();
        const nachher = await eintrag.evaluate(zustand);
        g.pruefe(`${schema} ${art}: kein Hover-Effekt an geplanten Einträgen`, vorher === nachher, `${vorher} → ${nachher}`);
      }
      g.pruefe(`${schema}: Aufklapp- und Vollbild-Menü zeigen gleich viele geplante Werkzeuge`, anzahl[0] === anzahl[1], anzahl.join(" / "));
      await ctx.close();
    }

    // ---------- 6. Mitlaufende Kopfleiste und „Nach oben“ ----------
    g.abschnitt(`Mitlaufende Kopfleiste und Knopf „Nach oben“ (Test-PDF mit ${LANG_SEITEN} Seiten geladen)`);
    for (const schema of ["hell"]) {
      for (const [w, h] of [[1920, 950], [390, 844]]) {
        const { ctx, befund } = await kontext(schema, { viewport: { width: w, height: h } });
        const p = await ctx.newPage();
        await p.goto(start);
        await p.evaluate(() => document.fonts.ready);
        await pdfLaden(p, lang, LANG_SEITEN);
        await scrollen(p, 0);
        const wo = `${w}×${h} ${schema}`;
        const anfang = await kopfZustand(p);
        g.pruefe(`${wo}: ganz oben sichtbar, ohne eigene Fläche, sticky, kein Knopf „Nach oben“`,
          anfang.oben === 0 && !anfang.versteckt && rgba(anfang.hg)[3] === 0 && anfang.position === "sticky" && anfang.knopf === null, JSON.stringify(anfang));
        // Vorfahren der Kopfleiste ohne overflow (sonst wäre sticky wirkungslos); nichts mit z-index ≥ 15 außer Kopfleiste und Vollbild-Menü
        const umgebung = await p.evaluate(() => {
          const vorfahren = [];
          for (let e = document.querySelector(".dk-kopf").parentElement; e; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.overflowX !== "visible" || cs.overflowY !== "visible") vorfahren.push(`${e.tagName} ${cs.overflowX}/${cs.overflowY}`);
          }
          const hoch = [...document.querySelectorAll("body *")].filter((e) => {
            const cs = getComputedStyle(e);
            return cs.position !== "static" && Number(cs.zIndex) >= 15 && !e.closest(".dk-kopf, .dk-vollmenue") && !e.matches(".springen");
          }).map((e) => `${e.id || e.className} ${getComputedStyle(e).zIndex}`);
          return { vorfahren, hoch };
        });
        g.pruefe(`${wo}: keine Vorfahren mit overflow, nichts außer Meldung (#meldung) liegt mit z-index ≥ 15 über der Kopfleiste`,
          umgebung.vorfahren.length === 0 && umgebung.hoch.every((x) => x.startsWith("meldung ")), JSON.stringify(umgebung));
        const inhaltLage = () => p.evaluate(() => Math.round(document.getElementById("haupt").getBoundingClientRect().top + scrollY));
        const lage0 = await inhaltLage();
        const hoehe = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        const mitte = Math.min(hoehe, Math.round(h * 1.6));
        if (mitte <= h + 150) { g.pruefe(`${wo}: Seite lang genug für den Test`, false, `scrollbar ${hoehe}`); await ctx.close(); continue; }
        await scrollen(p, Math.round(mitte / 2));
        await scrollen(p, mitte);
        const runter = await kopfZustand(p);
        g.pruefe(`${wo}: nach Herunterscrollen ausgeblendet (Unterkante ${Math.round(runter.unten)} ≤ 0)`, runter.versteckt && runter.unten <= 0.5, JSON.stringify(runter));
        g.pruefe(`${wo}: kein Layout-Sprung (Inhalt bleibt bei ${lage0} px)`, (await inhaltLage()) === lage0);
        g.pruefe(`${wo}: Knopf „Nach oben“ nach mehr als einer Fensterhöhe sichtbar, ≥ 44 × 44 px, mit Abstand zum Rand`,
          runter.knopf && runter.knopf.b >= 44 && runter.knopf.h >= 44 && runter.knopf.unten <= h - 12 && runter.knopf.rechts <= w - 12, JSON.stringify(runter.knopf));
        await scrollen(p, mitte - 5);
        const hoch = await kopfZustand(p);
        g.pruefe(`${wo}: nach 5 px Hochscrollen sofort oben sichtbar: schmale Leiste aus hellem Glas (${hoch.hg}), feine Trennlinie, nichts liegt darüber`,
          !hoch.versteckt && Math.abs(hoch.oben) < 0.5 && hoch.hg === "rgba(255, 255, 255, 0.72)" && hoch.linie !== "none" && hoch.frei === true, JSON.stringify(hoch));
        if (w === 1920 && schema === "hell") await p.screenshot({ path: join(TMP, "a08-pdf-zu-bild-1920x950-hochgescrollt.png") });
        // Kontrast Knopf: Symbol auf Knopf und Knopf auf Seite (Nicht-Text ≥ 3:1)
        const k = await p.evaluate(() => {
          const b = document.getElementById("nach-oben"), cs = getComputedStyle(b);
          return { fg: cs.color, hg: cs.backgroundColor, seite: getComputedStyle(document.body).backgroundColor, name: b.getAttribute("aria-label") };
        });
        const kSymbol = kontrast(k.fg, k.hg), kFlaeche = kontrast(k.hg, k.seite);
        g.pruefe(`${wo}: Knopf „${k.name}“: Symbol ${kSymbol.toFixed(2)}:1, Fläche zur Seite ${kFlaeche.toFixed(2)}:1 (je ≥ 3:1)`,
          kSymbol >= 3 && kFlaeche >= 3 && k.name === "Nach oben", JSON.stringify(k));
        // Modaler Dialog (wie die Rückfrage beim Schwärzen, Klasse „dialog“) liegt über dem Knopf
        const dialog = await p.evaluate(() => {
          const d = document.createElement("dialog");
          d.className = "dialog";
          d.textContent = "Wirklich ohne Schwärzen speichern?";
          document.body.append(d);
          d.showModal();
          const r = document.getElementById("nach-oben").getBoundingClientRect();
          const oben = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          d.close();
          d.remove();
          return { knopfOben: !!oben?.closest("#nach-oben"), element: oben?.id || oben?.tagName };
        });
        g.pruefe(`${wo}: offener Dialog verdeckt den Knopf (Knopf liegt nicht über Dialogen)`, !dialog.knopfOben, JSON.stringify(dialog));
        // Menü offen → bleibt sichtbar
        if (w >= 1000) {
          await scrollen(p, mitte - 100);
          await p.click("#werkzeuge-knopf");
          await scrollen(p, mitte);
          const offen = await kopfZustand(p);
          g.pruefe(`${wo}: bei offenem Aufklappmenü bleibt die Kopfleiste beim Herunterscrollen sichtbar`, !offen.versteckt && Math.abs(offen.oben) < 0.5, JSON.stringify(offen));
          await p.keyboard.press("Escape");
        } else {
          await p.click("#menue-knopf");
          const voll = await p.evaluate(() => ({ knopf: getComputedStyle(document.getElementById("nach-oben")).display, menue: !document.getElementById("vollmenue").hidden }));
          g.pruefe(`${wo}: bei offenem Vollbild-Menü ist der Knopf „Nach oben“ ausgeblendet`, voll.menue && voll.knopf === "none", JSON.stringify(voll));
          await p.keyboard.press("Escape");
        }
        // Fokus im Kopf → sichtbar
        await p.evaluate(() => document.activeElement?.blur());
        await scrollen(p, mitte - 100);
        await scrollen(p, mitte);
        const weg = await kopfZustand(p);
        await p.focus(".dk-kopf .dk-marke");
        await bilder(p);
        const fokus = await kopfZustand(p);
        g.pruefe(`${wo}: ausgeblendete Kopfleiste erscheint, sobald ein Element darin den Fokus hat`, weg.versteckt && !fokus.versteckt && Math.abs(fokus.oben) < 0.5, JSON.stringify([weg.versteckt, fokus]));
        // Seitenende: Knopf verdeckt keine Bedienelemente der Fußzeile
        await p.evaluate(() => document.activeElement?.blur());
        await scrollen(p, hoehe);
        const ende = await p.evaluate(() => {
          const k = document.getElementById("nach-oben").getBoundingClientRect();
          const ueber = [...document.querySelectorAll("a, button, summary, input, select, label, canvas")].filter((e) => {
            if (e.closest("#nach-oben, .dk-kopf, .dk-vollmenue") || !e.checkVisibility()) return false;
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.left < k.right && k.left < r.right && r.top < k.bottom && k.top < r.bottom;
          }).map((e) => e.id || e.textContent.trim().slice(0, 30) || e.tagName);
          return { sichtbar: k.width > 0, ueber };
        });
        g.pruefe(`${wo}: am Seitenende verdeckt der Knopf keine Links oder Bedienelemente`, ende.sichtbar && ende.ueber.length === 0, JSON.stringify(ende));
        // Knopf: nach oben, Fokus am Seitenanfang
        await scrollen(p, mitte - 100);
        await scrollen(p, mitte);
        await p.click("#nach-oben");
        await p.waitForFunction(() => scrollY === 0, null, { timeout: 3000 }).catch(() => {});
        await bilder(p);
        const zurueck = await p.evaluate(() => ({ y: scrollY, fokus: document.activeElement?.className ?? "", knopf: !document.getElementById("nach-oben").hidden }));
        g.pruefe(`${wo}: „Nach oben“ scrollt an den Anfang und setzt den Fokus auf den Logo-Link; Knopf verschwindet wieder`,
          zurueck.y === 0 && zurueck.fokus.includes("dk-marke") && !zurueck.knopf, JSON.stringify(zurueck));
        g.pruefe(`${wo}: keine CSP-Verstöße, Skriptfehler oder fremden Anfragen`, befundOk(befund), befundText(befund));
        await ctx.close();
      }
    }
    {
      // Schwellwert: genau eine Fensterhöhe → noch kein Knopf, ein Pixel mehr → Knopf
      const { ctx } = await kontext("hell", { viewport: { width: 1280, height: 800 } });
      const p = await ctx.newPage();
      await p.goto(start);
      await pdfLaden(p, lang, LANG_SEITEN);
      await scrollen(p, 800);
      const a = (await kopfZustand(p)).knopf;
      await scrollen(p, 801);
      const b = (await kopfZustand(p)).knopf;
      g.pruefe("Knopf „Nach oben“: bei genau einer Fensterhöhe Scrollweg noch nicht, darüber sichtbar", a === null && b !== null, JSON.stringify([a, b]));
      await scrollen(p, 400);
      g.pruefe("Knopf „Nach oben“: verschwindet unterhalb des Schwellwerts wieder", (await kopfZustand(p)).knopf === null);
      const t = await p.evaluate(() => getComputedStyle(document.querySelector(".dk-kopf")).transitionDuration);
      g.pruefe("prefers-reduced-motion: reduce → Kopfleiste ohne Gleit-Animation", /^0s(, 0s)*$/.test(t), t);
      await ctx.close();
    }
    {
      const { ctx } = await kontext("hell", { viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });
      const p = await ctx.newPage();
      await p.goto(start);
      const t = await p.evaluate(() => getComputedStyle(document.querySelector(".dk-kopf")).transitionDuration);
      g.pruefe("Mit Bewegung: Kopfleiste gleitet (Übergang > 0 s)", !/^0s(, 0s)*$/.test(t), t);
      await ctx.close();
    }
    {
      // Ohne JavaScript lässt sich keine PDF laden; ein niedriges Fenster macht die Seite scrollbar
      const { ctx } = await kontext("hell", { viewport: { width: 1280, height: 400 }, javaScriptEnabled: false });
      const p = await ctx.newPage();
      await p.goto(start);
      await p.evaluate(() => window.scrollTo(0, 2000));
      const m = await p.evaluate(() => ({ position: getComputedStyle(document.querySelector(".dk-kopf")).position, knopf: getComputedStyle(document.getElementById("nach-oben")).display,
        oben: document.querySelector(".dk-kopf").getBoundingClientRect().top, scrollY }));
      g.pruefe("Ohne JavaScript: Kopfleiste normal oben (nicht fixiert, scrollt mit weg), kein Knopf „Nach oben“",
        !["fixed", "sticky"].includes(m.position) && m.oben < -100 && m.knopf === "none", JSON.stringify(m));
      await ctx.close();
    }
  } finally {
    await browser.close();
    await server.schliessen();
  }
  return g;
}
