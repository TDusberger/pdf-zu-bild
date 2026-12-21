# Bericht – Fußzeile bei kurzem Inhalt nicht am unteren Fensterrand

Stand: 21.12.2026 · `npm test` grün (**209 bestanden, 0 fehlgeschlagen**) · nicht committet

## Ergebnis

**Der Fehler steckt nicht im aktuellen Quelltext. Auf pdf.dusberger.com läuft ein älterer Build.** Dessen CSS enthält die Regeln für `body` und `main` noch nicht. Mit dem Stand im Repository (d0c598e) schließt die Fußzeile bündig ab. Am CSS wurde deshalb nichts geändert. Behoben ist der Fehler auf der Seite erst, wenn der aktuelle Stand veröffentlicht ist.

## Messung

Edge, ohne PDF, Service Worker blockiert, Werte in px. Hell und dunkel ergeben bei diesen Größen dieselben Werte.

| | lokal 1280×900 | live 1280×900 | lokal 1920×1080 | live 1920×1080 |
|---|---|---|---|---|
| Höhe `html` und `body` | 900 | 712,4 | 1080 | 713,3 |
| Höhe Kopfleiste (`.dk-kopf`) | 100 | 100 | 100 | 100 |
| Höhe Seitenkopf (`.kopf`) | 155,4 | 155,4 | 156,3 | 156,3 |
| Höhe `main` | 504,6 | 317 | 683,7 | 317 |
| Unterkante `.fuss` | 900 | 712,4 | 1080 | 713,3 |
| **Abstand zum Fensterrand** | **0** | **187,6** | **0** | **366,7** |
| `body`: `display` / `min-height` | flex / 900 px | block / 0 | flex / 1080 px | block / 0 |

Der Abstand hängt von der Fensterhöhe ab. Die gemeldeten rund 100 px passen zu einem Fenster von etwa 810 px Höhe.

## Ursache

- Live wird `assets/index-D1RWn-9W.css` ausgeliefert, der aktuelle Build erzeugt `assets/index-KZbuWuxO.css`.
- Im Live-Stand fehlen auch die mitlaufende Kopfleiste, der Knopf „Nach oben“ und der Link „Quellcode (MIT)“.
- Der alte Stand kommt vom Server, nicht aus dem Service Worker: Ein Abruf mit `curl` liefert dieselben alten Dateien.
- Der aktuelle Stand liegt auf GitHub (`origin/master` = d0c598e), und Vercel hat ihn laut GitHub-Status am 20.12.2026 um 19:28 UTC erfolgreich gebaut. Die Domain zeigt trotzdem noch auf einen älteren Build; `/assets/index-KZbuWuxO.css` liefert dort 404. Auch `pdf-zu-bild.vercel.app` liefert den alten Stand.
- Vermutung, von hier aus nicht prüfbar: Das Deployment ist nur eine Vorschau (z. B. weil der Production Branch nicht `master` ist), oder die Produktion ist nach einem Rollback auf einen älteren Stand festgelegt.

Die vermuteten Ursachen treffen nicht zu: Kopfleiste, `main` und Fußzeile sind direkte Kinder von `body`, die Kopfleiste liegt im Seitenfluss (`position: sticky`), und `kopf.css` überschreibt die Regeln nicht.

## Geändert

- `tests/feinheiten.test.mjs`: neue Prüfung, dass die Fußzeile ohne PDF bündig abschließt (Toleranz 1 px), in hell und dunkel bei 375×1600, 1280×900 und 1920×1080. Bei 375 px Breite ist das Fenster so hoch, weil der Inhalt dort schon ohne PDF gut 900 px braucht. In üblichen Handyhöhen steht die Fußzeile deshalb am Seitenende.
- `README.md`: Testbeschreibung ergänzt.
- `src/` ist unverändert, auch `src/gemeinsam/kopf`.

**Gegenprobe:** Ohne die Flex-Regel für `body` im Build schlagen alle sechs neuen Fälle fehl, mit denselben Abständen wie live (187,6 und 366,7 px). Danach wurde der Build wiederhergestellt.

**Langer Inhalt:** Mit 24-seitigem PDF steht die Fußzeile am Seitenende, und die mitlaufende Kopfleiste funktioniert. Das prüfen die vorhandenen Tests.

