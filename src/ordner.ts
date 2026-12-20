// Ordnerzugriff über die File System Access API (Edge/Chrome).
// Die Ordner-Handles werden in IndexedDB gespeichert, damit die Ordner beim
// nächsten Öffnen der Datei nicht erneut gewählt werden müssen.

export type OrdnerSchluessel = "downloads" | "favoriten";
export type Zugriff = "granted" | "prompt" | "denied";

// Die Typen der File System Access API sind (noch) nicht vollständig in lib.dom enthalten.
interface BerechtigungsOptionen {
  mode?: "read" | "readwrite";
}
export interface OrdnerHandle extends FileSystemDirectoryHandle {
  queryPermission(o?: BerechtigungsOptionen): Promise<PermissionState>;
  requestPermission(o?: BerechtigungsOptionen): Promise<PermissionState>;
  values(): AsyncIterableIterator<FileSystemFileHandle | OrdnerHandle>;
}
type PickerOptionen = { id?: string; startIn?: string | FileSystemHandle; mode?: "read" | "readwrite" };
type Picker = (o?: PickerOptionen) => Promise<OrdnerHandle>;

export function ordnerApiVerfuegbar(): boolean {
  return typeof (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker === "function";
}

// ---------- IndexedDB ----------
const DB_NAME = "pdf-zu-bild";
const STORE = "ordner";

function dbOeffnen(): Promise<IDBDatabase> {
  return new Promise((ok, fehler) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fehler(req.error);
  });
}

async function dbAktion<T>(modus: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await dbOeffnen();
  try {
    return await new Promise<T>((ok, fehler) => {
      const tx = db.transaction(STORE, modus);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => ok(req.result as T);
      tx.onerror = () => fehler(tx.error);
      tx.onabort = () => fehler(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Gespeicherter Ordner: Handle + vom Anwender vergebene Bezeichnung. */
export interface OrdnerEintrag {
  handle: OrdnerHandle;
  bezeichnung: string;
}

/** Lädt den gespeicherten Ordner. Ältere Einträge (nur das Handle) werden weiterhin gelesen. */
export async function ordnerLaden(k: OrdnerSchluessel): Promise<OrdnerEintrag | undefined> {
  const wert = await dbAktion<unknown>("readonly", (s) => s.get(k));
  if (!wert) return undefined;
  if (typeof (wert as OrdnerHandle).kind === "string") {
    const h = wert as OrdnerHandle;
    return { handle: h, bezeichnung: h.name };
  }
  const e = wert as Partial<OrdnerEintrag>;
  if (!e.handle) return undefined;
  return { handle: e.handle, bezeichnung: e.bezeichnung?.trim() || e.handle.name };
}

export const ordnerSpeichern = (k: OrdnerSchluessel, e: OrdnerEintrag) =>
  dbAktion<unknown>("readwrite", (s) => s.put({ handle: e.handle, bezeichnung: e.bezeichnung }, k));

// ---------- Auswahl & Berechtigungen ----------
/** Öffnet den Ordnerdialog; der neue Ordner wird mit seinem Namen als vorläufiger Bezeichnung gespeichert. */
export async function ordnerWaehlen(k: OrdnerSchluessel): Promise<OrdnerEintrag> {
  const picker = (window as unknown as { showDirectoryPicker: Picker }).showDirectoryPicker;
  const opts: PickerOptionen = k === "downloads" ? { id: "downloads", startIn: "downloads", mode: "read" } : { id: "favoriten", mode: "read" };
  const h = await picker(opts);
  const eintrag = { handle: h, bezeichnung: h.name };
  await ordnerSpeichern(k, eintrag);
  return eintrag;
}

export async function zugriffAbfragen(h: OrdnerHandle, mode: "read" | "readwrite" = "read"): Promise<Zugriff> {
  return (await h.queryPermission({ mode })) as Zugriff;
}

export async function zugriffAnfordern(h: OrdnerHandle, mode: "read" | "readwrite" = "read"): Promise<Zugriff> {
  return (await h.requestPermission({ mode })) as Zugriff;
}

// ---------- Auflisten ----------
export interface PdfEintrag {
  name: string;
  /** Unterordner-Pfad relativ zum gewählten Ordner ("" = Hauptebene) */
  pfad: string;
  geaendert: number;
  groesse: number;
  handle: FileSystemFileHandle;
}

const istPdf = (name: string) => /\.pdf$/i.test(name);

/** PDFs direkt im Ordner (nicht rekursiv), neueste zuerst. */
export async function downloadsAuflisten(ordner: OrdnerHandle): Promise<PdfEintrag[]> {
  const liste: PdfEintrag[] = [];
  for await (const e of ordner.values()) {
    if (e.kind !== "file" || !istPdf(e.name)) continue;
    try {
      const f = await (e as FileSystemFileHandle).getFile();
      liste.push({ name: e.name, pfad: "", geaendert: f.lastModified, groesse: f.size, handle: e as FileSystemFileHandle });
    } catch {
      // Datei verschwunden oder gesperrt (z. B. Download läuft noch) – überspringen
    }
  }
  return liste.sort((a, b) => b.geaendert - a.geaendert);
}

/** Maximale Ordnertiefe der Favoriten: Hauptebene + 2 Unterordner-Ebenen = 3 Ebenen. */
export const FAVORITEN_EBENEN = 3;

/** PDFs rekursiv (bis FAVORITEN_EBENEN), alphabetisch nach Pfad und Name. */
export async function favoritenAuflisten(ordner: OrdnerHandle): Promise<PdfEintrag[]> {
  const liste: PdfEintrag[] = [];
  async function lauf(dir: OrdnerHandle, pfad: string, ebene: number): Promise<void> {
    for await (const e of dir.values()) {
      if (e.kind === "directory") {
        if (ebene < FAVORITEN_EBENEN) await lauf(e as OrdnerHandle, pfad ? `${pfad} / ${e.name}` : e.name, ebene + 1);
      } else if (istPdf(e.name)) {
        try {
          const f = await (e as FileSystemFileHandle).getFile();
          liste.push({ name: e.name, pfad, geaendert: f.lastModified, groesse: f.size, handle: e as FileSystemFileHandle });
        } catch {
          /* überspringen */
        }
      }
    }
  }
  await lauf(ordner, "", 1);
  const vgl = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true, sensitivity: "base" });
  return liste.sort((a, b) => (a.pfad === b.pfad ? vgl(a.name, b.name) : a.pfad === "" ? -1 : b.pfad === "" ? 1 : vgl(a.pfad, b.pfad)));
}

// ---------- Kopieren ----------
export async function dateiExistiert(ordner: OrdnerHandle, name: string): Promise<boolean> {
  try {
    await ordner.getFileHandle(name);
    return true;
  } catch (e) {
    if ((e as DOMException).name === "NotFoundError") return false;
    if ((e as DOMException).name === "TypeMismatchError") return true; // gleichnamiger Ordner
    throw e;
  }
}

export async function dateiKopieren(quelle: FileSystemFileHandle, ziel: OrdnerHandle): Promise<void> {
  const datei = await quelle.getFile();
  const neu = await ziel.getFileHandle(quelle.name, { create: true });
  const w = await (neu as FileSystemFileHandle & { createWritable(): Promise<FileSystemWritableFileStream> }).createWritable();
  try {
    await w.write(datei);
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    throw e;
  }
}
