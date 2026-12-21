// Quellen und Lizenzen der Wortlisten aus personendaten-erkennung, angezeigt in „Lizenzen“ (Fußzeile).
// Wird erst beim Aufklappen geladen, damit index.html nicht wächst. Die Lizenztexte liegen unter /lizenztexte/
// (vite.config.ts kopiert sie aus dem Paket).
import { QUELLEN } from "personendaten-erkennung/quellen";

const verweis = (adresse: string, text: string) => {
  const a = document.createElement("a");
  a.href = adresse;
  a.textContent = text;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.style.color = "var(--petrol-text)"; // heller Text auf dem Petrol-Band, in beiden Schemata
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
  eintrag("personendaten-erkennung", "Erkennung von Personendaten beim Schwärzen, © Thorsten Dusberger, ",
    verweis("/lizenztexte/personendaten-erkennung-LICENSE.txt", "MIT-Lizenz"), ". Die Wortlisten darin haben eigene Lizenzen:"),
  ...QUELLEN.map((q) => eintrag(q.was,
    `${q.quelle}. Stand: ${q.stand}. Lizenz: `, q.url ? verweis(q.url, q.lizenz) : q.lizenz,
    ...(q.lizenztext ? [" – ", verweis(`/lizenztexte/${q.lizenztext}`, "Lizenztext")] : []),
    q.bearbeitet ? `. Bearbeitet: ${q.bearbeitet}.` : ".")),
);