## Offen

1. Im Vercel-Projekt das Deployment zu d0c598e öffnen: Steht dort „Preview“ oder „Production“? Dann den Production Branch auf `master` prüfen und das Deployment zur Produktion machen („Promote to Production“).
2. Danach kontrollieren, dass `https://pdf.dusberger.com/` nicht mehr auf `index-D1RWn-9W.css` verweist. Wer die Seite schon besucht hat, bekommt die neue Version wegen des Service Workers erst, nachdem alle Tabs der Seite geschlossen und neu geöffnet wurden.

---

# Ergebnisbericht – Web-Variante auf Vercel (https://pdf.dusberger.com/)

Stand: 28.11.2026 · `npm run build:web` grün · Web-Gruppe in `npm test` grün (**50 bestanden, 0 fehlgeschlagen**)

> Historischer Bericht. Für die Veröffentlichung am 20.12.2026 auf die Teile gekürzt, die dieses Repository betreffen; der aktuelle Stand steht im README.

## Kurzfassung

- Die Web-Variante liegt jetzt an der Wurzel „/“ und ist für ein **eigenes Vercel-Projekt** auf der Subdomain **pdf.dusberger.com** vorbereitet. Bisher war sie für `dusberger.com/pdf-zu-bild/` auf Strato gedacht.
- **Apache ist entfernt.** Die `.htaccess` gibt es nicht mehr. Header und Cache-Regeln stehen in `vercel.json`. Die Build-Prüfung bricht ab, falls wieder eine `.htaccess` in `dist-web` landet.
- **Die Tests laufen über einen Vercel-nahen Testserver.** Er wendet `vercel.json` mit `@vercel/routing-utils` an, wie im Projekt dusberger-com. Alle bisherigen Prüfungen sind sinngemäß erhalten, neue sind dazugekommen. Die Web-Gruppe hat jetzt 50 statt 41 Prüfungen.
- **Nichts ist deployt**, es ist kein Vercel-Projekt angelegt und nichts committet. Außerhalb von `C:\Projekte\pdf-zu-bild` wurde nichts geändert; dusberger-com wurde nur gelesen.

## Was geändert wurde

### 1. Web-Build auf die Wurzel umgestellt

| Datei | Änderung |
|---|---|
| `vite.config.ts` | Web-Variante mit `base: "/"` statt `"/pdf-zu-bild/"`. |
| `src/plattform-web.ts` | Die Registrierung nutzt weiterhin `import.meta.env.BASE_URL`, das ergibt jetzt `/sw.js` mit Scope `/`. Nur der Kommentar ist angepasst. |
| `web/sw.js` | `BASIS` wird weiter aus der eigenen Adresse abgeleitet und ist jetzt `https://pdf.dusberger.com/`. Precache-Liste, Navigations-Fallback auf `/index.html` und Versionswechsel bleiben gleich. Geändert sind nur Kommentare. Der Cache-Name `pdf-zu-bild-<version>` ist ein interner Name und keine Adresse; er bleibt. |
| `web/public/manifest.webmanifest` | `"id": "/"`, `"start_url": "/"`, `"scope": "/"` (bisher relativ `./`). |
| Precache-Liste | Sie wird beim Build erzeugt und enthält 8 Dateien ohne Pfadpräfix, also `index.html`, `assets/…` usw. Der Service Worker setzt sie vor `BASIS`. Keine Änderung nötig. |
| `src/variante.ts` | Die Fußzeile verlinkt absolut auf `https://www.dusberger.com/impressum/` und `https://www.dusberger.com/datenschutz/`. Nur die Web-Texte sind geändert. |
| `README.md` | Die Strato-Anleitung ist ersetzt durch „Veröffentlichen auf Vercel“ (Einrichtung, Domain, `curl`-Prüfbefehle). Außerdem angepasst: Datenschutz-Hinweis mit Vercel als Hoster, Testbeschreibung, Dateiübersicht und Node-Version. |

### 2. Apache entfernt, `vercel.json` angelegt

