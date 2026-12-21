/** Läuft im Browser: zu kleine Ziele (unter 44 px), zu geringer Kontrast (unter 4,5:1), waagrechtes Scrollen. */
export function bedienungsMaengel(bereich) {
  const rgb = (s) => { const z = s.match(/[\d.]+/g).map(Number); return [z[0], z[1], z[2], z[3] ?? 1]; };
  const kanal = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const hell = ([r, g, b]) => 0.2126 * kanal(r) + 0.7152 * kanal(g) + 0.0722 * kanal(b);
  const aus = { geprueft: 0, klein: [], kontrast: [], breit: document.documentElement.scrollWidth - innerWidth };
  const wurzel = document.querySelector(bereich);
  for (const e of wurzel.querySelectorAll("button, summary, label, .sw-griff")) {
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    aus.geprueft++;
    if (r.height < 43.9 || r.width < 43.9) aus.klein.push(`${e.textContent || e.className} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  for (const e of wurzel.querySelectorAll("button, summary, span, small, p, b, h2")) {
    if (!e.getBoundingClientRect().width || e.disabled || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    let h = e;
    while (h && rgb(getComputedStyle(h).backgroundColor)[3] < 1) h = h.parentElement;
    const [x, y] = [hell(rgb(getComputedStyle(e).color)), hell(rgb(getComputedStyle(h ?? document.body).backgroundColor))].sort((a, b) => b - a);
    const k = (x + 0.05) / (y + 0.05);
    if (k < 4.5) aus.kontrast.push(`${e.textContent.slice(0, 30)} ${k.toFixed(1)}`);
  }
  return aus;
}
