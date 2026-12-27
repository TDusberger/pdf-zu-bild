// Plattform „web“: öffentliche Version unter https://pdf.dusberger.com/ (Wurzel „/“).
// vite.config.ts bindet diese Datei als „#plattform“ ein.
//
// Der pdf.js-Worker wird NICHT umgewandelt, sondern als eigene Datei ausgeliefert
// (dist-web/assets/pdf.worker.min-<hash>.js) und als Modul-Worker gestartet. Das kommt
// ohne Blob-URL aus und passt zur Content-Security-Policy (worker-src 'self').
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
// Rahmen, Farben (Schieferblau) und Schriften (Outfit/Inter) wie www.dusberger.com.
// Wird nach style.css geladen (main.ts importiert style.css vor „#plattform“) und überschreibt sie.
// web.css bindet auch kopf.css der gemeinsamen Kopfleiste ein.
import "./web.css";
// Verhalten der gemeinsamen Kopfleiste (Menüs, mitlaufende Leiste) – Kopie aus ../dusberger-com, nicht ändern
import { kopfStarten } from "./gemeinsam/kopf/kopf-verhalten.ts";

export function workerErzeugen(): Worker {
  // workerSrc zeigt auf die gebündelte Datei. Den Worker starten wir selbst und übergeben
  // ihn als workerPort, damit die Fehlerüberwachung in pdf.ts (error-Listener, Zeitgrenze)
  // für beide Varianten gleich funktioniert.
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return new Worker(workerUrl, { type: "module" });
}

/**
 * Service Worker für die Offline-Nutzung registrieren (nur über https bzw. localhost).
 * Update-Strategie: Eine neue Version wird im Hintergrund geladen und ist aktiv,
 * sobald das Tool das nächste Mal geöffnet wird (alle Tabs/Fenster geschlossen).
 */
export function plattformStarten(): void {
  kopfStarten();
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  const basis = import.meta.env.BASE_URL; // "/" → /sw.js mit Scope "/"
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(basis + "sw.js", { scope: basis }).catch(() => {
      /* ohne Service Worker läuft das Tool weiter, nur nicht offline */
    });
  });
}