- `web/public/.htaccess` ist gelöscht (`git rm`).
- `scripts/check-build-web.mjs`:
  - `.htaccess` ist keine Pflichtdatei mehr. Jede `.htaccess` irgendwo in `dist-web` führt zum Abbruch. Ich habe das mit zwei eingeschleusten Dateien geprüft (Wurzel und `assets/`): Der Build bricht wie erwartet ab.
  - Die Prüfung auf externe Ressourcen erlaubt jetzt genau die zwei Fußzeilen-Links, und nur als `<a>`. Ein veränderter Link (`…/impressumX/`) wird weiterhin als Fehler gemeldet.
- `package.json`:
  - `engines.node: "24.x"`
  - Testabhängigkeit `@vercel/routing-utils@^6.6.1`, dieselbe Version wie in dusberger-com
- **`vercel.json`** im Projektwurzel enthält `framework: null`, `buildCommand: "npm run build:web"` und `outputDirectory: "dist-web"`.

**Header für alle Pfade (`/(.*)`):**

| Header | Wert | Herkunft |
|---|---|---|
| Content-Security-Policy | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'` | unverändert aus der `.htaccess` |
| X-Content-Type-Options | `nosniff` | unverändert |
| Referrer-Policy | `no-referrer` | unverändert |
| Permissions-Policy | wie bisher, u. a. `camera=()`, `clipboard-read=()`, `clipboard-write=(self)` | unverändert |
| Cross-Origin-Opener-Policy | `same-origin` | unverändert |
| X-Frame-Options | `DENY` | **neu** |
| Strict-Transport-Security | `max-age=31536000` | **neu**, ohne `includeSubDomains`/`preload`, wie dusberger-com |

**Cache-Regeln:**

| Pfad | Cache-Control |
|---|---|
| `/`, `/index.html`, `/sw.js` | `no-cache` |
| `/assets/*` (Dateinamen mit Inhalts-Hash) | `public, max-age=31536000, immutable` |
| `/icon.svg`, `/icon-192.png`, `/icon-512.png`, `/manifest.webmanifest` | `public, max-age=604800` (1 Woche) |

- **`/` als eigene Regel:** Das Muster `/:datei(index\.html|sw\.js)?` hätte `/` nicht erfasst. `@vercel/routing-utils` übersetzt es in `^(?:/(…))?$`, dort gehört der Schrägstrich zur optionalen Gruppe. Das habe ich mit der Bibliothek nachgeprüft. `/` steht deshalb als eigene Regel in der Datei.
- **Manifest:** Bisher war es `no-cache`, jetzt gilt wie vorgegeben 1 Woche. Für Updates ist das unkritisch: Der Service Worker lädt beim Installieren alle Dateien mit `cache: "reload"`, also am HTTP-Cache vorbei.
- **Weggefallen ohne Ersatz:**
  - **HTTPS-Weiterleitung:** Vercel leitet http selbst auf https um.
  - **`Options -Indexes`:** Vercel zeigt keine Verzeichnislisten.
  - **`DirectoryIndex`:** Vercel liefert für `/` die `index.html` aus.

**MIME-Typen werden nicht in `vercel.json` gesetzt.** Vercel leitet `Content-Type` selbst aus der Dateiendung ab. Es gibt hier nur gängige Endungen: `.html`, `.js`, `.css`, `.png`, `.svg`, `.webmanifest`.
- **Worker:** Vercel liefert `.js` mit einem JavaScript-Typ aus. Der Worker heißt beim Build schon immer `.js`, nicht `.mjs`, damit jeder Server den Typ kennt. Wegen `nosniff` muss der Typ ein JavaScript-Typ sein; `text/javascript` und `application/javascript` sind beide gültig.
- **Manifest:** Für `.webmanifest` liefert Vercel nach meinem Kenntnisstand `application/manifest+json`. Chromium liest das Manifest auch bei anderem Typ.
- **Warum kein eigener Eintrag:** Ein eigener `Content-Type`-Eintrag würde nur doppeln, was die Plattform macht. Er könnte bei Fehlern außerdem den Zeichensatz verfälschen.
- **Was der Test sichert:** Ein Test stellt sicher, dass `vercel.json` keinen `Content-Type` enthält. Ob Vercel die Typen wirklich so ausliefert, ist erst dort prüfbar (siehe offene Punkte). Falls nicht, genügt eine zusätzliche Header-Regel für die betroffene Endung.

