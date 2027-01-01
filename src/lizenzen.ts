// pdf-textaufbereitung sowie Quellen und Lizenzen der Wortlisten aus personendaten-erkennung, angezeigt in „Lizenzen“ (gemeinsame Fußzeile;
// Linkfarbe auf dem Blau kommt aus kopf.css).
// Wird erst beim Aufklappen geladen, damit index.html nicht wächst. Die Lizenztexte liegen unter /lizenztexte/
// (vite.config.ts kopiert sie aus dem Paket).
import { AUSGELIEFERTE_QUELLEN } from "./quellen";

const verweis = (adresse: string, text: string) => {
  const a = document.createElement("a");
  a.href = adresse;
  a.textContent = text;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
};
const eintrag = (name: string, ...teile: (string | Node)[]) => {
  const li = document.createElement("li"), p = document.createElement("p"), b = document.createElement("b");
  b.textContent = name;
  p.append(b, " – ", ...teile);
  li.append(p);
  return li;
};

document.querySelector("#lizenzen .lizenzliste")!.append(
  eintrag("pdf-textaufbereitung", "Seitentext aus der Textebene beim Schwärzen (Zeilen, Spalten, Tabellenzellen), © Thorsten Dusberger, ",
    verweis("/lizenztexte/pdf-textaufbereitung-LICENSE.txt", "MIT-Lizenz"), "."),
  eintrag("personendaten-erkennung", "Erkennung von Personendaten beim Schwärzen, © Thorsten Dusberger, ",
    verweis("/lizenztexte/personendaten-erkennung-LICENSE.txt", "MIT-Lizenz"), ". Die Wortlisten darin haben eigene Lizenzen:"),
  ...AUSGELIEFERTE_QUELLEN.map((q) => eintrag(q.was,
    `${q.quelle}. Stand: ${q.stand}. Lizenz: `, q.url ? verweis(q.url, q.lizenz) : q.lizenz,
    ...(q.lizenztext ? [" – ", verweis(`/lizenztexte/${q.lizenztext}`, "Lizenztext")] : []),
    q.bearbeitet ? `. Bearbeitet: ${q.bearbeitet}.` : ".")),
);
