/** Kleiner Helfer: Element mit Klasse und Text. Texte immer über textContent (Inhalte stammen aus fremden PDFs). */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, klasse = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text) e.textContent = text;
  return e;
}
export function knopf(text: string, klick: () => void, klasse = ""): HTMLButtonElement {
  const k = el("button", `knopf ${klasse}`.trim(), text);
  k.type = "button";
  k.addEventListener("click", klick);
  return k;
}