Es gibt **keine Middleware, keine Funktionen und keinen Passwortschutz**. Ein Test prüft, dass `middleware.ts`/`.js` und `api/` fehlen und `vercel.json` keine `redirects`/`rewrites`/`functions`/`routes` enthält.

### 3. Tests

- **Neu: `tests/vercel-server.mjs`**, nach Vorbild von `dusberger-com/tests/server.mjs`, ohne Middleware. `vercel.json` wird mit `@vercel/routing-utils.getTransformedRoutes` in Routen übersetzt und auf jede Anfrage angewandt. Danach kommt das Dateisystem: `/` liefert `index.html`, eine vorhandene Datei liefert 200, alles andere 404. Alle Antworten werden mit Pfad und Status protokolliert.
- **`tests/web.test.mjs`** nutzt diesen Server und liefert `dist-web` unter `/` aus.
- **Unterwegs gefunden:** Mit Scope „/“ fängt der Service Worker **jede** Navigation auf dem Origin ab. Dazu gehörte auch die Prüfseite des Tests, über die die Zwischenablage ausgelesen wird. Die Prüfseite bekam dadurch die gecachte `index.html` samt `clipboard-read=()`, und der Test brach ab. Die Prüfseite läuft deshalb jetzt auf einem eigenen Mini-Server mit anderem Port, also anderer Origin, ohne Header und außerhalb des Service Workers.
- **Folge für die echte Seite:** Auf pdf.dusberger.com zeigt nach dem ersten Besuch auch eine unbekannte Adresse wie `/irgendwas` das Tool aus dem Cache. Vorher galt das für alles unter `/pdf-zu-bild/`. Ich halte das für unkritisch, weil auf der Subdomain nichts anderes liegt.

## Testergebnisse

| Testgruppe | Läuft über | Bestanden | Fehlgeschlagen |
|---|---|---|---|
| **Web-Variante** | localhost, `dist-web` unter `/`, Header aus `vercel.json` (`@vercel/routing-utils`) | **50** | 0 |

**Was die Web-Gruppe prüft:**

- **Inhalt von dist-web:**
  - keine internen Begriffe
  - **keine `.htaccess`** in `web/public` und `dist-web` (neu)
  - Manifest mit `id`/`start_url`/`scope` „/“ (neu)
- **`vercel.json`:**
  - Build-Einstellungen und `engines.node` 24.x
  - öffentlich: keine Middleware, Funktionen oder Weiterleitungen
  - CSP **zeichengenau wie bisher**, ohne `unsafe-*`/`data:`/`blob:`/fremde Quellen
  - nosniff, no-referrer, Permissions-Policy inklusive `clipboard-read=()`/`clipboard-write=(self)`
  - COOP, **X-Frame-Options DENY, HSTS** (neu)
  - Sicherheits-Header auf allen 10 Adressen
  - Cache-Regeln: `/`, `index.html` und `sw.js` no-cache; die 3 Assets immutable; Icons und Manifest 1 Woche
  - jede Datei hat eine Cache-Regel, kein `Content-Type` in `vercel.json`
- **Laden und Bedienen unter aktiver CSP:**
  - Die Antwort trägt CSP, HSTS, X-Frame-Options und no-cache.
  - Über HTTP haben `sw.js`, Worker und Manifest die richtigen Cache-Header, eine unbekannte Adresse liefert 404.
  - Texte und Einrichtung sind neutral.
  - **Die Fußzeilen-Links zeigen auf `https://www.dusberger.com/impressum/` und `…/datenschutz/`** (neu).
  - Lizenzen stimmen.
  - Ein 3-seitiges PDF wird umgewandelt, PNG speichern funktioniert.
  - Kopieren legt `image/png` in die Zwischenablage; die App selbst darf nicht lesen.
- **Service Worker:**
  - **registriert als `/sw.js` mit Scope „/“** (neu)
  - Der Cache enthält genau die 8 eigenen Dateien.
  - **Offline** (Server getrennt und Browser offline): Die Seite lädt, das PDF wird umgewandelt, keine Anfrage erreicht den Server.
  - **Update:** Die neue Version wartet, die laufende Sitzung bleibt auch nach dem Neuladen bei der alten. Nach Schließen und erneutem Öffnen ist die neue Version aktiv und der alte Cache gelöscht.
