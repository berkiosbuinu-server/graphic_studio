// pdfLab — utilitaires communs (aucune dépendance, fonctionne dans le navigateur et dans Node).

/** Erreur propre à pdfLab. */
export class PdfLabError extends Error {
  constructor(message) { super(message); this.name = "PdfLabError"; }
}
/** Erreur de mise en page (équivalent de reportlab.platypus.doctemplate.LayoutError). */
export class LayoutError extends PdfLabError {
  constructor(message) { super(message); this.name = "LayoutError"; }
}

/** Nombre → texte PDF (4 décimales maximum, sans zéros inutiles, jamais d'exposant). */
export function fmt(n) {
  n = Number(n);
  if (!Number.isFinite(n)) return "0";
  if (Number.isInteger(n)) return String(n);
  let s = n.toFixed(4);
  if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" ? "0" : s;
}

/** Texte « binaire » (un caractère = un octet) → Uint8Array. */
export function latin1Bytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
  return out;
}

export function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function base64Encode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    s += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=";
    s += i + 2 < bytes.length ? B64[c & 63] : "=";
  }
  return s;
}
export function base64Decode(text) {
  const clean = String(text).replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const v = [0, 1, 2, 3].map((k) => (i + k < clean.length ? B64.indexOf(clean[i + k]) : 0));
    const n = (v[0] << 18) | (v[1] << 12) | (v[2] << 6) | v[3];
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Uint8Array | ArrayBuffer | tableau | « data:…;base64,… » | base64 brut → Uint8Array. */
export function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (Array.isArray(input)) return Uint8Array.from(input);
  if (typeof input === "string") {
    const m = /^data:[^,]*?(;base64)?,(.*)$/s.exec(input);
    if (m) return m[1] ? base64Decode(m[2]) : latin1Bytes(decodeURIComponent(m[2]));
    return base64Decode(input);
  }
  throw new PdfLabError("Données binaires attendues (Uint8Array, ArrayBuffer ou data URL).");
}

/** Texte unicode → UTF-8. */
export function utf8Bytes(str) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const out = [];
  for (const ch of str) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const isNum = (v) => typeof v === "number" && Number.isFinite(v);
export const toRad = (deg) => (deg * Math.PI) / 180;

/** Combine les fonctions de rappel optionnelles sans lever d'erreur si elles sont absentes. */
export function callIf(fn, ...args) { return typeof fn === "function" ? fn(...args) : undefined; }
