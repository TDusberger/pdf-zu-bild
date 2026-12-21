// PNG-Pixel lesen und vergleichen (für die Tests zum Schwärzen).
import { inflateSync } from "node:zlib";

/** PNG (8 Bit, RGB/RGBA, ohne Interlace – wie canvas.toBlob) → { w, h, px } mit px = RGB je Pixel. */
export function pngLesen(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), k = { 2: 3, 6: 4 }[buf[25]];
  if (buf[24] !== 8 || !k || buf[28]) throw new Error("PNG-Format nicht unterstützt");
  const idat = [];
  for (let o = 8; o < buf.length; o += 12 + buf.readUInt32BE(o)) {
    if (buf.toString("latin1", o + 4, o + 8) === "IDAT") idat.push(buf.subarray(o + 8, o + 8 + buf.readUInt32BE(o)));
  }
  const roh = inflateSync(Buffer.concat(idat)), z = w * k, d = new Uint8Array(z * h), px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const f = roh[y * (z + 1)];
    for (let x = 0; x < z; x++) {
      const i = y * z + x, a = x >= k ? d[i - k] : 0, b = y ? d[i - z] : 0, c = x >= k && y ? d[i - z - k] : 0;
      let v = 0;
      if (f === 1) v = a;
      else if (f === 2) v = b;
      else if (f === 3) v = (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      d[i] = roh[y * (z + 1) + 1 + x] + v;
    }
  }
  for (let i = 0; i < w * h; i++) for (let j = 0; j < 3; j++) px[i * 3 + j] = d[i * k + j];
  return { w, h, px };
}

export const schwarz = (b, x, y) => { const i = (y * b.w + x) * 3; return b.px[i] + b.px[i + 1] + b.px[i + 2] === 0; };
export const dunkel = (b, x, y, grenze) => { const i = (y * b.w + x) * 3; return Math.min(b.px[i], b.px[i + 1], b.px[i + 2]) < grenze; };
export const gleich = (a, b) => a.w === b.w && a.h === b.h && Buffer.compare(a.px, b.px) === 0;

/** Wie viele Tintenpixel der Angaben (Bild „nur“) sind im geschwärzten Bild nicht reines Schwarz? */
export function durchgesickert(geschwaerzt, nur) {
  let tinte = 0, offen = 0;
  for (let y = 0; y < nur.h; y++) for (let x = 0; x < nur.w; x++) {
    if (dunkel(nur, x, y, 235)) { tinte++; if (!schwarz(geschwaerzt, x, y)) offen++; }
  }
  return { tinte, offen, gleichGross: geschwaerzt.w === nur.w && geschwaerzt.h === nur.h };
}

/** Weiße Ränder abschneiden wie src/zuschnitt.ts, unabhängig nachgerechnet; l und o = Versatz. */
export function zugeschnitten(b, rand) {
  let l = b.w, o = b.h, r = -1, u = -1;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (dunkel(b, x, y, 245)) { l = Math.min(l, x); r = Math.max(r, x); o = Math.min(o, y); u = Math.max(u, y); }
  }
  l = Math.max(0, l - rand); o = Math.max(0, o - rand); r = Math.min(b.w - 1, r + rand); u = Math.min(b.h - 1, u + rand);
  const w = r - l + 1, h = u - o + 1, px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) px.set(b.px.subarray(((y + o) * b.w + l) * 3, ((y + o) * b.w + l + w) * 3), y * w * 3);
  return { w, h, px, l, o };
}

/** Ist das Rechteck (Anteile 0…1 einer Seite mit w×h Pixeln) im Bild ganz schwarz? dx/dy = Versatz des Bildes auf der Seite. */
export function nurSchwarz(bild, k, dx = 0, dy = 0, w = bild.w, h = bild.h) {
  for (let y = Math.ceil(k.y1 * h); y < Math.floor(k.y2 * h); y++) for (let x = Math.ceil(k.x1 * w); x < Math.floor(k.x2 * w); x++) {
    if (!schwarz(bild, x - dx, y - dy)) return false;
  }
  return true;
}