- **CSP-Verstöße:** Ereignis, Konsole, Worker und Skriptfehler werden in drei Browser-Kontexten überwacht. Ergebnis: **0 Verstöße**.
- **Ordnerlisten mit Attrappe:** verbinden, Bezeichnung per Enter unter `form-action 'none'`, Öffnen per Klick, **PDF mit JPEG-Foto**.
- **Firefox/Safari nachgestellt** (ohne Ordner-API und `ClipboardItem`): Bereich ausgeblendet, Ablage in voller Breite, Hinweis sichtbar, Kopier-Hinweis auf Speichern, beide Download-Wege funktionieren.
- **Netzwerk:**
  - Der Server sieht nur Anfragen nach `/`, `sw.js` und den Dateien der Precache-Liste, keine 404, also z. B. auch kein `/favicon.ico`. Diese Prüfung ersetzt „keine Anfragen außerhalb von `/pdf-zu-bild/`“, das an der Wurzel nichts mehr aussagt.
  - Der Browser fragt keine anderen Adressen an. Die Fußzeilen-Links werden nicht angeklickt und erzeugen keine Anfrage.

**Gegenüber den bisherigen 41 Prüfungen weggefallen sind:**
- die Apache-spezifischen `.htaccess`-Prüfungen „HTTPS-Weiterleitung“ und „AddType .js/.mjs“. Auf Vercel macht beides die Plattform; es steht unter den offenen Punkten.
- die Prüfung „keine Anfragen außerhalb von `/pdf-zu-bild/`“. Sie ist durch die Netzwerk-Prüfung oben ersetzt.

Alle übrigen Prüfungen bestehen weiter, teils mit an die Wurzel angepassten Erwartungen.

## Offene Punkte – erst auf Vercel bzw. in echten Browsern prüfbar

1. **Header kommen an:** Dass Vercel die Header aus `vercel.json` so ausliefert wie `@vercel/routing-utils` sie übersetzt, ist nur am echten Deployment prüfbar. Prüfbefehle stehen im README, Abschnitt „Veröffentlichen auf Vercel“ (`curl -sI` auf `/`, `/sw.js`, Worker, Manifest).
2. **MIME-Typen von Vercel:** Erwartet wird ein JavaScript-Typ für `sw.js` und den Worker sowie `application/manifest+json` für das Manifest. Falls nicht, eine Header-Regel für die Endung ergänzen.
3. **HTTPS-Weiterleitung und HSTS:** `http://pdf.dusberger.com/` sollte von Vercel auf https umgeleitet werden. HSTS greift erst nach dem ersten https-Besuch.
4. **CDN-Cache:** Ob Vercels Edge-Cache `no-cache` für `/` und `/sw.js` beachtet, sodass Updates sofort ankommen, zeigt sich nach dem zweiten Deployment. Der Service Worker liefert die neue Version beim nächsten Öffnen.
5. **Einrichtung bei Vercel und DNS:** Projekt anlegen, Domain `pdf.dusberger.com` hinzufügen, CNAME beim DNS-Anbieter setzen. Das ist bewusst nicht erledigt.
6. **Datenschutz:** Die Erklärung auf dusberger.com muss die Subdomain und Vercel als Hoster für dieses Tool abdecken (siehe README). Rechtstexte habe ich nicht verändert.
7. **Alte Adresse:** Falls die Web-Variante jemals unter `dusberger.com/pdf-zu-bild/` hochgeladen wurde, laut letztem Bericht nicht, bliebe dort ein Service Worker mit altem Scope bei bisherigen Besuchern. Dann wäre eine Weiterleitung von dort auf die Subdomain sinnvoll.
8. **Weiterhin offen von vorher:**
   - dauerhafte Ordnerfreigabe („Bei jedem Besuch zulassen“) über https
   - Kopieren in echtem Firefox und Safari
   - Angebot zur App-Installation in Edge/Chrome
9. **`npm audit`** meldet 2 „high“ für `path-to-regexp` in `@vercel/routing-utils`. Die Bibliothek ist nur Testabhängigkeit, wird nicht ausgeliefert und nur auf die eigene `vercel.json` angewandt. Im Projekt dusberger-com ist das genauso.
10. Die Änderungen sind **nicht committet**.
