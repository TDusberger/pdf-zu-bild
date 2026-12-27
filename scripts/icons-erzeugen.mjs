// Übernimmt das eigene Icon von „PDF zu Bild“ (Auftrag 11) aus ../dusberger-com/docs/icons/pdf-zu-bild
// nach web/public. Die Icons werden zentral in dusberger-com erzeugt (npm run werkzeug-icons dort:
// schieferblaue Kachel mit Schlüsselloch und Abzeichen „Bild“, Favicon vereinfacht), damit alle
// Werkzeuge erkennbar zur selben Familie gehören. Aufruf: npm run icons.
import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const quelle = resolve(import.meta.dirname, "../../dusberger-com/docs/icons/pdf-zu-bild");
const ziel = resolve(import.meta.dirname, "../web/public");
if (!existsSync(quelle)) throw new Error(`Quelle fehlt: ${quelle} – erst in ../dusberger-com „npm run werkzeug-icons“ ausführen`);
for (const d of ["icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "favicon.svg", "favicon.ico"]) {
  copyFileSync(resolve(quelle, d), resolve(ziel, d));
  console.log(`✓ ${d}`);
}
