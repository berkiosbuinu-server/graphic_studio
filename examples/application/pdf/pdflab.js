/*! pdfLab 1.0 — moteur PDF JavaScript calqué sur ReportLab (BERKIOS). Licence MIT. */
(function (global) {
"use strict";

// ───── utils.mjs ─────
const __m_utils = (() => {
// pdfLab — utilitaires communs (aucune dépendance, fonctionne dans le navigateur et dans Node).

/** Erreur propre à pdfLab. */
class PdfLabError extends Error {
  constructor(message) { super(message); this.name = "PdfLabError"; }
}
/** Erreur de mise en page (équivalent de reportlab.platypus.doctemplate.LayoutError). */
class LayoutError extends PdfLabError {
  constructor(message) { super(message); this.name = "LayoutError"; }
}

/** Nombre → texte PDF (4 décimales maximum, sans zéros inutiles, jamais d'exposant). */
function fmt(n) {
  n = Number(n);
  if (!Number.isFinite(n)) return "0";
  if (Number.isInteger(n)) return String(n);
  let s = n.toFixed(4);
  if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" ? "0" : s;
}

/** Texte « binaire » (un caractère = un octet) → Uint8Array. */
function latin1Bytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64Encode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    s += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=";
    s += i + 2 < bytes.length ? B64[c & 63] : "=";
  }
  return s;
}
function base64Decode(text) {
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
function toBytes(input) {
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
function utf8Bytes(str) {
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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const toRad = (deg) => (deg * Math.PI) / 180;

/** Combine les fonctions de rappel optionnelles sans lever d'erreur si elles sont absentes. */
function callIf(fn, ...args) { return typeof fn === "function" ? fn(...args) : undefined; }

return { PdfLabError, LayoutError, fmt, latin1Bytes, concatBytes, base64Encode, base64Decode, toBytes, utf8Bytes, clamp, isNum, toRad, callIf };
})();

// ───── flate.mjs ─────
const __m_flate = (() => {
// pdfLab — compression Flate (zlib) autonome : deflate (LZ77 + Huffman fixe) et inflate complet.
// Synchrone, sans dépendance : identique dans le navigateur et dans Node.

function adler32(data) {
  let a = 1, b = 0;
  for (let i = 0; i < data.length; ) {
    const end = Math.min(i + 3800, data.length);
    for (; i < end; i++) { a += data[i]; b += a; }
    a %= 65521; b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

let CRC_TABLE = null;
function crc32(data) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

class BitWriter {
  constructor() { this.buf = new Uint8Array(1 << 16); this.pos = 0; this.acc = 0; this.nbits = 0; }
  _ensure(n) {
    if (this.pos + n > this.buf.length) { const nb = new Uint8Array(Math.max(this.buf.length * 2, this.pos + n)); nb.set(this.buf); this.buf = nb; }
  }
  bits(value, count) { // LSB d'abord
    this.acc |= value << this.nbits; this.nbits += count;
    while (this.nbits >= 8) { this._ensure(1); this.buf[this.pos++] = this.acc & 255; this.acc >>>= 8; this.nbits -= 8; }
  }
  huff(code, len) { // les codes de Huffman sont écrits bit de poids fort d'abord
    let r = 0; for (let i = 0; i < len; i++) { r = (r << 1) | (code & 1); code >>= 1; }
    this.bits(r, len);
  }
  finish() { if (this.nbits > 0) { this._ensure(1); this.buf[this.pos++] = this.acc & 255; this.acc = 0; this.nbits = 0; } return this.buf.subarray(0, this.pos); }
}

function fixedLit(w, sym) {
  if (sym < 144) w.huff(0x30 + sym, 8);
  else if (sym < 256) w.huff(0x190 + sym - 144, 9);
  else if (sym < 280) w.huff(sym - 256, 7);
  else w.huff(0xc0 + sym - 280, 8);
}
function lenCode(len) { let i = 28; while (LEN_BASE[i] > len) i--; return i; }
function distCode(d) { let i = 29; while (DIST_BASE[i] > d) i--; return i; }

/** Compresse au format zlib (RFC 1950). level 0 = sans compression. */
function deflate(data, level = 6) {
  const n = data.length;
  const head = [0x78, 0x9c];
  const ad = adler32(data);
  const tail = [(ad >>> 24) & 255, (ad >>> 16) & 255, (ad >>> 8) & 255, ad & 255];
  let body;
  if (level <= 0 || n === 0) {
    const parts = [];
    let pos = 0;
    do {
      const len = Math.min(65535, n - pos);
      const last = pos + len >= n ? 1 : 0;
      const blk = new Uint8Array(5 + len);
      blk[0] = last; blk[1] = len & 255; blk[2] = len >> 8; blk[3] = ~len & 255; blk[4] = (~len >> 8) & 255;
      blk.set(data.subarray(pos, pos + len), 5);
      parts.push(blk); pos += len;
    } while (pos < n);
    let total = 0; for (const p of parts) total += p.length;
    body = new Uint8Array(total); let o = 0; for (const p of parts) { body.set(p, o); o += p.length; }
  } else {
    const w = new BitWriter();
    w.bits(1, 1); w.bits(1, 2); // dernier bloc, Huffman fixe
    const HBITS = 15, HSIZE = 1 << HBITS, HMASK = HSIZE - 1;
    const head_ = new Int32Array(HSIZE).fill(-1);
    const prev = new Int32Array(n);
    const maxChain = level >= 9 ? 256 : level >= 6 ? 48 : 12;
    const hash = (i) => ((data[i] << 10) ^ (data[i + 1] << 5) ^ data[i + 2]) & HMASK;
    let i = 0;
    while (i < n) {
      let bestLen = 0, bestDist = 0;
      if (i + 2 < n) {
        const h = hash(i);
        let cand = head_[h], chain = maxChain;
        const maxLen = Math.min(258, n - i);
        while (cand >= 0 && chain-- > 0 && i - cand <= 32768) {
          let l = 0;
          while (l < maxLen && data[cand + l] === data[i + l]) l++;
          if (l > bestLen) { bestLen = l; bestDist = i - cand; if (l === maxLen) break; }
          cand = prev[cand];
        }
        prev[i] = head_[h]; head_[h] = i;
      }
      if (bestLen >= 3) {
        const lc = lenCode(bestLen);
        fixedLit(w, 257 + lc);
        if (LEN_EXTRA[lc]) w.bits(bestLen - LEN_BASE[lc], LEN_EXTRA[lc]);
        const dc = distCode(bestDist);
        w.huff(dc, 5);
        if (DIST_EXTRA[dc]) w.bits(bestDist - DIST_BASE[dc], DIST_EXTRA[dc]);
        for (let k = 1; k < bestLen; k++) {
          const p = i + k;
          if (p + 2 < n) { const h2 = hash(p); prev[p] = head_[h2]; head_[h2] = p; }
        }
        i += bestLen;
      } else { fixedLit(w, data[i]); i++; }
    }
    fixedLit(w, 256);
    body = w.finish();
  }
  const out = new Uint8Array(2 + body.length + 4);
  out.set(head, 0); out.set(body, 2); out.set(tail, 2 + body.length);
  return out;
}

function buildHuffman(lengths) {
  const maxBits = Math.max(0, ...lengths);
  const count = new Uint16Array(maxBits + 1);
  for (const l of lengths) if (l) count[l]++;
  const offs = new Uint16Array(maxBits + 2);
  for (let b = 1; b <= maxBits; b++) offs[b + 1] = offs[b] + count[b];
  const symbols = new Uint16Array(lengths.length);
  for (let s = 0; s < lengths.length; s++) if (lengths[s]) symbols[offs[lengths[s]]++] = s;
  return { count, symbols, maxBits };
}

/** Décompresse un flux zlib (ou, avec raw=true, un flux deflate brut). */
function inflate(input, raw = false) {
  let pos = raw ? 0 : 2;
  let out = new Uint8Array(Math.max(1024, input.length * 4)), op = 0;
  let acc = 0, nb = 0;
  const need = (n) => { while (nb < n) { if (pos >= input.length) throw new Error("Flux deflate tronqué."); acc |= input[pos++] << nb; nb += 8; } };
  const getBits = (n) => { if (n === 0) return 0; need(n); const v = acc & ((1 << n) - 1); acc >>>= n; nb -= n; return v; };
  const ensure = (n) => { if (op + n > out.length) { const nbuf = new Uint8Array(Math.max(out.length * 2, op + n)); nbuf.set(out); out = nbuf; } };
  const decode = (h) => {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len <= h.maxBits; len++) {
      code |= getBits(1);
      const c = h.count[len];
      if (code - c < first) return h.symbols[index + (code - first)];
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw new Error("Code de Huffman invalide.");
  };
  let fixedL = null, fixedD = null;
  for (;;) {
    const last = getBits(1), type = getBits(2);
    if (type === 0) {
      acc = 0; nb = 0;
      const len = input[pos] | (input[pos + 1] << 8); pos += 4;
      ensure(len); out.set(input.subarray(pos, pos + len), op); op += len; pos += len;
    } else if (type === 1 || type === 2) {
      let lit, dist;
      if (type === 1) {
        if (!fixedL) {
          const l = new Array(288).fill(8); for (let i = 144; i < 256; i++) l[i] = 9; for (let i = 256; i < 280; i++) l[i] = 7;
          fixedL = buildHuffman(l); fixedD = buildHuffman(new Array(30).fill(5));
        }
        lit = fixedL; dist = fixedD;
      } else {
        const hlit = getBits(5) + 257, hdist = getBits(5) + 1, hclen = getBits(4) + 4;
        const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
        const cl = new Array(19).fill(0);
        for (let i = 0; i < hclen; i++) cl[order[i]] = getBits(3);
        const clh = buildHuffman(cl);
        const lengths = [];
        while (lengths.length < hlit + hdist) {
          const sym = decode(clh);
          if (sym < 16) lengths.push(sym);
          else if (sym === 16) { const p = lengths[lengths.length - 1]; for (let r = getBits(2) + 3; r > 0; r--) lengths.push(p); }
          else if (sym === 17) { for (let r = getBits(3) + 3; r > 0; r--) lengths.push(0); }
          else { for (let r = getBits(7) + 11; r > 0; r--) lengths.push(0); }
        }
        lit = buildHuffman(lengths.slice(0, hlit)); dist = buildHuffman(lengths.slice(hlit));
      }
      for (;;) {
        const sym = decode(lit);
        if (sym < 256) { ensure(1); out[op++] = sym; }
        else if (sym === 256) break;
        else {
          const li = sym - 257;
          const len = LEN_BASE[li] + getBits(LEN_EXTRA[li]);
          const di = decode(dist);
          const d = DIST_BASE[di] + getBits(DIST_EXTRA[di]);
          ensure(len);
          for (let k = 0; k < len; k++) { out[op] = out[op - d]; op++; }
        }
      }
    } else throw new Error("Bloc deflate invalide.");
    if (last) break;
  }
  return out.subarray(0, op);
}

return { adler32, crc32, deflate, inflate };
})();

// ───── colors.mjs ─────
const __m_colors = (() => {
// pdfLab — couleurs (équivalent de reportlab.lib.colors)
const { PdfLabError, clamp } = __m_utils;
class Color {
  constructor(red = 0, green = 0, blue = 0, alpha = 1) {
    this.red = red; this.green = green; this.blue = blue; this.alpha = alpha;
  }
  rgb() { return [this.red, this.green, this.blue]; }
  rgba() { return [this.red, this.green, this.blue, this.alpha]; }
  hexval() { return "0x" + this.hexDigits(); }
  hexDigits() { return [this.red, this.green, this.blue].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join(""); }
  css() { return "#" + this.hexDigits(); }
  clone(extra = {}) { return new Color(extra.red ?? this.red, extra.green ?? this.green, extra.blue ?? this.blue, extra.alpha ?? this.alpha); }
  withAlpha(a) { return this.clone({ alpha: a }); }
  /** Éclaircit (f > 0) ou assombrit (f < 0) la couleur. */
  lighten(f) { const m = (v) => (f >= 0 ? v + (1 - v) * f : v * (1 + f)); return new Color(m(this.red), m(this.green), m(this.blue), this.alpha); }
  get isCMYK() { return false; }
  equals(o) { return !!o && o.red === this.red && o.green === this.green && o.blue === this.blue && o.alpha === this.alpha; }
}

class CMYKColor extends Color {
  constructor(cyan = 0, magenta = 0, yellow = 0, black = 0, alpha = 1) {
    super(1 - Math.min(1, cyan + black), 1 - Math.min(1, magenta + black), 1 - Math.min(1, yellow + black), alpha);
    this.cyan = cyan; this.magenta = magenta; this.yellow = yellow; this.black = black;
  }
  get isCMYK() { return true; }
  cmyk() { return [this.cyan, this.magenta, this.yellow, this.black]; }
  clone(extra = {}) { return new CMYKColor(this.cyan, this.magenta, this.yellow, this.black, extra.alpha ?? this.alpha); }
}

function HexColor(value, alpha) {
  let s = String(value).trim().toLowerCase();
  if (s.startsWith("#")) s = s.slice(1);
  else if (s.startsWith("0x")) s = s.slice(2);
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  if (s.length === 8) { alpha = alpha ?? parseInt(s.slice(6), 16) / 255; s = s.slice(0, 6); }
  if (!/^[0-9a-f]{6}$/.test(s)) throw new PdfLabError(`Couleur hexadécimale invalide : « ${value} ».`);
  const n = parseInt(s, 16);
  return new Color(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha ?? 1);
}

const NAMED_HEX = {
  aliceblue: "f0f8ff", antiquewhite: "faebd7", aqua: "00ffff", aquamarine: "7fffd4", azure: "f0ffff", beige: "f5f5dc", bisque: "ffe4c4",
  black: "000000", blanchedalmond: "ffebcd", blue: "0000ff", blueviolet: "8a2be2", brown: "a52a2a", burlywood: "deb887", cadetblue: "5f9ea0",
  chartreuse: "7fff00", chocolate: "d2691e", coral: "ff7f50", cornflowerblue: "6495ed", cornsilk: "fff8dc", crimson: "dc143c", cyan: "00ffff",
  darkblue: "00008b", darkcyan: "008b8b", darkgoldenrod: "b8860b", darkgray: "a9a9a9", darkgrey: "a9a9a9", darkgreen: "006400", darkkhaki: "bdb76b",
  darkmagenta: "8b008b", darkolivegreen: "556b2f", darkorange: "ff8c00", darkorchid: "9932cc", darkred: "8b0000", darksalmon: "e9967a",
  darkseagreen: "8fbc8f", darkslateblue: "483d8b", darkslategray: "2f4f4f", darkslategrey: "2f4f4f", darkturquoise: "00ced1", darkviolet: "9400d3",
  deeppink: "ff1493", deepskyblue: "00bfff", dimgray: "696969", dimgrey: "696969", dodgerblue: "1e90ff", firebrick: "b22222", floralwhite: "fffaf0",
  forestgreen: "228b22", fuchsia: "ff00ff", gainsboro: "dcdcdc", ghostwhite: "f8f8ff", gold: "ffd700", goldenrod: "daa520", gray: "808080",
  grey: "808080", green: "008000", greenyellow: "adff2f", honeydew: "f0fff0", hotpink: "ff69b4", indianred: "cd5c5c", indigo: "4b0082", ivory: "fffff0",
  khaki: "f0e68c", lavender: "e6e6fa", lavenderblush: "fff0f5", lawngreen: "7cfc00", lemonchiffon: "fffacd", lightblue: "add8e6", lightcoral: "f08080",
  lightcyan: "e0ffff", lightgoldenrodyellow: "fafad2", lightgreen: "90ee90", lightgrey: "d3d3d3", lightgray: "d3d3d3", lightpink: "ffb6c1",
  lightsalmon: "ffa07a", lightseagreen: "20b2aa", lightskyblue: "87cefa", lightslategray: "778899", lightslategrey: "778899", lightsteelblue: "b0c4de",
  lightyellow: "ffffe0", lime: "00ff00", limegreen: "32cd32", linen: "faf0e6", magenta: "ff00ff", maroon: "800000", mediumaquamarine: "66cdaa",
  mediumblue: "0000cd", mediumorchid: "ba55d3", mediumpurple: "9370db", mediumseagreen: "3cb371", mediumslateblue: "7b68ee", mediumspringgreen: "00fa9a",
  mediumturquoise: "48d1cc", mediumvioletred: "c71585", midnightblue: "191970", mintcream: "f5fffa", mistyrose: "ffe4e1", moccasin: "ffe4b5",
  navajowhite: "ffdead", navy: "000080", oldlace: "fdf5e6", olive: "808000", olivedrab: "6b8e23", orange: "ffa500", orangered: "ff4500", orchid: "da70d6",
  palegoldenrod: "eee8aa", palegreen: "98fb98", paleturquoise: "afeeee", palevioletred: "db7093", papayawhip: "ffefd5", peachpuff: "ffdab9", peru: "cd853f",
  pink: "ffc0cb", plum: "dda0dd", powderblue: "b0e0e6", purple: "800080", red: "ff0000", rosybrown: "bc8f8f", royalblue: "4169e1", saddlebrown: "8b4513",
  salmon: "fa8072", sandybrown: "f4a460", seagreen: "2e8b57", seashell: "fff5ee", sienna: "a0522d", silver: "c0c0c0", skyblue: "87ceeb", slateblue: "6a5acd",
  slategray: "708090", slategrey: "708090", snow: "fffafa", springgreen: "00ff7f", steelblue: "4682b4", tan: "d2b48c", teal: "008080", thistle: "d8bfd8",
  tomato: "ff6347", turquoise: "40e0d0", violet: "ee82ee", wheat: "f5deb3", white: "ffffff", whitesmoke: "f5f5f5", yellow: "ffff00", yellowgreen: "9acd32",
};

/** Dictionnaire de couleurs nommées : colors.red, colors.lightgrey… (en plus de Color, HexColor, toColor). */
const colors = { Color, CMYKColor, HexColor };
for (const [name, hex] of Object.entries(NAMED_HEX)) colors[name] = HexColor(hex);
colors.transparent = new Color(0, 0, 0, 0);
colors.CMYKColor = CMYKColor;

const namedColors = NAMED_HEX;

/** Convertit une couleur « souple » en Color : Color, "#rrggbb", "#rgb", "red", [r,g,b] (0–1), nombre (gris), "rgb(…)", "rgba(…)". */
function toColor(arg, fallback) {
  if (arg instanceof Color) return arg;
  if (arg === null || arg === undefined || arg === "") { if (fallback !== undefined) return fallback; throw new PdfLabError("Couleur manquante."); }
  if (typeof arg === "number") return new Color(clamp(arg, 0, 1), clamp(arg, 0, 1), clamp(arg, 0, 1));
  if (Array.isArray(arg)) {
    if (arg.length === 4) return new CMYKColor(arg[0], arg[1], arg[2], arg[3]);
    if (arg.length === 3 || arg.length === 2) return new Color(arg[0], arg[1], arg[2], 1);
  }
  if (typeof arg === "string") {
    const s = arg.trim().toLowerCase();
    if (s.startsWith("#") || s.startsWith("0x")) return HexColor(s);
    if (/^[0-9a-f]{6}$/.test(s) && !(s in NAMED_HEX)) return HexColor(s);
    if (s in NAMED_HEX) return colors[s];
    if (s === "transparent") return colors.transparent;
    const m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
      const p = m[1].split(",").map((x) => parseFloat(x));
      return new Color(clamp(p[0] / 255, 0, 1), clamp(p[1] / 255, 0, 1), clamp(p[2] / 255, 0, 1), p.length > 3 ? clamp(p[3], 0, 1) : 1);
    }
  }
  if (fallback !== undefined) return fallback;
  throw new PdfLabError(`Couleur inconnue : « ${arg} ».`);
}
colors.toColor = toColor;

function linearlyInterpolatedColor(c0, c1, x0, x1, x) {
  const a = toColor(c0), b = toColor(c1);
  const t = x1 === x0 ? 0 : clamp((x - x0) / (x1 - x0), 0, 1);
  return new Color(a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t);
}
colors.linearlyInterpolatedColor = linearlyInterpolatedColor;

return { Color, CMYKColor, HexColor, colors, namedColors, toColor, linearlyInterpolatedColor };
})();

// ───── units.mjs ─────
const __m_units = (() => {
// pdfLab — unités et formats de page (équivalent de reportlab.lib.units et reportlab.lib.pagesizes)
// Toutes les longueurs sont en points PDF (1/72 pouce).
const inch = 72;
const cm = inch / 2.54;
const mm = cm * 0.1;
const pica = inch / 6;
const point = 1;
const toLength = (value, unit = point) => value * unit;

const A0 = [2380, 3368];
const A1 = [1684, 2380];
const A2 = [1190, 1684];
const A3 = [842, 1190];
const A4 = [595.2755905511812, 841.8897637795277];
const A5 = [419.5275590551181, 595.2755905511812];
const A6 = [297.6377952755906, 419.5275590551181];
const B4 = [708.6614173228347, 1000.6299212598426];
const B5 = [498.89763779527556, 708.6614173228347];
const LETTER = [612, 792];
const letter = LETTER;
const LEGAL = [612, 1008];
const legal = LEGAL;
const ELEVENSEVENTEEN = [792, 1224];
const TABLOID = ELEVENSEVENTEEN;

/** Renvoie le format en orientation paysage (largeur ≥ hauteur). */
function landscape(pagesize) { const [w, h] = pagesize; return w >= h ? [w, h] : [h, w]; }
/** Renvoie le format en orientation portrait (hauteur ≥ largeur). */
function portrait(pagesize) { const [w, h] = pagesize; return h >= w ? [w, h] : [h, w]; }

const PAGE_SIZES = { A0, A1, A2, A3, A4, A5, A6, B4, B5, LETTER, LEGAL, TABLOID };
/** « A4 », "letter", "A4 paysage"… → [largeur, hauteur]. */
function resolvePageSize(spec) {
  if (Array.isArray(spec) && spec.length === 2) return [Number(spec[0]), Number(spec[1])];
  const s = String(spec || "A4").trim();
  const m = /^(\S+)(?:\s+(landscape|paysage|portrait))?$/i.exec(s);
  const base = PAGE_SIZES[(m ? m[1] : s).toUpperCase()] || A4;
  const o = m && m[2] ? m[2].toLowerCase() : "";
  return o === "landscape" || o === "paysage" ? landscape(base) : o === "portrait" ? portrait(base) : base.slice();
}

return { inch, cm, mm, pica, point, toLength, A0, A1, A2, A3, A4, A5, A6, B4, B5, LETTER, letter, LEGAL, legal, ELEVENSEVENTEEN, TABLOID, landscape, portrait, PAGE_SIZES, resolvePageSize };
})();

// ───── fontdata.mjs ─────
const __m_fontdata = (() => {
// GÉNÉRÉ — métriques des 14 polices PDF standard (largeurs AFM en 1/1000 em, codes 32..255).
// Source : tables AFM Adobe (domaine public). Régénérable : voir pdflab/tools/gen-fontdata.py
const STD_FONT_DATA = {
 "Courier": { asc: 629, desc: -157, enc: "WinAnsiEncoding", w: [600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600] },
 "Courier-Bold": { asc: 626, desc: -142, enc: "WinAnsiEncoding", w: [600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600] },
 "Courier-Oblique": { asc: 629, desc: -157, enc: "WinAnsiEncoding", w: [600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600] },
 "Courier-BoldOblique": { asc: 626, desc: -142, enc: "WinAnsiEncoding", w: [600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600,600] },
 "Helvetica": { asc: 718, desc: -207, enc: "WinAnsiEncoding", w: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500] },
 "Helvetica-Bold": { asc: 718, desc: -207, enc: "WinAnsiEncoding", w: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556] },
 "Helvetica-Oblique": { asc: 718, desc: -207, enc: "WinAnsiEncoding", w: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500] },
 "Helvetica-BoldOblique": { asc: 718, desc: -207, enc: "WinAnsiEncoding", w: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556] },
 "Times-Roman": { asc: 683, desc: -217, enc: "WinAnsiEncoding", w: [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,350,500,350,333,500,444,1000,500,500,333,1000,556,333,889,350,611,350,350,333,333,444,444,350,500,1000,333,980,389,333,722,350,444,722,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,333,400,564,300,300,333,500,453,250,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,564,500,500,500,500,500,500,500,500] },
 "Times-Bold": { asc: 676, desc: -205, enc: "WinAnsiEncoding", w: [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,350,500,350,333,500,500,1000,500,500,333,1000,556,333,1000,350,667,350,350,333,333,500,500,350,500,1000,333,1000,389,333,722,350,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,333,400,570,300,300,333,556,540,250,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,570,500,556,556,556,556,500,556,500] },
 "Times-Italic": { asc: 683, desc: -205, enc: "WinAnsiEncoding", w: [250,333,420,500,500,833,778,214,333,333,500,675,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,675,675,675,500,920,611,611,667,722,611,611,722,722,333,444,667,556,833,667,722,611,722,611,500,556,722,611,833,611,556,556,389,278,389,422,500,333,500,500,444,500,444,278,500,500,278,278,444,278,722,500,500,500,500,389,389,278,500,444,667,444,444,389,400,275,400,541,350,500,350,333,500,556,889,500,500,333,1000,500,333,944,350,556,350,350,333,333,556,556,350,500,889,333,980,389,333,667,350,389,556,250,389,500,500,500,500,275,500,333,760,276,500,675,333,760,333,400,675,300,300,333,500,523,250,333,300,310,500,750,750,750,500,611,611,611,611,611,611,889,667,611,611,611,611,333,333,333,333,722,667,722,722,722,722,722,675,722,722,722,722,722,556,611,500,500,500,500,500,500,500,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,675,500,500,500,500,500,444,500,444] },
 "Times-BoldItalic": { asc: 699, desc: -205, enc: "WinAnsiEncoding", w: [250,389,555,500,500,833,778,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,832,667,667,667,722,667,667,722,778,389,500,667,611,889,722,722,611,722,667,556,611,722,667,889,667,611,611,333,278,333,570,500,333,500,500,444,500,444,333,500,556,278,278,500,278,778,556,500,500,500,389,389,278,556,444,667,500,444,389,348,220,348,570,350,500,350,333,500,500,1000,500,500,333,1000,556,333,944,350,611,350,350,333,333,500,500,350,500,1000,333,1000,389,333,722,350,389,611,250,389,500,500,500,500,220,500,333,747,266,500,606,333,747,333,400,570,300,300,333,576,500,250,333,300,300,500,750,750,750,500,667,667,667,667,667,667,944,667,667,667,667,667,389,389,389,389,722,722,722,722,722,722,722,570,722,722,722,722,722,611,611,500,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,570,500,556,556,556,556,444,500,444] },
 "Symbol": { asc: 0, desc: 0, enc: "SymbolEncoding", w: [250,333,713,500,549,833,778,439,333,333,500,549,250,549,250,278,500,500,500,500,500,500,500,500,500,500,278,278,549,549,549,444,549,722,667,722,612,611,763,603,722,333,631,722,686,889,722,722,768,741,556,592,611,690,439,768,645,795,611,333,863,333,658,500,500,631,549,549,494,439,521,411,603,329,603,549,549,576,521,549,549,521,549,603,439,576,713,686,493,686,494,480,200,480,549,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,750,620,247,549,167,713,500,753,753,753,753,1042,987,603,987,603,400,549,411,549,549,713,494,460,549,549,549,549,1000,603,1000,658,823,686,795,987,768,768,823,768,768,713,713,713,713,713,713,713,768,713,790,790,890,823,549,250,713,603,603,1042,987,603,987,603,494,329,790,790,786,713,384,384,384,384,384,384,494,494,494,494,0,329,274,686,686,686,384,384,384,384,384,384,494,494,494,0] },
 "ZapfDingbats": { asc: 0, desc: 0, enc: "ZapfDingbatsEncoding", w: [278,974,961,974,980,719,789,790,791,690,960,939,549,855,911,933,911,945,974,755,846,762,761,571,677,763,760,759,754,494,552,537,577,692,786,788,788,790,793,794,816,823,789,841,823,833,816,831,923,744,723,749,790,792,695,776,768,792,759,707,708,682,701,826,815,789,789,707,687,696,689,786,787,713,791,785,791,873,761,762,762,759,759,892,892,788,784,438,138,277,415,392,392,668,668,0,390,390,317,317,276,276,509,509,410,410,234,234,334,334,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,732,544,544,910,667,760,760,776,595,694,626,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,788,894,838,1016,458,748,924,748,918,927,928,928,834,873,828,924,924,917,930,931,463,883,836,836,867,867,696,696,874,0,874,760,946,771,865,771,888,967,888,831,873,927,970,918,0] },
};

return { STD_FONT_DATA };
})();

// ───── fonts.mjs ─────
const __m_fonts = (() => {
// pdfLab — polices : 14 polices standard PDF (métriques exactes), familles, largeur de texte
// (équivalent de reportlab.pdfbase.pdfmetrics). Les polices TrueType sont dans ttf.mjs.
const { PdfLabError } = __m_utils;
const { STD_FONT_DATA } = __m_fontdata;
/** Unicode → octet WinAnsi (cp1252). Les caractères hors jeu sont dégradés (accents retirés), sinon « ? ». */
const WIN_HIGH = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const SPACE_LIKE = new Set([0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000]);
const FALLBACK = { 0x2212: "-", 0x2192: "->", 0x2190: "<-", 0x21d2: "=>", 0x2264: "<=", 0x2265: ">=", 0x2260: "!=", 0x2713: "v", 0x2714: "v", 0x2715: "x", 0x00a0: " ", 0x2010: "-", 0x2011: "-", 0x2012: "-", 0x2015: "-", 0x200b: "", 0x200c: "", 0x200d: "", 0xfeff: "", 0x2028: " ", 0x2029: " ", 0x25cf: "•", 0x25aa: "•", 0x2023: "•" };

function unicodeToWinAnsi(text) {
  let out = "";
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) { out += String.fromCharCode(c); continue; }
    if (WIN_HIGH[c] !== undefined) { out += String.fromCharCode(WIN_HIGH[c]); continue; }
    if (SPACE_LIKE.has(c)) { out += " "; continue; }
    if (FALLBACK[c] !== undefined) { out += unicodeToWinAnsi(FALLBACK[c]); continue; }
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base !== ch && base.length && base.charCodeAt(0) < 0x80) { out += base; continue; }
    out += "?";
  }
  return out;
}

class Font {
  constructor(name) { this.name = name; this.ascent = 750; this.descent = -250; this.bold = false; this.italic = false; this.family = name; }
  /** Largeur du texte en points pour la taille donnée. */
  stringWidth(text, size) { return this.measure(text) * size / 1000; }
  getAscentDescent(size) { return [this.ascent * size / 1000, this.descent * size / 1000]; }
}

class StdFont extends Font {
  constructor(name) {
    super(name);
    const d = STD_FONT_DATA[name];
    if (!d) throw new PdfLabError(`Police standard inconnue : « ${name} ».`);
    this.w = d.w; this.ascent = d.asc; this.descent = d.desc;
    this.symbolic = name === "Symbol" || name === "ZapfDingbats";
    this.isStd = true;
    this.bold = /Bold/.test(name); this.italic = /Italic|Oblique/.test(name);
    this.family = name.split("-")[0].replace("Times", "Times-Roman");
  }
  encode(text) { return this.symbolic ? Array.from(String(text), (ch) => String.fromCharCode(ch.charCodeAt(0) & 255)).join("") : unicodeToWinAnsi(text); }
  /** Largeur en 1/1000 em. */
  measure(text) {
    const s = this.encode(text);
    let t = 0;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); t += c >= 32 ? this.w[c - 32] || 0 : 0; }
    return t;
  }
  charWidth(code) { return code >= 32 ? this.w[code - 32] || 0 : 0; }
  /** Opérande PDF pour Tj : chaîne littérale échappée. */
  textToPdf(text) { return pdfLiteral(this.encode(text)); }
  /** Crée l'objet police dans le document. */
  embed(doc) {
    const enc = this.symbolic ? "" : " /Encoding /WinAnsiEncoding";
    return doc.add(`<< /Type /Font /Subtype /Type1 /BaseFont /${this.name}${enc} >>`);
  }
}

function pdfLiteral(bin) {
  let o = "(";
  for (let i = 0; i < bin.length; i++) {
    const c = bin.charCodeAt(i);
    if (c === 40 || c === 41 || c === 92) o += "\\" + String.fromCharCode(c);
    else if (c < 32 || c > 126) o += "\\" + c.toString(8).padStart(3, "0");
    else o += bin[i];
  }
  return o + ")";
}

const registry = new Map();      // nom → Font
const families = new Map();      // famille (minuscules) → { normal, bold, italic, boldItalic }
const aliases = new Map();       // nom minuscule → nom canonique

const STANDARD_FONT_NAMES = Object.keys(STD_FONT_DATA);

function ensureStd(name) {
  if (!registry.has(name) && STD_FONT_DATA[name]) registry.set(name, new StdFont(name));
}

/** Enregistre une police personnalisée (TTFont). */
function registerFont(font) {
  if (!(font instanceof Font)) throw new PdfLabError("registerFont attend un objet police (TTFont…).");
  registry.set(font.name, font);
  aliases.set(font.name.toLowerCase(), font.name);
}

/** Déclare une famille : registerFontFamily("DejaVu", { normal, bold, italic, boldItalic }) — noms de polices enregistrées. */
function registerFontFamily(family, variants = {}) {
  const normal = variants.normal || family;
  const entry = { normal, bold: variants.bold || normal, italic: variants.italic || normal, boldItalic: variants.boldItalic || variants.bold || variants.italic || normal };
  families.set(String(family).toLowerCase(), entry);
  for (const n of new Set(Object.values(entry))) families.set(String(n).toLowerCase(), entry);
}

for (const [fam, n, b, i, bi] of [
  ["Helvetica", "Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"],
  ["Courier", "Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"],
  ["Times-Roman", "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"],
]) registerFontFamily(fam, { normal: n, bold: b, italic: i, boldItalic: bi });
families.set("times", families.get("times-roman"));
families.set("arial", families.get("helvetica"));
families.set("sans-serif", families.get("helvetica"));
families.set("serif", families.get("times-roman"));
families.set("monospace", families.get("courier"));
for (const n of STANDARD_FONT_NAMES) aliases.set(n.toLowerCase(), n);
aliases.set("times", "Times-Roman"); aliases.set("arial", "Helvetica"); aliases.set("arial-bold", "Helvetica-Bold");

function getFont(name) {
  let f = registry.get(name);
  if (f) return f;
  const canon = aliases.get(String(name).toLowerCase());
  if (canon) { ensureStd(canon); f = registry.get(canon); if (f) return f; }
  throw new PdfLabError(`Police inconnue : « ${name} ». Polices disponibles : ${getRegisteredFontNames().join(", ")}.`);
}
function getRegisteredFontNames() { return [...new Set([...STANDARD_FONT_NAMES, ...registry.keys()])]; }
function isFontRegistered(name) { try { getFont(name); return true; } catch { return false; } }

/** Largeur d'un texte (équivalent de pdfmetrics.stringWidth). */
function stringWidth(text, fontName, fontSize) { return getFont(fontName).stringWidth(text, fontSize); }
function getAscentDescent(fontName, fontSize) { return getFont(fontName).getAscentDescent(fontSize); }

/** Variante gras/italique d'une police (utilisée par <b> et <i> dans les paragraphes). */
function fontVariant(fontName, bold, italic) {
  const fam = families.get(String(fontName).toLowerCase()) || families.get(getFont(fontName).family.toLowerCase());
  if (!fam) return fontName;
  const cur = getFont(fontName);
  const wantBold = bold === undefined ? cur.bold : bold, wantItalic = italic === undefined ? cur.italic : italic;
  const pick = wantBold && wantItalic ? fam.boldItalic : wantBold ? fam.bold : wantItalic ? fam.italic : fam.normal;
  return isFontRegistered(pick) ? pick : fontName;
}

const pdfmetrics = { stringWidth, getFont, registerFont, registerFontFamily, getAscentDescent, getRegisteredFontNames, standardFonts: STANDARD_FONT_NAMES };

return { unicodeToWinAnsi, Font, StdFont, pdfLiteral, STANDARD_FONT_NAMES, registerFont, registerFontFamily, getFont, getRegisteredFontNames, isFontRegistered, stringWidth, getAscentDescent, fontVariant, pdfmetrics };
})();

// ───── pdfcore.mjs ─────
const __m_pdfcore = (() => {
// pdfLab — noyau de sérialisation PDF 1.4 : objets, flux (Flate), table xref.
const { latin1Bytes, concatBytes, fmt, utf8Bytes } = __m_utils;
const { deflate } = __m_flate;
/** Objet PDF « nom » : /Nom (les caractères spéciaux sont codés #xx). */
function pdfName(name) { return "/" + String(name).replace(/[^A-Za-z0-9_.\-+]/g, (c) => "#" + c.charCodeAt(0).toString(16).padStart(2, "0")); }

/** Chaîne de texte unicode (métadonnées, signets) : PDFDocEncoding si possible, sinon UTF-16BE avec BOM. */
function pdfTextString(text) {
  const s = String(text);
  if (/^[\x20-\x7e]*$/.test(s)) return "(" + s.replace(/[\\()]/g, "\\$&") + ")";
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0");
  return "<" + hex.toUpperCase() + ">";
}

function pdfDate(d = new Date()) {
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

const pdfArray = (items) => "[" + items.map((v) => (typeof v === "number" ? fmt(v) : v)).join(" ") + "]";

/** Document PDF bas niveau : numérote les objets et écrit le fichier. */
class PDFDoc {
  constructor({ compress = true, version = "1.4", encryption = null } = {}) { this.objs = [null]; this.compress = compress; this.version = version; this.encryption = encryption; }
  reserve() { this.objs.push(null); return this.objs.length - 1; }
  /** Définit le contenu d'un objet réservé. content : texte PDF, ou { dict, stream, raw?, filter? }. */
  set(n, content) { this.objs[n] = content; return n; }
  add(content) { this.objs.push(content); return this.objs.length - 1; }
  ref(n) { return `${n} 0 R`; }
  /** Ajoute un flux. dict = entrées du dictionnaire (sans << >>). */
  addStream(dict, data, { raw = false, compress } = {}) { return this.add({ dict, stream: data, raw, compress }); }

  serialize(rootN, infoN, id) {
    const parts = [];
    let offset = 0;
    const push = (u8) => { parts.push(u8); offset += u8.length; };
    push(latin1Bytes(`%PDF-${this.version}\n%\xE2\xE3\xCF\xD3\n`));
    const offsets = [0], enc = this.encryption;
    let encN = 0; if (enc) { encN = this.objs.length; this.objs.push(enc.dictionary()); } // objet /Encrypt (jamais chiffré)
    for (let n = 1; n < this.objs.length; n++) {
      let c = this.objs[n];
      offsets[n] = offset;
      if (c === null || c === undefined) { push(latin1Bytes(`${n} 0 obj\nnull\nendobj\n`)); continue; }
      if (enc && n !== encN && typeof c === "string") c = enc.encryptStrings(n, c);
      if (typeof c === "string") { push(latin1Bytes(`${n} 0 obj\n${c}\nendobj\n`)); continue; }
      let data = c.stream;
      let filter = c.filter || "";
      if (!c.raw && (c.compress ?? this.compress) && data.length > 24) {
        const z = deflate(data, 6);
        if (z.length < data.length) { data = z; filter = "/Filter /FlateDecode "; }
      }
      if (enc) data = enc.encryptBytes(n, data);
      push(latin1Bytes(`${n} 0 obj\n<< ${enc ? enc.encryptStrings(n, c.dict || "") : c.dict || ""} ${filter}/Length ${data.length} >>\nstream\n`));
      push(data);
      push(latin1Bytes("\nendstream\nendobj\n"));
    }
    const xrefPos = offset;
    let xref = `xref\n0 ${this.objs.length}\n0000000000 65535 f \n`;
    for (let n = 1; n < this.objs.length; n++) xref += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
    const idHex = enc ? enc.idHex() : id || "00112233445566778899AABBCCDDEEFF";
    xref += `trailer\n<< /Size ${this.objs.length} /Root ${rootN} 0 R${infoN ? ` /Info ${infoN} 0 R` : ""}${enc ? ` /Encrypt ${encN} 0 R` : ""} /ID [<${idHex}> <${idHex}>] >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    push(latin1Bytes(xref));
    return concatBytes(parts);
  }
}


return { utf8Bytes, pdfName, pdfTextString, pdfDate, pdfArray, PDFDoc };
})();

// ───── ttf.mjs ─────
const __m_ttf = (() => {
// pdfLab — polices TrueType (équivalent de reportlab.pdfbase.ttfonts.TTFont) : lecture, largeurs,
// sous-ensemble des glyphes (les numéros de glyphes restent identiques) et incorporation PDF (Type0 / Identity-H).
const { PdfLabError, latin1Bytes, concatBytes, toBytes } = __m_utils;
const { Font, registerFont } = __m_fonts;
const { pdfName } = __m_pdfcore;
const u16 = (d, o) => (d[o] << 8) | d[o + 1];
const i16 = (d, o) => { const v = u16(d, o); return v & 0x8000 ? v - 0x10000 : v; };
const u32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const tag4 = (d, o) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);

class TTFont extends Font {
  /** new TTFont("MaPolice", octets_du_fichier_ttf) — TrueType (.ttf) ou OpenType/CFF (.otf, incorporé en entier). */
  constructor(name, data, { subset = true } = {}) {
    super(name);
    this.data = toBytes(data);
    this.subset = subset;
    this.isTTF = true;
    this._parse();
    this.used = new Map(); // gid → code point
    this.used.set(0, 0);
  }
  _parse() {
    const d = this.data;
    let base = 0;
    let sig = tag4(d, 0);
    if (sig === "ttcf") { base = u32(d, 12); sig = tag4(d, base); }
    this.isCFF = sig === "OTTO"; // OpenType à contours PostScript (.otf) : incorporé en entier (FontFile3 /OpenType), sans sous-ensemble
    if (this.isCFF) this.subset = false;
    if (!(this.isCFF || u32(d, base) === 0x00010000 || sig === "true")) throw new PdfLabError("Fichier de police non reconnu (TrueType ou OpenType attendu).");
    const n = u16(d, base + 4);
    this.tables = {};
    for (let i = 0; i < n; i++) {
      const o = base + 12 + i * 16;
      this.tables[tag4(d, o)] = { offset: u32(d, o + 8), length: u32(d, o + 12) };
    }
    for (const t of this.isCFF ? ["head", "hhea", "maxp", "hmtx", "cmap", "CFF "] : ["head", "hhea", "maxp", "hmtx", "cmap", "loca", "glyf"]) if (!this.tables[t]) throw new PdfLabError(`Table TrueType « ${t} » absente.`);
    const head = this.tables.head.offset;
    this.unitsPerEm = u16(d, head + 18);
    this.bbox = [i16(d, head + 36), i16(d, head + 38), i16(d, head + 40), i16(d, head + 42)];
    this.locaFormat = i16(d, head + 50);
    const hhea = this.tables.hhea.offset;
    const k = 1000 / this.unitsPerEm;
    this.ascent = Math.round(i16(d, hhea + 4) * k); this.descent = Math.round(i16(d, hhea + 6) * k);
    this.numHMetrics = u16(d, hhea + 34);
    this.numGlyphs = u16(d, this.tables.maxp.offset + 4);
    this.capHeight = this.ascent;
    if (this.tables["OS/2"]) {
      const os = this.tables["OS/2"].offset;
      const ver = u16(d, os);
      if (ver >= 2 && this.tables["OS/2"].length >= 90) this.capHeight = Math.round(i16(d, os + 88) * k) || this.ascent;
      this.bold = u16(d, os + 4) >= 600;
    }
    this.italicAngle = this.tables.post ? i32f(d, this.tables.post.offset + 4) : 0;
    this.italic = this.italicAngle !== 0;
    this.psName = this._psName() || String(this.name).replace(/\s+/g, "");
    this._cmap = this._readCmap();
  }
  _psName() {
    const t = this.tables.name; if (!t) return "";
    const d = this.data, o = t.offset, count = u16(d, o + 2), so = o + u16(d, o + 4);
    for (let i = 0; i < count; i++) {
      const r = o + 6 + i * 12;
      if (u16(d, r + 6) === 6) {
        const plat = u16(d, r), len = u16(d, r + 8), off = so + u16(d, r + 10);
        let s = "";
        if (plat === 3 || plat === 0) for (let j = 0; j < len; j += 2) s += String.fromCharCode(u16(d, off + j));
        else for (let j = 0; j < len; j++) s += String.fromCharCode(d[off + j]);
        return s.replace(/[^A-Za-z0-9\-]/g, "");
      }
    }
    return "";
  }
  _readCmap() {
    const d = this.data, o = this.tables.cmap.offset, n = u16(d, o + 2);
    let best = null, bestScore = -1;
    for (let i = 0; i < n; i++) {
      const r = o + 4 + i * 8, plat = u16(d, r), enc = u16(d, r + 2), off = o + u32(d, r + 4), fmt = u16(d, off);
      const score = plat === 3 && enc === 10 && fmt === 12 ? 4 : plat === 3 && enc === 1 && fmt === 4 ? 3 : plat === 0 && (fmt === 4 || fmt === 12) ? 2 : fmt === 4 || fmt === 12 ? 1 : -1;
      if (score > bestScore) { bestScore = score; best = { off, fmt }; }
    }
    const map = new Map();
    if (!best) throw new PdfLabError("Aucune table cmap Unicode exploitable dans cette police.");
    const { off, fmt } = best;
    if (fmt === 4) {
      const segX2 = u16(d, off + 6), endO = off + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = u16(d, endO + s * 2), start = u16(d, startO + s * 2), delta = i16(d, deltaO + s * 2), ro = u16(d, rangeO + s * 2);
        for (let c = start; c <= end && c < 0xffff; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xffff;
          else { const go = rangeO + s * 2 + ro + (c - start) * 2; g = u16(d, go); if (g) g = (g + delta) & 0xffff; }
          if (g) map.set(c, g);
        }
      }
    } else {
      const groups = u32(d, off + 12);
      for (let g = 0; g < groups; g++) {
        const go = off + 16 + g * 12, s = u32(d, go), e = u32(d, go + 4), gid = u32(d, go + 8);
        for (let c = s; c <= e && c - s < 70000; c++) map.set(c, gid + (c - s));
      }
    }
    return map;
  }
  glyphId(cp) { return this._cmap.get(cp) || 0; }
  advance(gid) {
    const d = this.data, h = this.tables.hmtx.offset;
    const idx = gid < this.numHMetrics ? gid : this.numHMetrics - 1;
    return Math.round(u16(d, h + idx * 4) * 1000 / this.unitsPerEm);
  }
  hasGlyph(cp) { return this._cmap.has(cp); }
  measure(text) { let t = 0; for (const ch of String(text)) t += this.advance(this.glyphId(ch.codePointAt(0))); return t; }
  /** Opérande PDF pour Tj : suite de numéros de glyphes en hexadécimal ; mémorise les glyphes utilisés. */
  textToPdf(text) {
    let hex = "";
    for (const ch of String(text)) {
      const cp = ch.codePointAt(0), g = this.glyphId(cp);
      if (g && !this.used.has(g)) this.used.set(g, cp);
      hex += g.toString(16).padStart(4, "0");
    }
    return "<" + hex + ">";
  }

  _glyphRange(gid) {
    const d = this.data, l = this.tables.loca.offset;
    return this.locaFormat === 0 ? [u16(d, l + gid * 2) * 2, u16(d, l + gid * 2 + 2) * 2] : [u32(d, l + gid * 4), u32(d, l + gid * 4 + 4)];
  }
  _closure() {
    const need = new Set(this.subset ? this.used.keys() : Array.from({ length: this.numGlyphs }, (_, i) => i));
    const d = this.data, g0 = this.tables.glyf.offset, queue = [...need];
    while (queue.length) {
      const gid = queue.pop();
      if (gid >= this.numGlyphs) continue;
      const [s, e] = this._glyphRange(gid);
      if (e - s < 10) continue;
      if (i16(d, g0 + s) >= 0) continue;
      let p = g0 + s + 10;
      for (;;) {
        const flags = u16(d, p), comp = u16(d, p + 2);
        if (!need.has(comp)) { need.add(comp); queue.push(comp); }
        p += 4 + (flags & 1 ? 4 : 2);
        if (flags & 8) p += 2; else if (flags & 0x40) p += 4; else if (flags & 0x80) p += 8;
        if (!(flags & 0x20)) break;
      }
    }
    return need;
  }
  /** Fichier TrueType réduit aux glyphes utilisés (mêmes numéros de glyphes). */
  _subsetFile() {
    const d = this.data, need = this._closure();
    const glyf = [], loca = new Uint8Array((this.numGlyphs + 1) * 4), lv = new DataView(loca.buffer);
    let pos = 0;
    for (let g = 0; g < this.numGlyphs; g++) {
      lv.setUint32(g * 4, pos);
      if (need.has(g)) {
        const [s, e] = this._glyphRange(g);
        if (e > s) { const chunk = d.subarray(this.tables.glyf.offset + s, this.tables.glyf.offset + e); const pad = (4 - (chunk.length % 4)) % 4; glyf.push(chunk); if (pad) glyf.push(new Uint8Array(pad)); pos += chunk.length + pad; }
      }
    }
    lv.setUint32(this.numGlyphs * 4, pos);
    const copy = (t) => d.slice(this.tables[t].offset, this.tables[t].offset + this.tables[t].length);
    const head = copy("head"); head[8] = head[9] = head[10] = head[11] = 0; head[50] = 0; head[51] = 1; // loca long
    const tables = { head, hhea: copy("hhea"), maxp: copy("maxp"), hmtx: copy("hmtx"), loca, glyf: concatBytes(glyf) };
    for (const t of ["cvt ", "fpgm", "prep"]) if (this.tables[t]) tables[t] = copy(t);
    const tags = Object.keys(tables).sort();
    const nt = tags.length, headerLen = 12 + nt * 16;
    let off = headerLen;
    const entries = [], bodies = [];
    for (const t of tags) {
      const b = tables[t], padded = (b.length + 3) & ~3;
      const body = new Uint8Array(padded); body.set(b);
      entries.push({ t, off, len: b.length, sum: tsum(body) });
      bodies.push(body); off += padded;
    }
    const out = new Uint8Array(off), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x00010000); dv.setUint16(4, nt);
    let sr = 1, es = 0; while (sr * 2 <= nt) { sr *= 2; es++; }
    dv.setUint16(6, sr * 16); dv.setUint16(8, es); dv.setUint16(10, nt * 16 - sr * 16);
    entries.forEach((e, i) => { const o = 12 + i * 16; out.set(latin1Bytes(e.t), o); dv.setUint32(o + 4, e.sum); dv.setUint32(o + 8, e.off); dv.setUint32(o + 12, e.len); });
    bodies.forEach((b, i) => out.set(b, entries[i].off));
    const adj = (0xb1b0afba - tsum(out)) >>> 0;
    const he = entries.find((e) => e.t === "head");
    dv.setUint32(he.off + 8, adj);
    return out;
  }
  embed(doc) {
    const sub = this.subset ? "PDFLAB+" : "";
    const baseName = sub + this.psName;
    const file = this.isCFF ? this.data : this._subsetFile();
    const fontFile = this.isCFF ? doc.addStream("/Subtype /OpenType", file) : doc.addStream(`/Length1 ${file.length}`, file);
    const flags = 4 | (this.italic ? 64 : 0);
    const k = 1000 / this.unitsPerEm;
    const bb = this.bbox.map((v) => Math.round(v * k)).join(" ");
    const desc = doc.add(`<< /Type /FontDescriptor /FontName ${pdfName(baseName)} /Flags ${flags} /FontBBox [${bb}] /ItalicAngle ${this.italicAngle} /Ascent ${this.ascent} /Descent ${this.descent} /CapHeight ${this.capHeight} /StemV 80 /${this.isCFF ? "FontFile3" : "FontFile2"} ${fontFile} 0 R >>`);
    const gids = [...this.used.keys()].sort((a, b) => a - b);
    const w = gids.map((g) => `${g} [${this.advance(g)}]`).join(" ");
    const cid = doc.add(`<< /Type /Font /Subtype /${this.isCFF ? "CIDFontType0" : "CIDFontType2"} /BaseFont ${pdfName(baseName)} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R ${this.isCFF ? "" : "/CIDToGIDMap /Identity "}/DW 1000 /W [${w}] >>`);
    let cm = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
    const entries = gids.filter((g) => g !== 0);
    for (let i = 0; i < entries.length; i += 100) {
      const chunk = entries.slice(i, i + 100);
      cm += `${chunk.length} beginbfchar\n`;
      for (const g of chunk) {
        const cp = this.used.get(g);
        let u = ""; if (cp > 0xffff) { const c = cp - 0x10000; u = (0xd800 + (c >> 10)).toString(16).padStart(4, "0") + (0xdc00 + (c & 1023)).toString(16).padStart(4, "0"); } else u = cp.toString(16).padStart(4, "0");
        cm += `<${g.toString(16).padStart(4, "0")}> <${u}>\n`;
      }
      cm += "endbfchar\n";
    }
    cm += "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
    const tu = doc.addStream("", latin1Bytes(cm));
    return doc.add(`<< /Type /Font /Subtype /Type0 /BaseFont ${pdfName(baseName)} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
  }
}

function i32f(d, o) { const v = u32(d, o); return ((v & 0x80000000 ? v - 0x100000000 : v) / 65536) || 0; }
function tsum(b) { let s = 0; for (let i = 0; i + 3 < b.length; i += 4) s = (s + u32(b, i)) >>> 0; return s; }

/** Raccourci : charge et enregistre une police TrueType. */
function registerTTFont(name, data, options) { const f = new TTFont(name, data, options); registerFont(f); return f; }

return { TTFont, registerTTFont };
})();

// ───── images.mjs ─────
const __m_images = (() => {
// pdfLab — images : JPEG (DCT direct), PNG (Flate + prédicteurs, canal alpha → SMask), pixels RGBA bruts.
const { PdfLabError, toBytes, concatBytes, latin1Bytes } = __m_utils;
const { inflate, deflate, crc32 } = __m_flate;
const u16 = (d, o) => (d[o] << 8) | d[o + 1];
const u32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const hex2 = (b) => Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");

/** Image prête à être incorporée. width/height en pixels ; embed(doc) renvoie le numéro d'objet (mis en cache par document). */
class PdfImage {
  constructor(width, height, build, format) { this.width = width; this.height = height; this._build = build; this.format = format; this._cache = new WeakMap(); }
  get aspect() { return this.width / this.height; }
  embed(doc) {
    if (!this._cache.has(doc)) this._cache.set(doc, this._build(doc));
    return this._cache.get(doc);
  }
}

function loadImage(source) {
  if (source instanceof PdfImage) return source;
  if (source && typeof source === "object" && source.data && source.width && source.height && !(source instanceof Uint8Array) && !(source instanceof ArrayBuffer)) return imageFromRGBA(source.width, source.height, source.data);
  const d = toBytes(source);
  if (d[0] === 0xff && d[1] === 0xd8) return parseJpeg(d);
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return parsePng(d);
  throw new PdfLabError("Format d'image non pris en charge (JPEG et PNG sont directs ; convertissez les autres via un canvas : imageFromCanvas / loadImageAsync).");
}

function parseJpeg(d) {
  let p = 2, adobe = false, info = null;
  while (p < d.length) {
    if (d[p] !== 0xff) { p++; continue; }
    const m = d[p + 1];
    if (m === 0xff) { p++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { p += 2; continue; }
    const len = u16(d, p + 2);
    if (m === 0xee && len >= 12 && String.fromCharCode(d[p + 4], d[p + 5], d[p + 6], d[p + 7], d[p + 8]) === "Adobe") adobe = true;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (m !== 0xc0 && m !== 0xc1 && m !== 0xc2) throw new PdfLabError("JPEG non pris en charge (mode sans perte ou arithmétique).");
      info = { bpc: d[p + 4], height: u16(d, p + 5), width: u16(d, p + 7), comps: d[p + 9] };
      break;
    }
    p += 2 + len;
  }
  if (!info) throw new PdfLabError("JPEG invalide (SOF introuvable).");
  const cs = info.comps === 1 ? "/DeviceGray" : info.comps === 4 ? "/DeviceCMYK" : "/DeviceRGB";
  const decode = info.comps === 4 && adobe ? " /Decode [1 0 1 0 1 0 1 0]" : "";
  return new PdfImage(info.width, info.height, (doc) =>
    doc.addStream(`/Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${cs} /BitsPerComponent ${info.bpc} /Filter /DCTDecode${decode}`, d, { raw: true }), "jpeg");
}

function paeth(a, b, c) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }

function unfilter(raw, w, h, bpp, bpr) {
  const out = new Uint8Array(h * bpr);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (bpr + 1)], si = y * (bpr + 1) + 1, di = y * bpr;
    for (let x = 0; x < bpr; x++) {
      const v = raw[si + x];
      const a = x >= bpp ? out[di + x - bpp] : 0, b = y ? out[di - bpr + x] : 0, c = x >= bpp && y ? out[di - bpr + x - bpp] : 0;
      out[di + x] = f === 0 ? v : f === 1 ? (v + a) & 255 : f === 2 ? (v + b) & 255 : f === 3 ? (v + ((a + b) >> 1)) & 255 : (v + paeth(a, b, c)) & 255;
    }
  }
  return out;
}

const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]; // x0,y0,dx,dy
/** Reconstitue les pixels (sans octet de filtre) d'un PNG Adam7 décompressé. */
function deinterlace(raw, w, h, bitsPP) {
  const bpp = Math.max(1, bitsPP >> 3), bprFull = Math.ceil((w * bitsPP) / 8), out = new Uint8Array(h * bprFull);
  let pos = 0;
  for (const [x0, y0, dx, dy] of ADAM7) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const bpr = Math.ceil((pw * bitsPP) / 8), pass = unfilter(raw.subarray(pos, pos + ph * (bpr + 1)), pw, ph, bpp, bpr); pos += ph * (bpr + 1);
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const X = x0 + i * dx, Y = y0 + j * dy;
      if (bitsPP >= 8) { const n = bitsPP >> 3; for (let k = 0; k < n; k++) out[Y * bprFull + X * n + k] = pass[j * bpr + i * n + k]; }
      else { const sb = i * bitsPP, v = (pass[j * bpr + (sb >> 3)] >> (8 - bitsPP - (sb & 7))) & ((1 << bitsPP) - 1), db = X * bitsPP; out[Y * bprFull + (db >> 3)] |= v << (8 - bitsPP - (db & 7)); }
    }
  }
  return out;
}

function parsePng(d) {
  let p = 8, ihdr = null, plte = null, trns = null; const idat = [];
  while (p + 8 <= d.length) {
    const len = u32(d, p), type = String.fromCharCode(d[p + 4], d[p + 5], d[p + 6], d[p + 7]), body = d.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") ihdr = { w: u32(body, 0), h: u32(body, 4), depth: body[8], ct: body[9], interlace: body[12] };
    else if (type === "PLTE") plte = body;
    else if (type === "tRNS") trns = body;
    else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  if (!ihdr) throw new PdfLabError("PNG invalide.");
  const { w, h, depth, ct } = ihdr;
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  if (!channels) throw new PdfLabError("Type de couleur PNG inconnu.");
  let z = concatBytes(idat), deint = null;
  if (ihdr.interlace) { // Adam7 : on reconstitue l'image complète, puis on la ré-encode sans entrelacement (filtre 0)
    const bitsPP0 = channels * depth;
    deint = deinterlace(inflate(z), w, h, bitsPP0);
    const bpr0 = Math.ceil((w * bitsPP0) / 8), rows = new Uint8Array(h * (bpr0 + 1));
    for (let y = 0; y < h; y++) rows.set(deint.subarray(y * bpr0, (y + 1) * bpr0), y * (bpr0 + 1) + 1);
    z = deflate(rows);
  }
  const hasAlpha = ct === 4 || ct === 6;
  const paletteAlpha = ct === 3 && trns && trns.some((v) => v !== 255);

  if (!hasAlpha && !paletteAlpha) {
    const cs = ct === 0 ? "/DeviceGray" : ct === 2 ? "/DeviceRGB" : `[/Indexed /DeviceRGB ${plte.length / 3 - 1} <${hex2(plte)}>]`;
    let mask = "";
    if (trns && ct === 0) mask = ` /Mask [${u16(trns, 0)} ${u16(trns, 0)}]`;
    if (trns && ct === 2) mask = ` /Mask [${u16(trns, 0)} ${u16(trns, 0)} ${u16(trns, 2)} ${u16(trns, 2)} ${u16(trns, 4)} ${u16(trns, 4)}]`;
    return new PdfImage(w, h, (doc) =>
      doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${cs} /BitsPerComponent ${depth}${mask} /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${channels} /BitsPerComponent ${depth} /Columns ${w} >>`, z, { raw: true }), "png");
  }

  // Avec transparence : décompresser, séparer couleur et alpha.
  const bitsPP = channels * depth, bpp = Math.max(1, bitsPP >> 3), bpr = Math.ceil((w * bitsPP) / 8);
  const px = deint || unfilter(inflate(z), w, h, bpp, bpr);
  const sample = (row, idx) => { // lit l'échantillon idx (profondeur ≤ 8 ou 16 → octet fort)
    if (depth === 8) return px[row * bpr + idx];
    if (depth === 16) return px[row * bpr + idx * 2];
    const bit = idx * depth, byte = px[row * bpr + (bit >> 3)];
    return (byte >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  let color, alpha, cs, comps;
  if (ct === 3) {
    comps = 1; cs = `[/Indexed /DeviceRGB ${plte.length / 3 - 1} <${hex2(plte)}>]`;
    color = new Uint8Array(w * h); alpha = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = sample(y, x); color[y * w + x] = i; alpha[y * w + x] = i < trns.length ? trns[i] : 255; }
  } else {
    comps = ct === 4 ? 1 : 3; cs = comps === 1 ? "/DeviceGray" : "/DeviceRGB";
    color = new Uint8Array(w * h * comps); alpha = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (let c = 0; c < comps; c++) color[(y * w + x) * comps + c] = sample(y, x * channels + c);
      alpha[y * w + x] = sample(y, x * channels + comps);
    }
  }
  return new PdfImage(w, h, (doc) => {
    const sm = doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8`, alpha);
    return doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${cs} /BitsPerComponent 8 /SMask ${sm} 0 R`, color);
  }, "png-alpha");
}

/** Image à partir de pixels RGBA (ex. ImageData d'un canvas) : 4 octets par pixel. */
function imageFromRGBA(width, height, rgba) {
  const src = rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray ? rgba : toBytes(rgba);
  if (src.length < width * height * 4) throw new PdfLabError("Pixels RGBA insuffisants.");
  const rgb = new Uint8Array(width * height * 3), a = new Uint8Array(width * height);
  let opaque = true;
  for (let i = 0, j = 0, k = 0; i < width * height; i++, j += 4, k += 3) {
    const al = src[j + 3];
    if (al !== 255) opaque = false;
    if (al === 0) { rgb[k] = rgb[k + 1] = rgb[k + 2] = 255; } else { rgb[k] = src[j]; rgb[k + 1] = src[j + 1]; rgb[k + 2] = src[j + 2]; }
    a[i] = al;
  }
  return new PdfImage(width, height, (doc) => {
    const sm = opaque ? "" : ` /SMask ${doc.addStream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8`, a)} 0 R`;
    return doc.addStream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8${sm}`, rgb);
  }, "rgba");
}

/** Écrit un PNG RGBA (utile pour les tests et les aperçus) à partir de pixels bruts. */
function encodePng(width, height, rgba) {
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1); }
  const z = deflate(raw, 6);
  const chunk = (type, body) => {
    const out = new Uint8Array(12 + body.length), dv = new DataView(out.buffer);
    dv.setUint32(0, body.length); out.set(latin1Bytes(type), 4); out.set(body, 8);
    dv.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), hv = new DataView(ihdr.buffer);
  hv.setUint32(0, width); hv.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 6;
  return concatBytes([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))]);
}

return { PdfImage, loadImage, imageFromRGBA, encodePng };
})();

// ───── browser.mjs ─────
const __m_browser = (() => {
// pdfLab — sorties navigateur : aperçu (Blob / URL), téléchargement, impression, nouvel onglet. Sans effet de bord au chargement.
const { base64Encode, PdfLabError } = __m_utils;
const { imageFromRGBA } = __m_images;
function pdfToBlob(bytes) { return new Blob([bytes], { type: "application/pdf" }); }
function pdfToDataUri(bytes) { return "data:application/pdf;base64," + base64Encode(bytes); }
/** URL d'objet pour un <iframe>, <embed> ou <a>. Penser à URL.revokeObjectURL(url) ensuite. */
function pdfToObjectUrl(bytes) { return URL.createObjectURL(pdfToBlob(bytes)); }

const safeName = (name) => { const n = String(name || "document.pdf").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").trim() || "document.pdf"; return /\.pdf$/i.test(n) ? n : n + ".pdf"; };

/** Télécharge le PDF (« Enregistrer sous »). */
function downloadPdf(bytes, filename = "document.pdf") {
  if (typeof document === "undefined") throw new PdfLabError("download() nécessite un navigateur ; en Node utilisez saveFile().");
  const url = pdfToObjectUrl(bytes), a = document.createElement("a");
  a.href = url; a.download = safeName(filename); a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  return safeName(filename);
}

/** Ouvre le PDF dans un nouvel onglet. */
function openPdf(bytes) {
  if (typeof window === "undefined") throw new PdfLabError("open() nécessite un navigateur.");
  const url = pdfToObjectUrl(bytes);
  const w = window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

/**
 * Imprime le PDF : l'insère dans un iframe caché puis appelle print() (la boîte d'impression du navigateur s'ouvre).
 * Si le navigateur ne sait pas afficher les PDF dans un iframe (certains mobiles), le PDF s'ouvre dans un onglet.
 */
function printPdf(bytes) {
  if (typeof document === "undefined") throw new PdfLabError("print() nécessite un navigateur.");
  return new Promise((resolve) => {
    const url = pdfToObjectUrl(bytes), frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    frame.setAttribute("aria-hidden", "true");
    let done = false;
    const cleanup = () => setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
    const fire = () => {
      if (done) return; done = true;
      try { frame.contentWindow.focus(); frame.contentWindow.print(); resolve(true); }
      catch { window.open(url, "_blank"); resolve(false); }
      cleanup();
    };
    frame.onload = () => setTimeout(fire, 350);
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(fire, 4000);
  });
}

/** Rasterise une image (WebP, GIF, SVG, JPEG, PNG…) via un <canvas> et renvoie une PdfImage. Navigateur uniquement. */
async function loadImageAsync(src) {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src instanceof Blob ? src : pdfToBlob(src);
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  return imageFromRGBA(c.width, c.height, data.data);
}

return { safeName, pdfToBlob, pdfToDataUri, pdfToObjectUrl, downloadPdf, openPdf, printPdf, loadImageAsync };
})();

// ───── encrypt.mjs ─────
const __m_encrypt = (() => {
// pdfLab — chiffrement PDF : gestionnaire standard V4/R4, AES-128 (CBC), mots de passe utilisateur/propriétaire et permissions.
const { latin1Bytes, concatBytes } = __m_utils;
// ---- MD5 ----
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
function md5(input) {
  const msg = input instanceof Uint8Array ? input : latin1Bytes(String(input)), n = msg.length, padLen = ((n + 8) >> 6 << 6) + 64, buf = new Uint8Array(padLen);
  buf.set(msg); buf[n] = 0x80; const dv = new DataView(buf.buffer); dv.setUint32(padLen - 8, (n * 8) >>> 0, true); dv.setUint32(padLen - 4, Math.floor(n / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < padLen; o += 64) {
    const M = Array.from({ length: 16 }, (_, i) => dv.getUint32(o + i * 4, true)); let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g; const r = i >> 4;
      if (r === 0) { F = (B & C) | (~B & D); g = i; } else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; } else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      F = (F + A + K[i] + M[g]) >>> 0; A = D; D = C; C = B; const s = S[(r << 2) | (i & 3)]; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), ov = new DataView(out.buffer); [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v, true)); return out;
}

// ---- RC4 (uniquement pour calculer O et U) ----
function rc4(key, data) {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i); let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  const out = new Uint8Array(data.length); let a = 0, b = 0;
  for (let k = 0; k < data.length; k++) { a = (a + 1) & 255; b = (b + s[a]) & 255; [s[a], s[b]] = [s[b], s[a]]; out[k] = data[k] ^ s[(s[a] + s[b]) & 255]; }
  return out;
}

// ---- AES-128 CBC (chiffrement seul) ----
const SBOX = new Uint8Array(256), RCON = [1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
(() => { let p = 1, q = 1; do { p = p ^ ((p << 1) & 255) ^ (p & 128 ? 27 : 0); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const x = q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4)); SBOX[p] = (x ^ 99) & 255; } while (p !== 1); SBOX[0] = 99; })();
const xt = (x) => ((x << 1) ^ (x & 128 ? 27 : 0)) & 255;
function expandKey(key) {
  const w = new Uint8Array(176); w.set(key);
  for (let i = 16, r = 0; i < 176; i += 4) { let t = w.slice(i - 4, i); if (i % 16 === 0) t = Uint8Array.from([SBOX[t[1]] ^ RCON[r++], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]); for (let k = 0; k < 4; k++) w[i + k] = w[i - 16 + k] ^ t[k]; }
  return w;
}
function encryptBlock(w, st) {
  for (let i = 0; i < 16; i++) st[i] ^= w[i];
  for (let round = 1; round <= 10; round++) {
    const t = new Uint8Array(16); for (let i = 0; i < 16; i++) t[i] = SBOX[st[i]];
    const s = new Uint8Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) s[c * 4 + r] = t[((c + r) % 4) * 4 + r];
    if (round < 10) for (let c = 0; c < 4; c++) { const a = s.subarray(c * 4, c * 4 + 4), x = a[0] ^ a[1] ^ a[2] ^ a[3], a0 = a[0]; a[0] ^= x ^ xt(a[0] ^ a[1]); a[1] ^= x ^ xt(a[1] ^ a[2]); a[2] ^= x ^ xt(a[2] ^ a[3]); a[3] ^= x ^ xt(a[3] ^ a0); }
    for (let i = 0; i < 16; i++) st[i] = s[i] ^ w[round * 16 + i];
  }
}
function aes128cbc(key, iv, data) {
  const w = expandKey(key), pad = 16 - (data.length % 16), plain = new Uint8Array(data.length + pad); plain.set(data); plain.fill(pad, data.length);
  const out = new Uint8Array(16 + plain.length); out.set(iv); let prev = iv;
  for (let o = 0; o < plain.length; o += 16) { const blk = new Uint8Array(16); for (let i = 0; i < 16; i++) blk[i] = plain[o + i] ^ prev[i]; encryptBlock(w, blk); out.set(blk, 16 + o); prev = blk; }
  return out;
}

const PAD = Uint8Array.from([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const padPw = (pw) => { const b = new TextEncoder().encode(String(pw ?? "")).slice(0, 32), o = new Uint8Array(32); o.set(b); o.set(PAD.subarray(0, 32 - b.length), b.length); return o; };
const hex = (u8) => Array.from(u8, (v) => v.toString(16).padStart(2, "0")).join("");
const rc4Rounds = (key, data) => { let r = rc4(key, data); for (let i = 1; i <= 19; i++) r = rc4(key.map((b) => b ^ i), r); return r; };
const randomBytes = (n) => { const b = new Uint8Array(n); if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b); else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256); return b; };

const PERMISSIONS = { print: 4 | 2048, modify: 8, copy: 16, annotate: 32, forms: 256, accessibility: 512, assemble: 1024 };

class Encryption {
  /** new Encryption({ userPassword: "", ownerPassword: "secret", permissions: { print: true, copy: false, modify: false }, id: Uint8Array(16) }) — permissions non citées : autorisées. */
  constructor({ userPassword = "", ownerPassword, permissions = {}, id } = {}) {
    this.id = id || randomBytes(16); let p = 0xfffff0c0 >>> 0;
    for (const [k, bit] of Object.entries(PERMISSIONS)) if (permissions[k] !== false) p |= bit;
    this.P = p | 0;
    const owner = ownerPassword === undefined || ownerPassword === "" ? hex(randomBytes(8)) : ownerPassword;
    let h = md5(padPw(owner)); for (let i = 0; i < 50; i++) h = md5(h);
    this.O = rc4Rounds(h.slice(0, 16), padPw(userPassword));
    const pb = new Uint8Array(4); new DataView(pb.buffer).setInt32(0, this.P, true);
    let k = md5(concatBytes([padPw(userPassword), this.O, pb, this.id])); for (let i = 0; i < 50; i++) k = md5(k.slice(0, 16));
    this.key = k.slice(0, 16);
    this.U = concatBytes([rc4Rounds(this.key, md5(concatBytes([PAD, this.id]))), new Uint8Array(16)]);
  }
  objectKey(n) { return md5(concatBytes([this.key, Uint8Array.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, 0, 0]), latin1Bytes("sAlT")])); }
  encryptBytes(n, data) { return aes128cbc(this.objectKey(n), randomBytes(16), data); }
  /** Chiffre toutes les chaînes littérales (…) et hexadécimales <…> d'un dictionnaire PDF sérialisé en texte. */
  encryptStrings(n, text) {
    let out = "", i = 0; const L = text.length;
    while (i < L) {
      const c = text[i];
      if (c === "(") {
        let depth = 1, j = i + 1, bytes = [];
        while (j < L && depth) {
          const d = text[j];
          if (d === "\\") { const e = text[j + 1]; j += 2; if (e === "n") bytes.push(10); else if (e === "r") bytes.push(13); else if (e === "t") bytes.push(9); else if (e === "b") bytes.push(8); else if (e === "f") bytes.push(12); else if (/[0-7]/.test(e)) { let o = e; while (o.length < 3 && /[0-7]/.test(text[j] || "")) o += text[j++]; bytes.push(parseInt(o, 8) & 255); } else if (e === "\n") { /* continuation */ } else bytes.push(e.charCodeAt(0) & 255); continue; }
          if (d === "(") depth++; else if (d === ")") { depth--; if (!depth) { j++; break; } }
          bytes.push(d.charCodeAt(0) & 255); j++;
        }
        out += "<" + hex(this.encryptBytes(n, Uint8Array.from(bytes))) + ">"; i = j;
      } else if (c === "<" && text[i + 1] !== "<") {
        const j = text.indexOf(">", i), h = text.slice(i + 1, j).replace(/\s/g, ""), b = new Uint8Array(Math.ceil(h.length / 2));
        for (let k = 0; k < b.length; k++) b[k] = parseInt((h.substr(k * 2, 2) + "0").slice(0, 2), 16);
        out += "<" + hex(this.encryptBytes(n, b)) + ">"; i = j + 1;
      } else if (c === "<") { out += "<<"; i += 2; } else { out += c; i++; }
    }
    return out;
  }
  dictionary() {
    return `<< /Filter /Standard /V 4 /R 4 /Length 128 /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV2 /Length 16 >> >> /StmF /StdCF /StrF /StdCF /O <${hex(this.O)}> /U <${hex(this.U)}> /P ${this.P} >>`;
  }
  idHex() { return hex(this.id).toUpperCase(); }
}

return { md5, rc4, aes128cbc, PERMISSIONS, Encryption };
})();

// ───── canvas.mjs ─────
const __m_canvas = (() => {
// pdfLab — Canvas (équivalent de reportlab.pdfgen.canvas.Canvas) : dessin page par page, repère PDF (origine en bas à gauche).
const { PdfLabError, fmt, latin1Bytes, toRad, isNum } = __m_utils;
const { Color, CMYKColor, toColor, colors } = __m_colors;
const { A4, resolvePageSize } = __m_units;
const { getFont, fontVariant, getRegisteredFontNames } = __m_fonts;
const { Encryption } = __m_encrypt;
const { PDFDoc, pdfName, pdfTextString, pdfDate } = __m_pdfcore;
const { loadImage } = __m_images;
const { downloadPdf, printPdf, openPdf, pdfToBlob, pdfToDataUri } = __m_browser;
const { base64Encode } = __m_utils;
const FILL_NON_ZERO = 0;
const FILL_EVEN_ODD = 1;
const PRODUCER = "pdfLab 1.0 (compatible ReportLab) — BERKIOS";

function bezierArcPoints(x1, y1, x2, y2, startAng = 0, extent = 90) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
  const n = Math.max(1, Math.ceil(Math.abs(extent) / 90)), frag = extent / n;
  const segs = [];
  for (let i = 0; i < n; i++) {
    const t0 = toRad(startAng + i * frag), t1 = toRad(startAng + (i + 1) * frag), k = (4 / 3) * Math.tan((t1 - t0) / 4);
    segs.push([
      cx + rx * Math.cos(t0), cy + ry * Math.sin(t0),
      cx + rx * (Math.cos(t0) - k * Math.sin(t0)), cy + ry * (Math.sin(t0) + k * Math.cos(t0)),
      cx + rx * (Math.cos(t1) + k * Math.sin(t1)), cy + ry * (Math.sin(t1) - k * Math.cos(t1)),
      cx + rx * Math.cos(t1), cy + ry * Math.sin(t1),
    ]);
  }
  return segs;
}

const KAPPA = 0.5522847498307936;

/** Chemin vectoriel réutilisable (canvas.beginPath()). */
class PDFPathObject {
  constructor() { this.code = []; this._started = false; this._x = 0; this._y = 0; }
  moveTo(x, y) { this.code.push(`${fmt(x)} ${fmt(y)} m`); this._started = true; this._x = x; this._y = y; return this; }
  lineTo(x, y) { if (!this._started) return this.moveTo(x, y); this.code.push(`${fmt(x)} ${fmt(y)} l`); this._x = x; this._y = y; return this; }
  curveTo(x1, y1, x2, y2, x3, y3) { this.code.push(`${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} c`); this._x = x3; this._y = y3; this._started = true; return this; }
  close() { this.code.push("h"); return this; }
  rect(x, y, w, h) { this.code.push(`${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re`); this._started = true; return this; }
  arc(x1, y1, x2, y2, startAng = 0, extent = 90) { return this._arc(x1, y1, x2, y2, startAng, extent, false); }
  arcTo(x1, y1, x2, y2, startAng = 0, extent = 90) { return this._arc(x1, y1, x2, y2, startAng, extent, true); }
  _arc(x1, y1, x2, y2, startAng, extent, connect) {
    const segs = bezierArcPoints(x1, y1, x2, y2, startAng, extent);
    if (connect && this._started) this.lineTo(segs[0][0], segs[0][1]); else this.moveTo(segs[0][0], segs[0][1]);
    for (const s of segs) this.curveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
    return this;
  }
  ellipse(x, y, width, height) { return this._ellipse(x, y, x + width, y + height); }
  _ellipse(x1, y1, x2, y2) {
    const segs = bezierArcPoints(x1, y1, x2, y2, 0, 360);
    this.moveTo(segs[0][0], segs[0][1]);
    for (const s of segs) this.curveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
    return this.close();
  }
  circle(xc, yc, r) { return this._ellipse(xc - r, yc - r, xc + r, yc + r); }
  roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    const k = r * (1 - KAPPA), x2 = x + w, y2 = y + h;
    this.moveTo(x + r, y).lineTo(x2 - r, y).curveTo(x2 - k, y, x2, y + k, x2, y + r).lineTo(x2, y2 - r)
      .curveTo(x2, y2 - k, x2 - k, y2, x2 - r, y2).lineTo(x + r, y2).curveTo(x + k, y2, x, y2 - k, x, y2 - r)
      .lineTo(x, y + r).curveTo(x, y + k, x + k, y, x + r, y);
    return this.close();
  }
  getCode() { return this.code.join("\n"); }
}

/** Objet texte (canvas.beginText()) : plusieurs lignes avec police, interligne et espacement communs. */
class PDFTextObject {
  constructor(canvas, x = 0, y = 0) {
    this._canvas = canvas; this._code = ["BT"]; this._fontname = canvas._fontname; this._fontsize = canvas._fontsize; this._leading = canvas._leading;
    this._x0 = x; this._y0 = y; this._x = x; this._y = y;
    this._code.push(`1 0 0 1 ${fmt(x)} ${fmt(y)} Tm`);
    this._code.push(`${canvas._fontKey(this._fontname)} ${fmt(this._fontsize)} Tf ${fmt(this._leading)} TL`);
    this._font = getFont(this._fontname);
  }
  setTextOrigin(x, y) { this._x0 = this._x = x; this._y0 = this._y = y; this._code.push(`1 0 0 1 ${fmt(x)} ${fmt(y)} Tm`); return this; }
  setTextTransform(a, b, c, d, e, f) { this._x0 = this._x = e; this._y0 = this._y = f; this._code.push(`${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)} ${fmt(e)} ${fmt(f)} Tm`); return this; }
  getCursor() { return [this._x, this._y]; }
  getStartOfLine() { return [this._x0, this._y0]; }
  getX() { return this._x; }
  getY() { return this._y; }
  /** Démarre une ligne décalée de (dx, dy) par rapport au début de la ligne courante (dy > 0 = vers le bas, comme ReportLab). */
  moveCursor(dx, dy) { this._x = this._x0 = this._x0 + dx; this._y = this._y0 = this._y0 - dy; this._code.push(`${fmt(dx)} ${fmt(-dy)} Td`); return this; }
  setFont(name, size, leading = null) {
    this._font = getFont(name); this._fontname = name; this._fontsize = size; this._leading = leading ?? size * 1.2;
    this._code.push(`${this._canvas._fontKey(name)} ${fmt(size)} Tf ${fmt(this._leading)} TL`); return this;
  }
  setLeading(l) { this._leading = l; this._code.push(`${fmt(l)} TL`); return this; }
  setCharSpace(v) { this._code.push(`${fmt(v)} Tc`); return this; }
  setWordSpace(v) { this._code.push(`${fmt(v)} Tw`); return this; }
  setHorizScale(percent) { this._code.push(`${fmt(percent)} Tz`); return this; }
  setTextRenderMode(m) { this._code.push(`${m} Tr`); return this; }
  setRise(r) { this._code.push(`${fmt(r)} Ts`); return this; }
  setFillColor(c) { this._code.push(this._canvas._colorOp(toColor(c), false)); return this; }
  setStrokeColor(c) { this._code.push(this._canvas._colorOp(toColor(c), true)); return this; }
  setFillColorRGB(r, g, b) { return this.setFillColor(new Color(r, g, b)); }
  setFillGray(g) { return this.setFillColor(new Color(g, g, g)); }
  /** Écrit du texte sans changer de ligne. */
  textOut(text) { this._code.push(`${this._font.textToPdf(text)} Tj`); this._x += this._font.stringWidth(text, this._fontsize); return this; }
  /** Écrit une ligne puis passe à la suivante. */
  textLine(text = "") { this._code.push(`${this._font.textToPdf(text)} Tj T*`); this._x = this._x0; this._y -= this._leading; return this; }
  /** Plusieurs lignes (texte avec \n ou tableau). */
  textLines(lines, trim = true) {
    const arr = Array.isArray(lines) ? lines : String(lines).split(/\r\n|\r|\n/);
    for (const l of arr) this.textLine(trim ? l.replace(/\s+$/, "") : l);
    return this;
  }
  getCode() { return this._code.join("\n") + "\nET"; }
}

class Canvas {
  /**
   * new Canvas("fichier.pdf", { pagesize: A4, pageCompression: true, invariant: false, title, author… })
   * Le nom de fichier sert au téléchargement ; save() renvoie toujours les octets (Uint8Array).
   */
  constructor(filename = "document.pdf", options = {}) {
    if (filename && typeof filename === "object") { options = filename; filename = options.filename || "document.pdf"; }
    this.filename = filename;
    this._pagesize = resolvePageSize(options.pagesize || A4);
    this._pageCompression = options.pageCompression ?? options.compress ?? true;
    this._invariant = !!options.invariant;
    this._doc = new PDFDoc({ compress: this._pageCompression, encryption: options.encrypt ? (options.encrypt instanceof Encryption ? options.encrypt : new Encryption({ ...options.encrypt, id: options.invariant ? Uint8Array.from({ length: 16 }, (_, i) => i * 17) : undefined })) : null });
    this._pages = []; this._code = []; this._annots = []; this._fieldNames = new Set(); this._rotation = 0;
    this._fontKeys = new Map(); this._imageKeys = new Map(); this._gsKeys = new Map(); this._fontsUsed = new Map();
    this._dests = new Map(); this._outline = []; this._viewerPrefs = {}; this._pageMode = null;
    this._info = { Producer: PRODUCER, Creator: options.creator || "pdfLab", Title: options.title || "", Author: options.author || "", Subject: options.subject || "", Keywords: "" };
    this._pageNumber = 1; this._ctm = [1, 0, 0, 1, 0, 0]; this._stack = []; this._saved = false;
    this._fontname = options.initialFontName || "Helvetica"; this._fontsize = options.initialFontSize || 12; this._leading = options.initialLeading || this._fontsize * 1.2;
    this._fill = colors.black; this._stroke = colors.black; this._fillAlpha = 1; this._strokeAlpha = 1;
    this._lineWidth = 1; this._lineCap = 0; this._lineJoin = 0; this._dash = null; this._miter = 10;
    this._started = false; this._pageHasContent = false;
    getFont(this._fontname);
  }

  // ———— ressources ————
  _fontKey(name) {
    getFont(name);
    if (!this._fontKeys.has(name)) this._fontKeys.set(name, "F" + (this._fontKeys.size + 1));
    return "/" + this._fontKeys.get(name);
  }
  _emit(line) { this._code.push(line); this._pageHasContent = true; }
  _colorOp(c, stroke) {
    if (c instanceof CMYKColor) return `${fmt(c.cyan)} ${fmt(c.magenta)} ${fmt(c.yellow)} ${fmt(c.black)} ${stroke ? "K" : "k"}`;
    if (c.red === c.green && c.green === c.blue) return `${fmt(c.red)} ${stroke ? "G" : "g"}`;
    return `${fmt(c.red)} ${fmt(c.green)} ${fmt(c.blue)} ${stroke ? "RG" : "rg"}`;
  }
  _gsOp(fa, sa) {
    const key = `${fmt(fa)}_${fmt(sa)}`;
    if (!this._gsKeys.has(key)) this._gsKeys.set(key, { name: "GS" + (this._gsKeys.size + 1), fa, sa });
    return `/${this._gsKeys.get(key).name} gs`;
  }
  _applyAlpha() { this._emit(this._gsOp(this._fillAlpha, this._strokeAlpha)); }

  // ———— état graphique ————
  saveState() {
    this._stack.push({ ctm: this._ctm.slice(), fill: this._fill, stroke: this._stroke, fa: this._fillAlpha, sa: this._strokeAlpha, lw: this._lineWidth, lc: this._lineCap, lj: this._lineJoin, dash: this._dash, fn: this._fontname, fs: this._fontsize, ld: this._leading });
    this._emit("q"); return this;
  }
  restoreState() {
    const s = this._stack.pop();
    if (!s) throw new PdfLabError("restoreState() sans saveState() correspondant.");
    this._ctm = s.ctm; this._fill = s.fill; this._stroke = s.stroke; this._fillAlpha = s.fa; this._strokeAlpha = s.sa; this._lineWidth = s.lw; this._lineCap = s.lc; this._lineJoin = s.lj; this._dash = s.dash; this._fontname = s.fn; this._fontsize = s.fs; this._leading = s.ld;
    this._emit("Q"); return this;
  }
  setFont(name, size, leading = null) {
    getFont(name); this._fontname = name; this._fontsize = size; this._leading = leading ?? size * 1.2; return this;
  }
  setFontSize(size, leading = null) { this._fontsize = size; this._leading = leading ?? size * 1.2; return this; }
  /** Applique le gras/italique à la police courante (si la famille le permet). */
  setFontStyle(bold, italic) { this._fontname = fontVariant(this._fontname, bold, italic); return this; }
  getAvailableFonts() { return getRegisteredFontNames(); }
  setFillColor(c, alpha) {
    const col = toColor(c); this._fill = col; this._emit(this._colorOp(col, false));
    const a = alpha ?? col.alpha;
    if (a !== undefined && a !== this._fillAlpha) { this._fillAlpha = a; this._applyAlpha(); }
    return this;
  }
  setStrokeColor(c, alpha) {
    const col = toColor(c); this._stroke = col; this._emit(this._colorOp(col, true));
    const a = alpha ?? col.alpha;
    if (a !== undefined && a !== this._strokeAlpha) { this._strokeAlpha = a; this._applyAlpha(); }
    return this;
  }
  setFillColorRGB(r, g, b, alpha) { return this.setFillColor(new Color(r, g, b), alpha); }
  setStrokeColorRGB(r, g, b, alpha) { return this.setStrokeColor(new Color(r, g, b), alpha); }
  setFillColorCMYK(c, m, y, k, alpha) { return this.setFillColor(new CMYKColor(c, m, y, k), alpha); }
  setStrokeColorCMYK(c, m, y, k, alpha) { return this.setStrokeColor(new CMYKColor(c, m, y, k), alpha); }
  setFillGray(g, alpha) { return this.setFillColor(new Color(g, g, g), alpha); }
  setStrokeGray(g, alpha) { return this.setStrokeColor(new Color(g, g, g), alpha); }
  setFillAlpha(a) { this._fillAlpha = a; this._applyAlpha(); return this; }
  setStrokeAlpha(a) { this._strokeAlpha = a; this._applyAlpha(); return this; }
  setLineWidth(w) { this._lineWidth = w; this._emit(`${fmt(w)} w`); return this; }
  setLineCap(v) { this._lineCap = v; this._emit(`${v} J`); return this; }
  setLineJoin(v) { this._lineJoin = v; this._emit(`${v} j`); return this; }
  setMiterLimit(v) { this._miter = v; this._emit(`${fmt(v)} M`); return this; }
  /** setDash(3, 2) · setDash([6, 3], 0) · setDash([]) = trait plein. */
  setDash(array = [], phase = 0) {
    let arr = array;
    if (isNum(array)) arr = isNum(phase) && arguments.length > 1 ? [array, phase] : [array, array];
    const ph = Array.isArray(array) ? phase : 0;
    this._dash = arr.length ? arr : null;
    this._emit(`[${arr.map(fmt).join(" ")}] ${fmt(ph)} d`); return this;
  }
  setFillOverprint() { return this; }

  // ———— transformations ————
  transform(a, b, c, d, e, f) {
    const m = this._ctm;
    this._ctm = [a * m[0] + b * m[2], a * m[1] + b * m[3], c * m[0] + d * m[2], c * m[1] + d * m[3], e * m[0] + f * m[2] + m[4], e * m[1] + f * m[3] + m[5]];
    this._emit(`${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)} ${fmt(e)} ${fmt(f)} cm`); return this;
  }
  translate(dx, dy) { return this.transform(1, 0, 0, 1, dx, dy); }
  scale(x, y = x) { return this.transform(x, 0, 0, y, 0, 0); }
  /** Rotation en degrés, sens trigonométrique. */
  rotate(theta) { const c = Math.cos(toRad(theta)), s = Math.sin(toRad(theta)); return this.transform(c, s, -s, c, 0, 0); }
  skew(alpha, beta) { return this.transform(1, Math.tan(toRad(alpha)), Math.tan(toRad(beta)), 1, 0, 0); }
  _abs(x, y) { const m = this._ctm; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

  // ———— formes ————
  _paint(stroke = 1, fill = 0, mode = FILL_NON_ZERO, close = false) {
    const eo = mode === FILL_EVEN_ODD ? "*" : "";
    let op;
    if (stroke && fill) op = close ? `b${eo}` : `B${eo}`;
    else if (stroke) op = close ? "s" : "S";
    else if (fill) op = `f${eo}`;
    else op = "n";
    this._emit(op);
  }
  line(x1, y1, x2, y2) { this._emit(`${fmt(x1)} ${fmt(y1)} m ${fmt(x2)} ${fmt(y2)} l S`); return this; }
  lines(list) { for (const l of list) this.line(l[0], l[1], l[2], l[3]); return this; }
  rect(x, y, width, height, stroke = 1, fill = 0) { this._emit(`${fmt(x)} ${fmt(y)} ${fmt(width)} ${fmt(height)} re`); this._paint(stroke, fill); return this; }
  roundRect(x, y, width, height, radius, stroke = 1, fill = 0) { const p = new PDFPathObject().roundRect(x, y, width, height, radius); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  circle(xc, yc, r, stroke = 1, fill = 0) { const p = new PDFPathObject().circle(xc, yc, r); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  ellipse(x1, y1, x2, y2, stroke = 1, fill = 0) { const p = new PDFPathObject()._ellipse(x1, y1, x2, y2); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  arc(x1, y1, x2, y2, startAng = 0, extent = 90) { const p = new PDFPathObject().arc(x1, y1, x2, y2, startAng, extent); this._emit(p.getCode()); this._paint(1, 0); return this; }
  wedge(x1, y1, x2, y2, startAng, extent, stroke = 1, fill = 0) {
    const p = new PDFPathObject(); const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    p.moveTo(cx, cy); p.arcTo(x1, y1, x2, y2, startAng, extent); p.close();
    this._emit(p.getCode()); this._paint(stroke, fill); return this;
  }
  bezier(x1, y1, x2, y2, x3, y3, x4, y4) { this._emit(`${fmt(x1)} ${fmt(y1)} m ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} ${fmt(x4)} ${fmt(y4)} c S`); return this; }
  grid(xlist, ylist) {
    const y0 = ylist[0], y1 = ylist[ylist.length - 1], x0 = xlist[0], x1 = xlist[xlist.length - 1];
    for (const x of xlist) this.line(x, y0, x, y1);
    for (const y of ylist) this.line(x0, y, x1, y);
    return this;
  }
  beginPath() { return new PDFPathObject(); }
  drawPath(path, stroke = 1, fill = 0, fillMode = FILL_NON_ZERO) { this._emit(path.getCode()); this._paint(stroke, fill, fillMode); return this; }
  clipPath(path, stroke = 1, fill = 0, fillMode = FILL_NON_ZERO) {
    this._emit(path.getCode()); this._emit(fillMode === FILL_EVEN_ODD ? "W*" : "W"); this._paint(stroke, fill, fillMode); return this;
  }

  // ———— texte ————
  stringWidth(text, fontName = this._fontname, fontSize = this._fontsize) { return getFont(fontName).stringWidth(text, fontSize); }
  _text(x, y, text, { mode = null, charSpace = 0, wordSpace = 0 } = {}) {
    const f = getFont(this._fontname), t = String(text);
    let s = `BT ${this._fontKey(this._fontname)} ${fmt(this._fontsize)} Tf ${fmt(x)} ${fmt(y)} Td`;
    if (charSpace) s += ` ${fmt(charSpace)} Tc`;
    if (wordSpace) s += ` ${fmt(wordSpace)} Tw`;
    if (mode !== null) s += ` ${mode} Tr`;
    s += ` ${f.textToPdf(t)} Tj`;
    if (mode !== null) s += " 0 Tr";
    s += " ET";
    this._emit(s);
  }
  drawString(x, y, text, options = {}) { this._text(x, y, text, options); return this; }
  drawRightString(x, y, text, options = {}) { return this.drawString(x - this._measure(text, options), y, text, options); }
  drawCentredString(x, y, text, options = {}) { return this.drawString(x - this._measure(text, options) / 2, y, text, options); }
  /** Aligne le texte sur un caractère pivot (par défaut le point décimal). */
  drawAlignedString(x, y, text, pivotChar = ".", options = {}) {
    const i = String(text).indexOf(pivotChar);
    const left = i >= 0 ? String(text).slice(0, i) : String(text);
    return this.drawString(x - this._measure(left, options), y, text, options);
  }
  _measure(text, { charSpace = 0 } = {}) { return this.stringWidth(text) + charSpace * String(text).length; }
  beginText(x = 0, y = 0) { return new PDFTextObject(this, x, y); }
  drawText(textobject) { this._emit(textobject.getCode()); return this; }

  // ———— images ————
  /** drawImage(image, x, y, width?, height?, { preserveAspectRatio, anchor }) — image : octets JPEG/PNG, data URL, PdfImage. */
  drawImage(image, x, y, width = null, height = null, options = {}) {
    if (width && typeof width === "object") { options = width; width = null; }
    const img = loadImage(image);
    let w = width ?? img.width, h = height ?? img.height;
    if (width != null && height == null) h = (w * img.height) / img.width;
    if (height != null && width == null) w = (h * img.width) / img.height;
    if (options.preserveAspectRatio && width != null && height != null) {
      const s = Math.min(width / img.width, height / img.height), nw = img.width * s, nh = img.height * s, a = (options.anchor || "c").toLowerCase();
      const dx = a.includes("w") ? 0 : a.includes("e") ? width - nw : (width - nw) / 2, dy = a.includes("s") ? 0 : a.includes("n") ? height - nh : (height - nh) / 2;
      x += dx; y += dy; w = nw; h = nh;
    }
    if (!this._imageKeys.has(img)) this._imageKeys.set(img, "Im" + (this._imageKeys.size + 1));
    this._emit(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(y)} cm /${this._imageKeys.get(img)} Do Q`);
    return [w, h];
  }
  drawInlineImage(image, x, y, width = null, height = null, options = {}) { return this.drawImage(image, x, y, width, height, options); }

  // ———— liens, signets, plan ————
  _rect(rect, relative) {
    let [x1, y1, x2, y2] = rect;
    if (relative) { const a = this._abs(x1, y1), b = this._abs(x2, y2); [x1, y1, x2, y2] = [a[0], a[1], b[0], b[1]]; }
    return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
  }
  _linkBorder(thickness, color, dash) {
    let s = `/Border [0 0 ${fmt(thickness || 0)}${dash ? ` [${dash.map(fmt).join(" ")}]` : ""}]`;
    if (color && thickness) { const c = toColor(color); s += ` /C [${fmt(c.red)} ${fmt(c.green)} ${fmt(c.blue)}]`; }
    return s;
  }
  // ---- Formulaires (AcroForm) : champs interactifs remplissables dans le lecteur PDF ----
  _field(kind, name, rect, o) {
    name = String(name || ""); if (!name) throw new PdfLabError("Un champ de formulaire doit avoir un nom.");
    if (this._fieldNames.has(name)) throw new PdfLabError(`Champ de formulaire en double : « ${name} ».`);
    this._fieldNames.add(name); this._annots.push({ kind: "field", ftype: kind, name, rect: this._rect(rect, true), o }); this._pageHasContent = true; return this;
  }
  /** Champ texte : textField("nom", [x1, y1, x2, y2], { value, multiline, maxLen, fontSize, readOnly, required, tooltip }). */
  textField(name, rect, o = {}) { return this._field("Tx", name, rect, o); }
  /** Case à cocher : checkBox("accepte", [x1, y1, x2, y2], { checked, readOnly, required, tooltip }). */
  checkBox(name, rect, o = {}) { return this._field("Cb", name, rect, o); }
  /** Liste déroulante : comboBox("pays", [x1, y1, x2, y2], ["France", "Bénin"], { value }). */
  comboBox(name, rect, options, o = {}) { return this._field("Ch", name, rect, { ...o, options: options.map(String) }); }
  _writeField(doc, a, pageN, fields, helv) {
    const o = a.o, r = a.rect.map(fmt).join(" "), [x1, y1, x2, y2] = a.rect, w = x2 - x1, h = y2 - y1;
    const txt = (v) => (/^[\x00-\xff]*$/.test(v) ? `(${v.replace(/[\\()]/g, "\\$&").replace(/\r/g, "\\r").replace(/\n/g, "\\n")})` : "<FEFF" + Array.from(v, (c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("") + ">");
    let ff = (o.readOnly ? 1 : 0) | (o.required ? 2 : 0);
    const common = `/Type /Annot /Subtype /Widget /Rect [${r}] /P ${pageN} 0 R /T ${txt(a.name)} /F 4${o.tooltip ? ` /TU ${txt(String(o.tooltip))}` : ""} /MK << /BC [0.4 0.4 0.4] /BG [0.96 0.97 1]${a.ftype === "Cb" ? " /CA (4)" : ""} >> /BS << /W 1 /S /S >>`;
    const fs = o.fontSize ?? 0, da = `/DA (/Helv ${fs} Tf 0 g)`;
    let n;
    const frame = `0.96 0.97 1 rg 0 0 ${fmt(w)} ${fmt(h)} re f 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S`;
    const textAP = (v) => { // apparence statique : fond, bordure et texte (Latin-1) — les lecteurs la régénèrent à la saisie
      const size = fs || Math.min(11, Math.max(6, h - 6)), lines = String(v ?? "").split(/\r?\n/), lat = (t) => t.replace(/[^\x00-\xff]/g, "?").replace(/[\\()]/g, "\\$&");
      const body = o.multiline ? lines.map((l, k) => `1 0 0 1 3 ${fmt(h - 3 - size * (k + 1) + size * 0.2)} Tm (${lat(l)}) Tj`).join("\n") : `1 0 0 1 3 ${fmt((h - size) / 2 + size * 0.22)} Tm (${lat(lines[0] || "")}) Tj`;
      return doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}] /Resources << /Font << /Helv ${helv} 0 R >> >>`, latin1Bytes(`${frame}\n/Tx BMC q 2 2 ${fmt(w - 4)} ${fmt(h - 4)} re W n BT /Helv ${fmt(size)} Tf 0 g\n${body}\nET Q EMC`));
    };
    if (a.ftype === "Tx") {
      if (o.multiline) ff |= 4096;
      n = doc.add(`<< ${common} /FT /Tx /Ff ${ff} ${da}${o.value !== undefined && o.value !== "" ? ` /V ${txt(String(o.value))}` : ""}${o.maxLen ? ` /MaxLen ${o.maxLen | 0}` : ""} /AP << /N ${textAP(o.value)} 0 R >> >>`);
    } else if (a.ftype === "Ch") {
      ff |= 131072; const opts = o.options.map(txt).join(" ");
      n = doc.add(`<< ${common} /FT /Ch /Ff ${ff} ${da} /Opt [${opts}]${o.value ? ` /V ${txt(String(o.value))}` : ""} /AP << /N ${textAP(o.value)} 0 R >> >>`);
    } else {
      const on = doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}]`, latin1Bytes(`q 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S 0 0 0 RG ${fmt(Math.max(1.2, w / 9))} w ${fmt(w * 0.2)} ${fmt(h * 0.5)} m ${fmt(w * 0.42)} ${fmt(h * 0.25)} l ${fmt(w * 0.8)} ${fmt(h * 0.78)} l S Q`));
      const off = doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}]`, latin1Bytes(`q 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S Q`));
      n = doc.add(`<< ${common} /FT /Btn /Ff ${ff} ${da} /V /${o.checked ? "Yes" : "Off"} /AS /${o.checked ? "Yes" : "Off"} /AP << /N << /Yes ${on} 0 R /Off ${off} 0 R >> >> >>`);
    }
    fields.push(n); return n;
  }
  /** Lien vers une adresse web : linkURL("https://…", [x1, y1, x2, y2]). */
  linkURL(url, rect, relative = false, thickness = 0, color = null, dashArray = null) {
    this._annots.push({ kind: "uri", url: String(url), rect: this._rect(rect, relative), border: this._linkBorder(thickness, color, dashArray) }); return this;
  }
  linkAbsolute(contents, destinationname, rect, options = {}) { return this.linkRect(contents, destinationname, rect, false, options.thickness, options.color, options.dashArray); }
  /** Lien interne vers un signet créé avec bookmarkPage(). */
  linkRect(contents, destinationname, rect, relative = false, thickness = 0, color = null, dashArray = null) {
    this._annots.push({ kind: "dest", dest: String(destinationname), rect: this._rect(rect, relative), border: this._linkBorder(thickness, color, dashArray), contents }); return this;
  }
  /** Crée une destination nommée sur la page courante. fit : Fit, FitH, FitV, FitR, XYZ… */
  bookmarkPage(key, fit = "Fit", left = null, top = null, bottom = null, right = null, zoom = null) {
    this._dests.set(String(key), { page: this._pages.length, fit, left, top, bottom, right, zoom }); return key;
  }
  /** Destination à la hauteur donnée (repère courant). */
  bookmarkHorizontal(key, relativeX, relativeY, zoom = null) {
    const [ax, ay] = this._abs(relativeX, relativeY);
    this._dests.set(String(key), { page: this._pages.length, fit: "XYZ", left: ax, top: ay, zoom }); return key;
  }
  /** Entrée du plan (signets du lecteur PDF) ; level : 0 = racine, +1 au plus par rapport à la précédente. */
  addOutlineEntry(title, key, level = 0, closed = false) {
    const prev = this._outline.length ? this._outline[this._outline.length - 1].level : -1;
    if (level > prev + 1) level = prev + 1;
    this._outline.push({ title: String(title), key: String(key), level: Math.max(0, level), closed });
    return this;
  }
  showOutline() { this._pageMode = "UseOutlines"; return this; }
  setViewerPreference(name, value) { this._viewerPrefs[name] = value; return this; }
  showFullScreen0() { this._pageMode = "FullScreen"; return this; }

  // ———— métadonnées / pages ————
  setTitle(v) { this._info.Title = v ?? ""; return this; }
  setAuthor(v) { this._info.Author = v ?? ""; return this; }
  setSubject(v) { this._info.Subject = v ?? ""; return this; }
  setCreator(v) { this._info.Creator = v ?? ""; return this; }
  setProducer(v) { this._info.Producer = v ?? ""; return this; }
  setKeywords(v) { this._info.Keywords = Array.isArray(v) ? v.join(", ") : v ?? ""; return this; }
  setPageCompression(c = true) { this._pageCompression = !!c; this._doc.compress = !!c; return this; }
  setPageSize(size) { this._pagesize = resolvePageSize(size); return this; }
  setPageRotation(deg) { this._rotation = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; return this; }
  getPageNumber() { return this._pageNumber; }
  get pagesize() { return this._pagesize; }
  get width() { return this._pagesize[0]; }
  get height() { return this._pagesize[1]; }

  _preamble() {
    const out = [];
    out.push(this._colorOp(this._fill, false), this._colorOp(this._stroke, true));
    if (this._lineWidth !== 1) out.push(`${fmt(this._lineWidth)} w`);
    if (this._lineCap) out.push(`${this._lineCap} J`);
    if (this._lineJoin) out.push(`${this._lineJoin} j`);
    if (this._dash) out.push(`[${this._dash.map(fmt).join(" ")}] 0 d`);
    if (this._fillAlpha !== 1 || this._strokeAlpha !== 1) out.push(this._gsOp(this._fillAlpha, this._strokeAlpha));
    return out;
  }
  /** Termine la page courante et en commence une nouvelle. */
  showPage() {
    while (this._stack.length) this.restoreState();
    this._pages.push({ code: this._code.join("\n"), size: this._pagesize.slice(), rotate: this._rotation, annots: this._annots });
    this._code = []; this._annots = []; this._pageNumber++; this._ctm = [1, 0, 0, 1, 0, 0]; this._pageHasContent = false;
    this._code.push(...this._preamble());
    return this;
  }

  // ———— sérialisation ————
  /** Assemble le PDF et renvoie ses octets (Uint8Array). Peut être appelé une seule fois par contenu. */
  save() {
    if (this._pageHasContent || this._pages.length === 0 || this._annots.length) this.showPage();
    else if (this._stack.length) this.restoreState();
    const doc = new PDFDoc({ compress: this._pageCompression, encryption: this._doc.encryption });
    const catalogN = doc.reserve(), pagesN = doc.reserve(), infoN = doc.reserve();
    const pageNs = this._pages.map(() => doc.reserve());
    const fontRes = [...this._fontKeys].map(([name, key]) => `/${key} ${getFont(name).embed(doc)} 0 R`).join(" ");
    const imgRes = [...this._imageKeys].map(([img, key]) => `/${key} ${img.embed(doc)} 0 R`).join(" ");
    const gsRes = [...this._gsKeys.values()].map((g) => `/${g.name} << /Type /ExtGState /ca ${fmt(g.fa)} /CA ${fmt(g.sa)} >>`).join(" ");
    const resN = doc.add(`<< /ProcSet [/PDF /Text /ImageB /ImageC /ImageI] /Font << ${fontRes} >>${imgRes ? ` /XObject << ${imgRes} >>` : ""}${gsRes ? ` /ExtGState << ${gsRes} >>` : ""} >>`);
    const destArray = (d) => {
      const pn = pageNs[Math.min(d.page, pageNs.length - 1)];
      const n = (v) => (v === null || v === undefined ? "null" : fmt(v));
      const fit = d.fit || "Fit";
      if (fit === "XYZ") return `[${pn} 0 R /XYZ ${n(d.left)} ${n(d.top)} ${n(d.zoom)}]`;
      if (fit === "FitH" || fit === "FitBH") return `[${pn} 0 R /${fit} ${n(d.top)}]`;
      if (fit === "FitV" || fit === "FitBV") return `[${pn} 0 R /${fit} ${n(d.left)}]`;
      if (fit === "FitR") return `[${pn} 0 R /FitR ${n(d.left)} ${n(d.bottom)} ${n(d.right)} ${n(d.top)}]`;
      return `[${pn} 0 R /${fit}]`;
    };
    const fields = [], zadb = this._pages.some((p) => p.annots.some((a) => a.kind === "field")) ? doc.add("<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>") : 0, helv = this._pages.some((p) => p.annots.some((a) => a.kind === "field")) ? doc.add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>") : 0;
    this._pages.forEach((pg, i) => {
      const contents = doc.addStream("", latin1Bytes(pg.code));
      const annotNs = pg.annots.map((a) => {
        if (a.kind === "field") return this._writeField(doc, a, pageNs[i], fields, helv);
        if (a.kind === "uri") return doc.add(`<< /Type /Annot /Subtype /Link /Rect [${a.rect.map(fmt).join(" ")}] ${a.border} /A << /S /URI /URI (${a.url.replace(/[\\()]/g, "\\$&")}) >> >>`);
        const d = this._dests.get(a.dest);
        if (!d) return null;
        return doc.add(`<< /Type /Annot /Subtype /Link /Rect [${a.rect.map(fmt).join(" ")}] ${a.border} /Dest ${destArray(d)} >>`);
      }).filter(Boolean);
      doc.set(pageNs[i], `<< /Type /Page /Parent ${pagesN} 0 R /MediaBox [0 0 ${fmt(pg.size[0])} ${fmt(pg.size[1])}] /Resources ${resN} 0 R /Contents ${contents} 0 R${pg.rotate ? ` /Rotate ${pg.rotate}` : ""}${annotNs.length ? ` /Annots [${annotNs.map((n) => n + " 0 R").join(" ")}]` : ""} >>`);
    });
    doc.set(pagesN, `<< /Type /Pages /Count ${pageNs.length} /Kids [${pageNs.map((n) => n + " 0 R").join(" ")}] >>`);
    // plan (outlines)
    let outlinesN = null;
    if (this._outline.length) {
      outlinesN = doc.reserve();
      const nodes = this._outline.map((o) => ({ ...o, n: doc.reserve(), children: [] }));
      const roots = [], stackN = [];
      for (const nd of nodes) {
        while (stackN.length && stackN[stackN.length - 1].level >= nd.level) stackN.pop();
        if (stackN.length) { stackN[stackN.length - 1].children.push(nd); nd.parent = stackN[stackN.length - 1]; } else { roots.push(nd); nd.parent = null; }
        stackN.push(nd);
      }
      const countOpen = (nd) => nd.children.reduce((s, c) => s + 1 + (c.closed ? 0 : countOpen(c)), 0);
      const write = (list, parentN) => {
        list.forEach((nd, i) => {
          const d = this._dests.get(nd.key);
          const dest = d ? ` /Dest ${destArray(d)}` : "";
          const cnt = nd.children.length ? ` /First ${nd.children[0].n} 0 R /Last ${nd.children[nd.children.length - 1].n} 0 R /Count ${nd.closed ? -nd.children.length : countOpen(nd)}` : "";
          doc.set(nd.n, `<< /Title ${pdfTextString(nd.title)} /Parent ${parentN} 0 R${i > 0 ? ` /Prev ${list[i - 1].n} 0 R` : ""}${i < list.length - 1 ? ` /Next ${list[i + 1].n} 0 R` : ""}${dest}${cnt} >>`);
          write(nd.children, nd.n);
        });
      };
      write(roots, outlinesN);
      doc.set(outlinesN, `<< /Type /Outlines /First ${roots[0].n} 0 R /Last ${roots[roots.length - 1].n} 0 R /Count ${nodes.length} >>`);
    }
    const prefs = Object.entries(this._viewerPrefs).map(([k, v]) => `${pdfName(k)} ${typeof v === "boolean" ? v : typeof v === "number" ? fmt(v) : pdfName(v)}`).join(" ");
    const mode = this._pageMode || (outlinesN && this._outline.length ? "UseOutlines" : null);
    doc.set(catalogN, `<< /Type /Catalog /Pages ${pagesN} 0 R${outlinesN ? ` /Outlines ${outlinesN} 0 R` : ""}${mode ? ` /PageMode /${mode}` : ""}${prefs ? ` /ViewerPreferences << ${prefs} >>` : ""}${fields.length ? ` /AcroForm << /Fields [${fields.map((n) => n + " 0 R").join(" ")}] /DA (/Helv 0 Tf 0 g) /DR << /Font << /Helv ${helv} 0 R /ZaDb ${zadb} 0 R >> >> >>` : ""} >>`);
    const date = this._invariant ? "D:20000101000000Z" : pdfDate(new Date());
    const infoEntries = Object.entries(this._info).filter(([, v]) => v !== "").map(([k, v]) => `/${k} ${pdfTextString(v)}`).join(" ");
    doc.set(infoN, `<< ${infoEntries} /CreationDate (${date}) /ModDate (${date}) >>`);
    return doc.serialize(catalogN, infoN, this._invariant ? "00112233445566778899AABBCCDDEEFF" : undefined);
  }
  getBytes() { return this.save(); }
  output() { return this.save(); }
  toBase64() { return base64Encode(this.save()); }
  toDataUri() { return pdfToDataUri(this.save()); }
  toBlob() { return pdfToBlob(this.save()); }
  /** Navigateur : télécharge le PDF. */
  download(filename = this.filename) { return downloadPdf(this.save(), filename); }
  /** Navigateur : ouvre la boîte d'impression. */
  print() { return printPdf(this.save()); }
  /** Navigateur : ouvre le PDF dans un nouvel onglet. */
  open() { return openPdf(this.save()); }
  /** Node : écrit le fichier sur le disque. */
  async saveFile(path = this.filename) { const fs = await import("node:fs/promises"); await fs.writeFile(path, this.save()); return path; }
}

return { bezierArcPoints, FILL_NON_ZERO, FILL_EVEN_ODD, PRODUCER, PDFPathObject, PDFTextObject, Canvas };
})();

// ───── styles.mjs ─────
const __m_styles = (() => {
// pdfLab — styles de paragraphe et feuille de styles (équivalent de reportlab.lib.styles / reportlab.lib.enums)
const { toColor, colors } = __m_colors;
const TA_LEFT = 0;
const TA_CENTER = 1;
const TA_RIGHT = 2;
const TA_JUSTIFY = 4;

const PARA_DEFAULTS = {
  fontName: "Helvetica", fontSize: 10, leading: 12, leftIndent: 0, rightIndent: 0, firstLineIndent: 0, alignment: TA_LEFT,
  spaceBefore: 0, spaceAfter: 0, bulletFontName: "Helvetica", bulletFontSize: 10, bulletIndent: 0, textColor: colors.black,
  backColor: null, wordWrap: null, borderWidth: 0, borderPadding: 0, borderColor: null, borderRadius: null,
  allowWidows: 1, allowOrphans: 0, textTransform: null, endDots: null, splitLongWords: 1, underlineWidth: 0.05, strikeWidth: 0.05,
  bulletAnchor: "start", justifyLastLine: 0, justifyBreaks: 0, keepWithNext: 0, outlineLevel: 0, bulletColor: null,
};

/**
 * Style de paragraphe. new ParagraphStyle("Nom", { parent: autreStyle, fontSize: 12, … })
 * Les propriétés non fournies sont héritées du parent (copiées à la création), sinon des valeurs par défaut.
 */
class ParagraphStyle {
  constructor(name, parentOrProps = null, props = null) {
    let parent = null, own = {};
    if (parentOrProps instanceof ParagraphStyle) { parent = parentOrProps; own = props || {}; }
    else { own = { ...(parentOrProps || {}), ...(props || {}) }; parent = own.parent || null; delete own.parent; }
    const base = parent ? parent.toObject() : PARA_DEFAULTS;
    Object.assign(this, base);
    this.name = name; this.parent = parent;
    for (const [k, v] of Object.entries(own)) this[k] = v;
    if (own.leading === undefined && own.fontSize !== undefined) this.leading = own.fontSize * 1.2;
    if (own.bulletFontSize === undefined && own.fontSize !== undefined && !parent) this.bulletFontSize = own.fontSize;
    this.textColor = toColor(this.textColor, colors.black);
    if (this.backColor) this.backColor = toColor(this.backColor);
    if (this.borderColor) this.borderColor = toColor(this.borderColor);
    if (this.bulletColor) this.bulletColor = toColor(this.bulletColor);
  }
  toObject() { const o = {}; for (const k of Object.keys(PARA_DEFAULTS)) o[k] = this[k]; return o; }
  /** Copie avec modifications : style.clone({ alignment: TA_CENTER }). */
  clone(overrides = {}, name = this.name) { return new ParagraphStyle(name, this, overrides); }
  /** Alias ReportLab. */
  get alignmentName() { return ["left", "center", "right", "", "justify"][this.alignment] || "left"; }
}

class StyleSheet1 {
  constructor() { Object.defineProperty(this, "byName", { value: {}, enumerable: false }); }
  add(style, alias = null) {
    this.byName[style.name] = style; this[style.name] = style;
    if (alias) { this.byName[alias] = style; this[alias] = style; }
    return this;
  }
  get(name) { const s = this.byName[name]; if (!s) throw new Error(`Style « ${name} » inconnu.`); return s; }
  has(name) { return name in this.byName; }
  names() { return Object.keys(this.byName); }
}

/** Feuille de styles standard : Normal, BodyText, Italic, Heading1–6, Title, Bullet, Definition, Code. */
function getSampleStyleSheet() {
  const ss = new StyleSheet1();
  const normal = new ParagraphStyle("Normal", { fontName: "Helvetica", fontSize: 10, leading: 12 });
  ss.add(normal);
  ss.add(new ParagraphStyle("BodyText", normal, { spaceBefore: 6 }));
  ss.add(new ParagraphStyle("Italic", ss.BodyText, { fontName: "Helvetica-Oblique" }));
  ss.add(new ParagraphStyle("Heading1", normal, { fontName: "Helvetica-Bold", fontSize: 18, leading: 22, spaceAfter: 6, keepWithNext: 1, outlineLevel: 0 }), "h1");
  ss.add(new ParagraphStyle("Heading2", normal, { fontName: "Helvetica-Bold", fontSize: 14, leading: 18, spaceBefore: 12, spaceAfter: 6, keepWithNext: 1, outlineLevel: 1 }), "h2");
  ss.add(new ParagraphStyle("Heading3", normal, { fontName: "Helvetica-BoldOblique", fontSize: 12, leading: 14, spaceBefore: 12, spaceAfter: 6, keepWithNext: 1, outlineLevel: 2 }), "h3");
  ss.add(new ParagraphStyle("Heading4", normal, { fontName: "Helvetica-BoldOblique", fontSize: 10, leading: 12, spaceBefore: 10, spaceAfter: 4, keepWithNext: 1, outlineLevel: 3 }), "h4");
  ss.add(new ParagraphStyle("Heading5", normal, { fontName: "Helvetica-BoldOblique", fontSize: 9, leading: 10.8, spaceBefore: 8, spaceAfter: 4, keepWithNext: 1, outlineLevel: 4 }), "h5");
  ss.add(new ParagraphStyle("Heading6", normal, { fontName: "Helvetica-BoldOblique", fontSize: 7, leading: 8.4, spaceBefore: 6, spaceAfter: 2, keepWithNext: 1, outlineLevel: 5 }), "h6");
  ss.add(new ParagraphStyle("Title", normal, { fontName: "Helvetica-Bold", fontSize: 18, leading: 22, alignment: TA_CENTER, spaceAfter: 6 }));
  ss.add(new ParagraphStyle("Bullet", normal, { firstLineIndent: 0, spaceBefore: 3 }));
  ss.add(new ParagraphStyle("Definition", normal, { firstLineIndent: 0, leftIndent: 36, bulletIndent: 0, spaceBefore: 6, bulletFontName: "Helvetica-BoldOblique" }));
  ss.add(new ParagraphStyle("Code", normal, { fontName: "Courier", fontSize: 8, leading: 8.8, firstLineIndent: 0, leftIndent: 36 }));
  ss.add(new ParagraphStyle("UnorderedList", normal, { bulletFontName: "Helvetica" }));
  ss.add(new ParagraphStyle("OrderedList", normal, { bulletFontName: "Helvetica" }));
  return ss;
}

/** Racourci ReportLab : le style de tableau est une simple liste de commandes (voir tables.mjs). */
class TableStyle {
  constructor(cmds = [], parent = null) { this._cmds = [...(parent ? parent._cmds : []), ...cmds]; }
  add(...cmd) { this._cmds.push(cmd); return this; }
  getCommands() { return this._cmds; }
}

return { TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY, ParagraphStyle, StyleSheet1, getSampleStyleSheet, TableStyle };
})();

// ───── flowables.mjs ─────
const __m_flowables = (() => {
// pdfLab — éléments de mise en page (équivalent de reportlab.platypus.flowables) : Flowable, Spacer, sauts, KeepTogether, HRFlowable, Image…
const { PdfLabError, LayoutError, fmt } = __m_utils;
const { toColor, colors } = __m_colors;
const { loadImage } = __m_images;
const { getFont } = __m_fonts;
const { ParagraphStyle, getSampleStyleSheet } = __m_styles;
/** Classe de base : surcharger wrap(availW, availH) → [largeur, hauteur] et draw() (origine en bas à gauche). */
class Flowable {
  constructor() { this.width = 0; this.height = 0; this.hAlign = "LEFT"; this.vAlign = "BOTTOM"; this.spaceBefore = 0; this.spaceAfter = 0; this.keepWithNext = false; this.canv = null; }
  wrap(availWidth, availHeight) { return [this.width, this.height]; }
  draw() {}
  split(availWidth, availHeight) { return []; }
  getSpaceBefore() { return this.spaceBefore || 0; }
  getSpaceAfter() { return this.spaceAfter || 0; }
  minWidth() { return this.width || 0; }
  wrapOn(canv, availWidth, availHeight) { this.canv = canv; const r = this.wrap(availWidth, availHeight); this._wrapped = r; return r; }
  drawOn(canv, x, y, _sW = 0) {
    this.canv = canv;
    if (_sW) {
      const a = String(this.hAlign || "LEFT").toUpperCase();
      if (a === "CENTER" || a === "CENTRE") x += _sW / 2; else if (a === "RIGHT") x += _sW;
    }
    canv.saveState(); canv.translate(x, y); this.draw(); canv.restoreState();
  }
}

class Spacer extends Flowable {
  constructor(width = 0, height = 0) { super(); this.width = width; this.height = height; }
  wrap(aw, ah) { return [this.width, this.height]; }
}

class PageBreak extends Flowable { wrap() { return [0, 0]; } }
class PageBreakIfNotEmpty extends PageBreak {}
class FrameBreak extends Flowable { wrap() { return [0, 0]; } }
/** Saute de page si la hauteur restante dans le cadre est inférieure à `height`. */
class CondPageBreak extends Flowable { constructor(height) { super(); this.height = height; } wrap() { return [0, 0]; } }
/** Change le modèle de page à partir de la page suivante. */
class NextPageTemplate extends Flowable { constructor(pt) { super(); this.pt = pt; } wrap() { return [0, 0]; } }
/** Décale le cadre à gauche/à droite : Indenter(12) … Indenter(-12). */
class Indenter extends Flowable { constructor(left = 0, right = 0) { super(); this.left = left; this.right = right; } wrap() { return [0, 0]; } }
/** Fonction exécutée au moment du rendu (ex. signet, plan) : new AnchorFlowable((canv, doc) => …). */
class ActionFlowable extends Flowable { constructor(action) { super(); this.action = action; } wrap() { return [0, 0]; } }

/** Place le contenu sur une seule page si possible (sinon saut de page préalable). */
class KeepTogether extends Flowable {
  constructor(flowables, maxHeight = null) { super(); this._content = (Array.isArray(flowables) ? flowables : [flowables]).filter(Boolean); this.maxHeight = maxHeight; }
  _measure(aw, ah) {
    let h = 0, w = 0, prev = 0; const items = [];
    this._content.forEach((f, i) => {
      const [fw, fh] = f.wrapOn(this.canv, aw, 1e9);
      const sb = i === 0 ? 0 : Math.max(f.getSpaceBefore() - prev, 0);
      h += sb; items.push({ f, y: h, fw, fh }); h += fh; prev = f.getSpaceAfter(); w = Math.max(w, fw);
    });
    return { w, h, items };
  }
  wrap(aw, ah) { const m = this._measure(aw, ah); this._m = m; this.width = m.w; this.height = m.h; return [m.w, m.h]; }
  split(aw, ah) {
    const m = this._measure(aw, ah);
    if (m.h <= ah || (this.maxHeight && m.h > this.maxHeight)) return m.h <= ah ? [] : [...this._content];
    return [new CondPageBreak(m.h), ...this._content];
  }
  draw() {
    const m = this._m, H = this.height;
    for (const it of m.items) it.f.drawOn(this.canv, 0, H - it.y - it.fh, m.w - it.fw);
  }
}

class HRFlowable extends Flowable {
  constructor({ width = "80%", thickness = 1, lineCap = "round", color = colors.lightgrey, spaceBefore = 1, spaceAfter = 1, hAlign = "CENTER", vAlign = "BOTTOM", dash = null } = {}) {
    super(); Object.assign(this, { widthSpec: width, thickness, lineCap, color: toColor(color), spaceBefore, spaceAfter, hAlign, vAlign, dash });
  }
  wrap(aw) {
    const w = typeof this.widthSpec === "string" && this.widthSpec.endsWith("%") ? (aw * parseFloat(this.widthSpec)) / 100 : Number(this.widthSpec);
    this.width = w; this.height = this.thickness; return [w, this.thickness];
  }
  draw() {
    const c = this.canv; c.saveState(); c.setLineWidth(this.thickness); c.setLineCap({ butt: 0, round: 1, square: 2 }[this.lineCap] ?? 1);
    c.setStrokeColor(this.color); if (this.dash) c.setDash(this.dash);
    const y = this.thickness / 2; c.line(0, y, this.width, y); c.restoreState();
  }
}

/**
 * Image(source, width?, height?, { kind: "direct" | "proportional" | "bound", hAlign })
 * source : octets JPEG/PNG, data URL ou PdfImage. « bound » réduit l'image pour qu'elle tienne dans le cadre.
 */
class Image extends Flowable {
  constructor(source, width = null, height = null, options = {}) {
    super();
    if (width && typeof width === "object") { options = width; width = null; }
    this.img = loadImage(source);
    this.kind = options.kind || "direct"; this.hAlign = options.hAlign || "CENTER";
    let w = width, h = height; const ar = this.img.width / this.img.height;
    if (this.kind === "proportional" || this.kind === "bound") { if (w != null && h == null) h = w / ar; else if (h != null && w == null) w = h * ar; else if (w != null && h != null) { const s = Math.min(w / this.img.width, h / this.img.height); w = this.img.width * s; h = this.img.height * s; } }
    this.drawWidth = w ?? this.img.width; this.drawHeight = h ?? this.img.height;
    if (w != null && h == null) this.drawHeight = w / ar; if (h != null && w == null) this.drawWidth = h * ar;
    this._w0 = this.drawWidth; this._h0 = this.drawHeight;
    if (options.spaceBefore !== undefined) this.spaceBefore = options.spaceBefore; if (options.spaceAfter !== undefined) this.spaceAfter = options.spaceAfter;
  }
  wrap(aw, ah) {
    let w = this._w0, h = this._h0;
    if (this.kind === "bound") { const s = Math.min(1, aw / w, ah / h); w *= s; h *= s; }
    this.drawWidth = w; this.drawHeight = h; this.width = w; this.height = h; return [w, h];
  }
  draw() { this.canv.drawImage(this.img, 0, 0, this.drawWidth, this.drawHeight); }
}

/** Texte préformaté (espaces et retours à la ligne respectés, police à chasse fixe conseillée). */
class Preformatted extends Flowable {
  constructor(text, style = null, bulletText = null, dedent = 0, maxLineLength = null) {
    super();
    this.style = style || getSampleStyleSheet().Code;
    let lines = String(text).replace(/\t/g, "    ").split(/\r\n|\r|\n/);
    while (lines.length && !lines[0].trim()) lines.shift(); while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (dedent) lines = lines.map((l) => l.slice(dedent));
    if (maxLineLength) lines = lines.flatMap((l) => { const o = []; for (let i = 0; i < Math.max(1, l.length); i += maxLineLength) o.push(l.slice(i, i + maxLineLength)); return o; });
    this.lines = lines; this.bulletText = bulletText;
  }
  getSpaceBefore() { return this.style.spaceBefore; }
  getSpaceAfter() { return this.style.spaceAfter; }
  wrap(aw) {
    const s = this.style; this._aw = aw;
    this.width = aw - s.leftIndent - s.rightIndent; this.height = this.lines.length * s.leading + 2 * (s.borderPadding || 0);
    return [aw, this.height];
  }
  split(aw, ah) {
    const s = this.style, bp = 2 * (s.borderPadding || 0), n = Math.floor((ah - bp) / s.leading);
    if (n <= 0 || n >= this.lines.length) return [];
    const mk = (lines, st) => { const p = new Preformatted("", st); p.lines = lines; return p; };
    return [mk(this.lines.slice(0, n), this.style), mk(this.lines.slice(n), this.style.clone({ spaceBefore: 0 }))];
  }
  draw() {
    const c = this.canv, s = this.style, bp = s.borderPadding || 0, H = this.height, w = this._aw - s.leftIndent - s.rightIndent;
    if (s.backColor || (s.borderWidth && s.borderColor)) {
      c.saveState();
      if (s.backColor) c.setFillColor(s.backColor);
      if (s.borderWidth && s.borderColor) { c.setStrokeColor(s.borderColor); c.setLineWidth(s.borderWidth); }
      const r = s.borderRadius || 0, x = s.leftIndent - bp;
      if (r) c.roundRect(x, 0, w + 2 * bp, H, r, s.borderWidth && s.borderColor ? 1 : 0, s.backColor ? 1 : 0); else c.rect(x, 0, w + 2 * bp, H, s.borderWidth && s.borderColor ? 1 : 0, s.backColor ? 1 : 0);
      c.restoreState();
    }
    c.setFont(s.fontName, s.fontSize, s.leading); c.setFillColor(s.textColor);
    const f = getFont(s.fontName); const [asc] = f.getAscentDescent(s.fontSize);
    let y = H - bp - asc;
    for (const l of this.lines) { c.drawString(s.leftIndent, y, l); y -= s.leading; }
  }
}
class XPreformatted extends Preformatted {}

class DrawingFlowable extends Flowable {
  /** Flowable dessiné par une fonction : new DrawingFlowable(largeur, hauteur, (canvas, largeur, hauteur) => { … }) */
  constructor(width, height, fn) { super(); this.width = width; this.height = height; this.fn = fn; }
  wrap() { return [this.width, this.height]; }
  draw() { this.fn(this.canv, this.width, this.height); }
}

return { Flowable, Spacer, PageBreak, PageBreakIfNotEmpty, FrameBreak, CondPageBreak, NextPageTemplate, Indenter, ActionFlowable, KeepTogether, HRFlowable, Image, Preformatted, XPreformatted, DrawingFlowable };
})();

// ───── paragraph.mjs ─────
const __m_paragraph = (() => {
// pdfLab — Paragraph (équivalent de reportlab.platypus.paragraph) : mini-balisage XML, césure aux espaces, alignements, puces, liens.
const { PdfLabError, fmt } = __m_utils;
const { toColor, colors } = __m_colors;
const { getFont, fontVariant } = __m_fonts;
const { Flowable, KeepTogether, Spacer } = __m_flowables;
const { ParagraphStyle, getSampleStyleSheet, TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY } = __m_styles;
const LATIN1 = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml".split(" ");
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", trade: "™", oelig: "œ", OElig: "Œ", larr: "←", rarr: "→", check: "✓", infin: "∞", ne: "≠", le: "≤", ge: "≥" };
LATIN1.forEach((n, i) => { ENTITIES[n] = String.fromCharCode(160 + i); });

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (m, e) => {
    if (e[0] === "#") { const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(cp) ? String.fromCodePoint(cp) : m; }
    return ENTITIES[e] ?? m;
  });
}
const escapeMarkup = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const attrs = (src) => { const o = {}; const re = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g; let m; while ((m = re.exec(src))) o[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? ""); return o; };

function transformText(t, mode) {
  if (!mode) return t;
  if (mode === "uppercase") return t.toUpperCase(); if (mode === "lowercase") return t.toLowerCase();
  if (mode === "capitalize") return t.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  return t;
}

/** Analyse le balisage → liste de jetons { text, st } | { br } | { anchor }. */
function tokenize(markup, style) {
  const base = { fontName: style.fontName, fontSize: style.fontSize, color: style.textColor, underline: false, strike: false, rise: 0, link: null, back: null };
  const stack = [base], out = [];
  let st = base;
  const push = (patch) => { st = { ...st, ...patch }; stack.push(st); };
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)\s*(\/?)>/g;
  let last = 0, m; const src = String(markup ?? "");
  const text = (t) => { if (t) out.push({ t: "text", text: transformText(decodeEntities(t), style.textTransform), st }); };
  while ((m = re.exec(src))) {
    text(src.slice(last, m.index)); last = re.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    const closing = m[1] === "/", tag = m[2].toLowerCase(), self = m[4] === "/", at = attrs(m[3] || "");
    if (tag === "br") { if (!closing) out.push({ t: "br" }); continue; }
    if (closing) { if (stack.length > 1) { stack.pop(); st = stack[stack.length - 1]; } continue; }
    switch (tag) {
      case "b": case "strong": push({ fontName: fontVariant(st.fontName, true, undefined) }); break;
      case "i": case "em": push({ fontName: fontVariant(st.fontName, undefined, true) }); break;
      case "u": push({ underline: true }); break;
      case "strike": case "s": case "del": push({ strike: true }); break;
      case "super": case "sup": push({ rise: st.rise + st.fontSize * 0.35, fontSize: st.fontSize * 0.7 }); break;
      case "sub": push({ rise: st.rise - st.fontSize * 0.2, fontSize: st.fontSize * 0.7 }); break;
      case "font": case "span": {
        const patch = {};
        const face = at.name || at.face || at.fontname; if (face) patch.fontName = face;
        if (at.size) patch.fontSize = parseFloat(at.size) || st.fontSize;
        if (at.color || at.fg || at.fillcolor) patch.color = toColor(at.color || at.fg || at.fillcolor, st.color);
        if (at.backcolor || at.backcolour || at.bg) patch.back = toColor(at.backcolor || at.backcolour || at.bg, null);
        push(patch); break;
      }
      case "a": case "link": {
        if (at.name || at.id) out.push({ t: "anchor", name: at.name || at.id });
        if (at.href || at.destination) { const h = at.href || "#" + at.destination; push({ link: h, underline: st.underline, color: at.color ? toColor(at.color, st.color) : st.color }); } else push({});
        break;
      }
      case "para": case "p": case "div": push({}); break;
      default: push({}); // balise inconnue : ignorée
    }
    if (self && stack.length > 1) { stack.pop(); st = stack[stack.length - 1]; }
  }
  text(src.slice(last));
  return out;
}

function toWords(tokens) {
  const words = []; let cur = null;
  const finish = (space) => { if (cur) { cur.spaceAfter = space; words.push(cur); cur = null; } else if (space && words.length && !words[words.length - 1].br) words[words.length - 1].spaceAfter = true; };
  for (const tk of tokens) {
    if (tk.t === "br") { finish(false); words.push({ br: true, parts: [], spaceAfter: false }); }
    else if (tk.t === "anchor") { cur = cur || { parts: [], spaceAfter: false }; cur.parts.push({ anchor: tk.name, text: "" }); }
    else {
      for (const piece of tk.text.split(/([ \t\r\n\f]+)/)) {
        if (piece === "") continue;
        if (/^[ \t\r\n\f]+$/.test(piece)) finish(true);
        else { cur = cur || { parts: [], spaceAfter: false }; cur.parts.push({ text: piece, ...tk.st }); }
      }
    }
  }
  finish(false);
  return words;
}

const partWidth = (p) => (p.text ? getFont(p.fontName).stringWidth(p.text, p.fontSize) : 0);
function measureWord(w) {
  if (w.br) { w.width = 0; w.space = 0; return w; }
  w.width = 0; for (const p of w.parts) { p.width = partWidth(p); w.width += p.width; }
  const lp = [...w.parts].reverse().find((p) => p.text) || w.parts[w.parts.length - 1];
  w.space = w.spaceAfter && lp && lp.text !== undefined ? getFont(lp.fontName || "Helvetica").stringWidth(" ", lp.fontSize || 10) : 0;
  return w;
}
function splitWord(w, avail) {
  // coupe un mot trop long caractère par caractère
  const pieces = []; let cur = { parts: [], spaceAfter: false, width: 0 };
  for (const p of w.parts) {
    if (!p.text) { cur.parts.push(p); continue; }
    let buf = "";
    for (const ch of p.text) {
      const cw = getFont(p.fontName).stringWidth(ch, p.fontSize);
      const bw = buf ? getFont(p.fontName).stringWidth(buf, p.fontSize) : 0;
      if (cur.width + bw + cw > avail && (buf || cur.parts.some((x) => x.text))) {
        if (buf) { cur.parts.push({ ...p, text: buf }); cur.width += bw; buf = ""; }
        pieces.push(cur); cur = { parts: [], spaceAfter: false, width: 0 };
      }
      buf += ch;
    }
    if (buf) { cur.parts.push({ ...p, text: buf }); cur.width += getFont(p.fontName).stringWidth(buf, p.fontSize); }
  }
  if (cur.parts.length) pieces.push(cur);
  if (pieces.length) pieces[pieces.length - 1].spaceAfter = w.spaceAfter;
  return pieces.map((x) => { x.parts.forEach((p) => { if (p.text) p.width = partWidth(p); }); return measureWord(x); });
}

class Paragraph extends Flowable {
  /** new Paragraph("Texte <b>gras</b>", style, bulletText?) */
  constructor(text, style = null, bulletText = null, options = {}) {
    super();
    this.style = style || getSampleStyleSheet().Normal;
    this.text = String(text ?? "");
    this.bulletText = bulletText;
    this.frags = null; this._lines = null; this._w = null; this._fixed = false;
    this.hAlign = "LEFT";
    this.caseSensitive = true;
    if (options.id) this.id = options.id;
  }
  get keepWithNext() { return !!this.style.keepWithNext; }
  set keepWithNext(v) { /* piloté par le style */ }
  getSpaceBefore() { return this.style.spaceBefore || 0; }
  getSpaceAfter() { return this.style.spaceAfter || 0; }
  _prepare() {
    if (this._words) return;
    this._words = toWords(tokenize(this.text, this.style)).map(measureWord);
  }
  /** Texte brut sans balises. */
  getPlainText() { this._prepare(); return this._words.map((w) => (w.br ? "\n" : w.parts.map((p) => p.text || "").join("") + (w.spaceAfter ? " " : ""))).join("").trim(); }
  minWidth() { this._prepare(); return Math.max(0, ...this._words.map((w) => w.width)) + this.style.leftIndent + this.style.rightIndent + 2 * (this.style.borderPadding || 0); }
  /** Largeur du paragraphe sur une seule ligne (sans retours forcés). */
  naturalWidth() { this._prepare(); let cur = 0, best = 0; for (const w of this._words) { if (w.br) { best = Math.max(best, cur); cur = 0; continue; } cur += w.width + w.space; } return Math.max(best, cur) + this.style.leftIndent + this.style.rightIndent + 2 * (this.style.borderPadding || 0); }

  _layout(availWidth) {
    this._prepare();
    const s = this.style, bp = s.borderPadding || 0;
    const full = Math.max(1, availWidth - s.leftIndent - s.rightIndent);
    const lines = []; let line = null;
    const startLine = () => { const idx = lines.length; const avail = Math.max(1, full - (idx === 0 ? s.firstLineIndent : 0)); line = { words: [], width: 0, avail, first: idx === 0, br: false, last: false }; lines.push(line); return line; };
    const queue = this._words.map((w) => w);
    let i = 0;
    while (i < queue.length) {
      const w = queue[i];
      if (w.br) { if (!line) startLine(); line.br = true; line = null; i++; continue; }
      if (!line) startLine();
      const gap = line.words.length ? line.words[line.words.length - 1].space : 0;
      if (line.words.length && line.width + gap + w.width > line.avail + 0.01) { line = null; continue; }
      if (!line.words.length && w.width > line.avail && s.splitLongWords) {
        const pieces = splitWord(w, line.avail);
        if (pieces.length > 1) { queue.splice(i, 1, ...pieces); continue; }
      }
      line.width += gap + w.width; line.words.push(w); i++;
    }
    if (!lines.length) startLine();
    // ligne vide créée par un <br/> final
    while (lines.length > 1 && !lines[lines.length - 1].words.length && !lines[lines.length - 2].br) lines.pop();
    lines.forEach((l, k) => { l.last = k === lines.length - 1 || l.br; l.isFinal = k === lines.length - 1; });
    // largeur effective du texte (sans l'espace final)
    for (const l of lines) {
      let a = 0, d = 0; for (const w of l.words) for (const p of w.parts) if (p.text) { const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); a = Math.max(a, pa + (p.rise > 0 ? p.rise : 0)); d = Math.min(d, pd + (p.rise < 0 ? p.rise : 0)); }
      l.ascent = a || getFont(s.fontName).getAscentDescent(s.fontSize)[0]; l.descent = d;
    }
    return lines;
  }
  wrap(availWidth, availHeight) {
    const s = this.style, bp = s.borderPadding || 0;
    if (!(this._fixed && this._w === availWidth)) { if (this._fixed) { /* paragraphe issu d'un split : mêmes lignes */ } else { this._lines = this._layout(availWidth); } }
    this._w = availWidth;
    this.width = availWidth;
    this.height = this._lines.length * s.leading + 2 * bp;
    return [availWidth, this.height];
  }
  _derive(lines, styleOverrides = {}, withBullet = false) {
    const p = new Paragraph(this.text, Object.keys(styleOverrides).length ? this.style.clone(styleOverrides) : this.style, withBullet ? this.bulletText : null);
    p._words = this._words; p._lines = lines; p._fixed = true; p._w = this._w; p.hAlign = this.hAlign;
    return p;
  }
  split(availWidth, availHeight) {
    const s = this.style, bp = 2 * (s.borderPadding || 0);
    if (!this._lines || this._w !== availWidth) this.wrap(availWidth, availHeight);
    const total = this._lines.length;
    let n = Math.floor((availHeight - bp) / s.leading);
    if (n >= total || n <= 0) return [];
    if (n === 1 && !s.allowOrphans && total > 1) return [];
    if (!s.allowWidows && total - n === 1) n -= 1;
    if (n <= 0) return [];
    return [this._derive(this._lines.slice(0, n), {}, true), this._derive(this._lines.slice(n), { spaceBefore: 0 }, false)];
  }
  draw() {
    const c = this.canv, s = this.style, bp = s.borderPadding || 0, H = this.height, full = this._w - s.leftIndent - s.rightIndent;
    if (s.backColor || (s.borderWidth && s.borderColor)) {
      c.saveState();
      const stroke = s.borderWidth && s.borderColor ? 1 : 0;
      if (s.backColor) c.setFillColor(s.backColor);
      if (stroke) { c.setStrokeColor(s.borderColor); c.setLineWidth(s.borderWidth); }
      const x = s.leftIndent - bp, w = full + 2 * bp;
      if (s.borderRadius) c.roundRect(x, 0, w, H, s.borderRadius, stroke, s.backColor ? 1 : 0); else c.rect(x, 0, w, H, stroke, s.backColor ? 1 : 0);
      c.restoreState();
    }
    c.saveState();
    let top = H - bp;
    this._lines.forEach((line, idx) => {
      const baseY = top - (idx * s.leading) - Math.min(line.ascent, s.leading);
      const indent = s.leftIndent + (line.first ? s.firstLineIndent : 0);
      const avail = line.avail ?? full;
      let x = indent, extra = 0;
      const gaps = line.words.length - 1;
      const slack = avail - line.width;
      if (s.alignment === TA_CENTER) x += slack / 2;
      else if (s.alignment === TA_RIGHT) x += slack;
      else if (s.alignment === TA_JUSTIFY && gaps > 0 && (!line.last || (line.last && s.justifyLastLine && !line.br) || (line.br && s.justifyBreaks)) && slack > 0) extra = slack / gaps;
      if (idx === 0 && this.bulletText) {
        c.saveState();
        c.setFont(s.bulletFontName, s.bulletFontSize); c.setFillColor(s.bulletColor || s.textColor);
        const bw = c.stringWidth(this.bulletText, s.bulletFontName, s.bulletFontSize);
        const bx = s.bulletAnchor === "end" ? s.bulletIndent - bw : s.bulletIndent;
        c.drawString(bx, baseY, this.bulletText); c.restoreState();
      }
      this._drawLine(c, line, x, baseY, extra);
    });
    c.restoreState();
  }
  _drawLine(c, line, x0, y, extra) {
    const segs = [];
    const addSeg = (type, x1, x2, st, yy, th) => {
      const key = type + "|" + (st.k || "");
      const prev = [...segs].reverse().find((q) => q.key === key && q.y === yy && Math.abs(q.x2 - x1) < 0.6);
      if (prev) prev.x2 = x2; else segs.push({ key, type, x1, x2, st, y: yy, th });
    };
    let x = x0;
    line.words.forEach((w, wi) => {
      const spaceW = (w.space || 0) + extra;
      for (const p of w.parts) {
        if (p.anchor) { c.bookmarkHorizontal(p.anchor, x, y + this.style.fontSize, null); continue; }
        if (!p.text) continue;
        const pw = p.width;
        if (p.back) { c.saveState(); c.setFillColor(p.back); const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); c.rect(x, y + pd, pw + (wi < line.words.length - 1 && w.spaceAfter ? spaceW : 0), pa - pd, 0, 1); c.restoreState(); }
        c.setFont(p.fontName, p.fontSize); c.setFillColor(p.color);
        c.drawString(x, y + p.rise, p.text);
        const th = Math.max(0.4, p.fontSize * (this.style.underlineWidth || 0.05));
        const reach = x + pw + (wi < line.words.length - 1 && w.spaceAfter && p === w.parts[w.parts.length - 1] ? spaceW : 0);
        if (p.underline) addSeg("u", x, reach, { k: p.color.css() }, y + p.rise - p.fontSize * 0.12, th);
        if (p.strike) addSeg("s", x, reach, { k: p.color.css() }, y + p.rise + p.fontSize * 0.3, th);
        if (p.link) { const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); addSeg("l", x, reach, { k: p.link, link: p.link }, y + pd, pa - pd); }
        x += pw;
      }
      if (w.spaceAfter) x += spaceW;
    });
    for (const sg of segs) {
      if (sg.type === "l") {
        const rect = [sg.x1, sg.y, sg.x2, sg.y + sg.th];
        if (sg.st.link.startsWith("#")) c.linkRect("", sg.st.link.slice(1), rect, true); else c.linkURL(sg.st.link, rect, true);
      } else {
        c.saveState(); c.setLineWidth(sg.th); c.setStrokeColor(sg.st.k); c.line(sg.x1, sg.y, sg.x2, sg.y); c.restoreState();
      }
    }
  }
}

/** Liste à puces ou numérotée (équivalent simplifié de ListFlowable). */
class ListFlowable extends Flowable {
  /**
   * new ListFlowable(["un", "deux", new Paragraph(…)], { bulletType: "bullet" | "1" | "a" | "A" | "i" | "I", start, leftIndent, bulletFontName, bulletFontSize, bulletColor, style })
   * Les éléments texte sont convertis en Paragraph ; un élément peut être un tableau [texte, sousListe].
   */
  constructor(items, options = {}) {
    super();
    const ss = getSampleStyleSheet();
    this.style = options.style || ss.Normal;
    this.bulletType = options.bulletType || "bullet"; this.start = options.start ?? (this.bulletType === "bullet" ? "•" : 1);
    this.leftIndent = options.leftIndent ?? 18; this.bulletFontName = options.bulletFontName || this.style.fontName; this.bulletFontSize = options.bulletFontSize || this.style.fontSize;
    this.bulletColor = options.bulletColor || null; this.bulletFormat = options.bulletFormat || null; this.spaceBetween = options.spaceBetween ?? 0;
    this.spaceBefore = options.spaceBefore ?? 0; this.spaceAfter = options.spaceAfter ?? 0;
    this.flowables = [];
    let n = typeof this.start === "number" ? this.start : 1;
    const label = (k) => {
      if (this.bulletFormat) return this.bulletFormat.replace("%s", this._fmtNum(k));
      if (this.bulletType === "bullet") return String(this.start);
      return this._fmtNum(k) + ".";
    };
    for (const it of items) {
      let content = it, sub = null;
      if (Array.isArray(it)) { content = it[0]; sub = it.slice(1); }
      const p = content instanceof Flowable ? content : new Paragraph(String(content), this.style.clone({ leftIndent: 0, firstLineIndent: 0, spaceBefore: this.spaceBetween }));
      this.flowables.push({ f: p, bullet: label(n) });
      if (sub) for (const sf of sub) this.flowables.push({ f: sf, bullet: null, nested: true });
      n++;
    }
  }
  _fmtNum(k) {
    const t = this.bulletType;
    if (t === "a") return String.fromCharCode(96 + ((k - 1) % 26) + 1); if (t === "A") return String.fromCharCode(64 + ((k - 1) % 26) + 1);
    if (t === "i" || t === "I") { const r = roman(k); return t === "i" ? r.toLowerCase() : r; }
    return String(k);
  }
  _build(aw) {
    const out = [];
    for (const it of this.flowables) {
      const f = it.f;
      const [w, h] = f.wrapOn(this.canv, aw - this.leftIndent, 1e9);
      out.push({ f, bullet: it.bullet, h, w });
    }
    return out;
  }
  wrap(aw, ah) {
    this._aw = aw; this._items = this._build(aw);
    let h = 0, prev = 0; this._items.forEach((it, i) => { const sb = i ? Math.max(it.f.getSpaceBefore() - prev, 0) : 0; it.y = h + sb; h += sb + it.h; prev = it.f.getSpaceAfter(); });
    this.width = aw; this.height = h; return [aw, h];
  }
  split(aw, ah) {
    this.wrap(aw, ah);
    if (this.height <= ah) return [];
    let k = 0; while (k < this._items.length && this._items[k].y + this._items[k].h <= ah) k++;
    if (k === 0 || k >= this._items.length) return [];
    const mk = (arr, startNum) => { const l = new ListFlowable([], { style: this.style, bulletType: this.bulletType, leftIndent: this.leftIndent, bulletFontName: this.bulletFontName, bulletFontSize: this.bulletFontSize, bulletColor: this.bulletColor, start: this.start, bulletFormat: this.bulletFormat }); l.flowables = arr; return l; };
    return [mk(this.flowables.slice(0, k)), mk(this.flowables.slice(k))];
  }
  draw() {
    const c = this.canv, H = this.height;
    for (const it of this._items) {
      const top = H - it.y; it.f.drawOn(c, this.leftIndent, top - it.h);
      if (it.bullet) {
        const st = it.f.style || this.style, [asc] = c.constructor ? [0] : [0];
        c.saveState(); c.setFont(this.bulletFontName, this.bulletFontSize); c.setFillColor(this.bulletColor || this.style.textColor);
        const a = getFont(this.bulletFontName).getAscentDescent(this.bulletFontSize)[0];
        const pad = (it.f.style && it.f.style.borderPadding) || 0;
        const y = top - pad - Math.min(it.f._lines ? it.f._lines[0].ascent : a, it.f.style ? it.f.style.leading : a);
        c.drawRightString(this.leftIndent - 4, y, it.bullet); c.restoreState();
      }
    }
  }
}
function roman(n) { const m = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]; let s = ""; for (const [v, r] of m) while (n >= v) { s += r; n -= v; } return s; }

return { decodeEntities, escapeMarkup, Paragraph, ListFlowable };
})();

// ───── tables.mjs ─────
const __m_tables = (() => {
// pdfLab — Table (équivalent de reportlab.platypus.tables) : colonnes automatiques, fusions (SPAN), styles par plage,
// lignes de grille, alternance de fonds, découpe sur plusieurs pages avec répétition de l'en-tête.
const { PdfLabError, LayoutError, fmt } = __m_utils;
const { toColor, colors } = __m_colors;
const { getFont } = __m_fonts;
const { Flowable } = __m_flowables;
const { Paragraph } = __m_paragraph;
const { TableStyle } = __m_styles;
const DEFAULT_CELL = () => ({ fontName: "Helvetica", fontSize: 10, leading: 12, color: colors.black, align: "LEFT", valign: "BOTTOM", padL: 6, padR: 6, padT: 3, padB: 3, back: null });
const CAPS = { butt: 0, round: 1, square: 2 };

const isFlowable = (v) => v instanceof Flowable;
const normAlign = (a) => String(a ?? "LEFT").toUpperCase();

/** Table : new Table(data, { colWidths, rowHeights, style, repeatRows, hAlign }) — data = tableau de lignes ; cellule = texte, nombre, Flowable ou tableau de Flowables. */
class Table extends Flowable {
  constructor(data, colWidthsOrOptions = null, rowHeights = null, options = {}) {
    super();
    let o = {};
    if (Array.isArray(colWidthsOrOptions) || typeof colWidthsOrOptions === "number") o = { colWidths: colWidthsOrOptions, rowHeights, ...options };
    else o = { ...(colWidthsOrOptions || {}), ...(rowHeights && !Array.isArray(rowHeights) ? rowHeights : {}) };
    if (!Array.isArray(data) || !data.length) throw new PdfLabError("Table : au moins une ligne de données est requise.");
    this._data = data.map((r) => (Array.isArray(r) ? r.slice() : [r]));
    this._nrows = this._data.length; this._ncols = Math.max(...this._data.map((r) => r.length));
    for (const r of this._data) while (r.length < this._ncols) r.push("");
    const nc = this._ncols, nr = this._nrows;
    this._colSpec = o.colWidths == null ? new Array(nc).fill(null) : Array.isArray(o.colWidths) ? o.colWidths.slice() : new Array(nc).fill(o.colWidths);
    while (this._colSpec.length < nc) this._colSpec.push(null);
    this._rowSpec = o.rowHeights == null ? new Array(nr).fill(null) : Array.isArray(o.rowHeights) ? o.rowHeights.slice() : new Array(nr).fill(o.rowHeights);
    while (this._rowSpec.length < nr) this._rowSpec.push(null);
    this.repeatRows = o.repeatRows ?? 0; this.splitByRow = o.splitByRow ?? 1; this.hAlign = o.hAlign || "CENTER"; this.vAlign = o.vAlign || "MIDDLE";
    this.spaceBefore = o.spaceBefore ?? 0; this.spaceAfter = o.spaceAfter ?? 0;
    this._cmds = [];
    this.setStyle(o.style || []);
  }
  setStyle(style) {
    const cmds = style instanceof TableStyle ? style.getCommands() : Array.isArray(style) ? style : [];
    for (const c of cmds) this._cmds.push(c);
    return this;
  }
  get data() { return this._data; }

  // ———— résolution des commandes ————
  _idx(v, n) { return v < 0 ? n + v : v; }
  _range(start, stop) {
    const c0 = this._idx(start[0], this._ncols), r0 = this._idx(start[1], this._nrows), c1 = this._idx(stop[0], this._ncols), r1 = this._idx(stop[1], this._nrows);
    return { c0: Math.max(0, Math.min(c0, c1)), c1: Math.min(this._ncols - 1, Math.max(c0, c1)), r0: Math.max(0, Math.min(r0, r1)), r1: Math.min(this._nrows - 1, Math.max(r0, r1)) };
  }
  _resolve() {
    const nr = this._nrows, nc = this._ncols;
    this._cs = Array.from({ length: nr }, () => Array.from({ length: nc }, DEFAULT_CELL));
    this._spans = []; this._backs = []; this._h = new Map(); this._v = new Map();
    const setLine = (map, key, line) => map.set(key, line);
    for (const cmd of this._cmds) {
      const [name0, start, stop, ...args] = cmd; const name = String(name0).toUpperCase();
      if (!start || !stop) throw new PdfLabError(`Commande de table « ${name0} » incomplète (début et fin de plage attendus).`);
      const { c0, c1, r0, r1 } = this._range(start, stop);
      const each = (fn) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(this._cs[r][c], r, c); };
      switch (name) {
        case "FONT": each((s) => { s.fontName = args[0] ?? s.fontName; if (args[1] != null) { s.fontSize = args[1]; s.leading = args[2] ?? args[1] * 1.2; } }); break;
        case "FONTNAME": case "FACE": each((s) => { s.fontName = args[0]; }); break;
        case "FONTSIZE": case "SIZE": each((s) => { s.fontSize = args[0]; if (!s._leadSet) s.leading = args[0] * 1.2; }); break;
        case "LEADING": each((s) => { s.leading = args[0]; s._leadSet = true; }); break;
        case "TEXTCOLOR": case "TEXTCOLOUR": each((s) => { s.color = toColor(args[0]); }); break;
        case "ALIGN": case "ALIGNMENT": each((s) => { s.align = normAlign(args[0]); }); break;
        case "VALIGN": each((s) => { s.valign = normAlign(args[0]); }); break;
        case "LEFTPADDING": each((s) => { s.padL = args[0]; }); break;
        case "RIGHTPADDING": each((s) => { s.padR = args[0]; }); break;
        case "TOPPADDING": each((s) => { s.padT = args[0]; }); break;
        case "BOTTOMPADDING": each((s) => { s.padB = args[0]; }); break;
        case "PADDING": each((s) => { s.padL = s.padR = s.padT = s.padB = args[0]; }); break;
        case "BACKGROUND": case "BACKCOLOR": case "BACKCOLOUR": each((s) => { s.back = args[0] == null ? null : toColor(args[0]); }); break;
        case "ROWBACKGROUNDS": { const cols = args[0]; for (let r = r0; r <= r1; r++) { const col = cols[(r - r0) % cols.length]; for (let c = c0; c <= c1; c++) this._cs[r][c].back = col == null ? null : toColor(col); } break; }
        case "COLBACKGROUNDS": { const cols = args[0]; for (let c = c0; c <= c1; c++) { const col = cols[(c - c0) % cols.length]; for (let r = r0; r <= r1; r++) this._cs[r][c].back = col == null ? null : toColor(col); } break; }
        case "SPAN": this._spans.push({ c0, c1, r0, r1 }); break;
        case "NOSPLIT": case "ROUNDEDCORNERS": case "VALIGNMENT": break;
        default: {
          if (!["GRID", "BOX", "OUTLINE", "INNERGRID", "LINEBELOW", "LINEABOVE", "LINEBEFORE", "LINEAFTER", "INNERGRIDLINES"].includes(name)) throw new PdfLabError(`Commande de table inconnue : « ${name0} ».`);
          const line = { w: args[0] ?? 1, color: toColor(args[1] ?? colors.black), cap: typeof args[2] === "string" ? CAPS[args[2]] ?? 1 : args[2] ?? 1, dash: args[3] || null };
          const H = (r, c) => setLine(this._h, r + "," + c, line), V = (c, r) => setLine(this._v, c + "," + r, line);
          if (name === "GRID" || name === "BOX" || name === "OUTLINE") {
            for (let c = c0; c <= c1; c++) { H(r0, c); H(r1 + 1, c); }
            for (let r = r0; r <= r1; r++) { V(c0, r); V(c1 + 1, r); }
          }
          if (name === "GRID" || name === "INNERGRID") {
            for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { if (r > r0) H(r, c); if (c > c0) V(c, r); }
          }
          if (name === "LINEABOVE") for (let c = c0; c <= c1; c++) H(r0, c);
          if (name === "LINEBELOW") for (let c = c0; c <= c1; c++) H(r1 + 1, c);
          if (name === "LINEBEFORE") for (let r = r0; r <= r1; r++) V(c0, r);
          if (name === "LINEAFTER") for (let r = r0; r <= r1; r++) V(c1 + 1, r);
        }
      }
    }
    // cartographie des fusions
    this._spanAt = new Map();
    for (const s of this._spans) for (let r = s.r0; r <= s.r1; r++) for (let c = s.c0; c <= s.c1; c++) this._spanAt.set(r + "," + c, s);
  }

  // ———— mesure ————
  _cellKind(v) { return isFlowable(v) ? "f" : Array.isArray(v) && v.length && v.every(isFlowable) ? "fl" : "t"; }
  _textLines(v) { return String(v ?? "").split(/\r\n|\r|\n/); }
  _measureCell(r, c, availW) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v), iw = Math.max(1, availW - s.padL - s.padR);
    if (k === "t") {
      const lines = this._textLines(v), f = getFont(s.fontName);
      return { w: Math.max(0, ...lines.map((l) => f.stringWidth(l, s.fontSize))) + s.padL + s.padR, h: lines.length * s.leading + s.padT + s.padB, lines };
    }
    const list = k === "f" ? [v] : v; let h = 0, w = 0, prev = 0;
    list.forEach((f, i) => { const [fw, fh] = f.wrapOn(this.canv, iw, 1e9); const sb = i ? Math.max(f.getSpaceBefore() - prev, 0) : 0; h += sb + fh; w = Math.max(w, fw); prev = f.getSpaceAfter(); });
    return { w: w + s.padL + s.padR, h: h + s.padT + s.padB };
  }
  _naturalWidth(r, c) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v);
    if (k === "t") return this._measureCell(r, c, 1e9).w;
    const list = k === "f" ? [v] : v;
    return Math.max(...list.map((f) => (f instanceof Paragraph ? f.naturalWidth() : f.minWidth ? Math.max(f.minWidth(), f.width || 0, (f.wrapOn(this.canv, 1e9, 1e9) || [0])[0]) : 0))) + s.padL + s.padR;
  }
  _minWidth(r, c) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v);
    if (k === "t") return this._measureCell(r, c, 1e9).w;
    const list = k === "f" ? [v] : v;
    return Math.max(...list.map((f) => (f instanceof Paragraph ? f.minWidth() : f.minWidth ? f.minWidth() : 0))) + s.padL + s.padR;
  }
  wrap(availWidth, availHeight) {
    this._resolve();
    const nr = this._nrows, nc = this._ncols;
    // largeurs
    const nat = new Array(nc).fill(0), min = new Array(nc).fill(0);
    const widths = this._colSpec.map((w) => (typeof w === "string" && w.endsWith("%") ? (availWidth * parseFloat(w)) / 100 : w));
    for (let c = 0; c < nc; c++) if (widths[c] == null) {
      for (let r = 0; r < nr; r++) { if (this._spanAt.has(r + "," + c)) continue; nat[c] = Math.max(nat[c], this._naturalWidth(r, c)); min[c] = Math.max(min[c], this._minWidth(r, c)); }
    }
    const fixed = widths.reduce((a, w) => a + (w ?? 0), 0);
    const auto = widths.map((w, c) => (w == null ? c : -1)).filter((c) => c >= 0);
    if (auto.length) {
      const room = availWidth - fixed, natSum = auto.reduce((a, c) => a + nat[c], 0);
      if (natSum <= room) auto.forEach((c) => { widths[c] = nat[c]; });
      else {
        const minSum = auto.reduce((a, c) => a + Math.min(min[c], nat[c]), 0);
        if (minSum >= room) auto.forEach((c) => { widths[c] = Math.min(min[c], nat[c]) * (room / minSum); });
        else { const t = (room - minSum) / Math.max(1e-9, natSum - minSum); auto.forEach((c) => { const lo = Math.min(min[c], nat[c]); widths[c] = lo + (nat[c] - lo) * t; }); }
      }
    }
    this._cw = widths;
    // hauteurs
    const heights = this._rowSpec.map((h) => h);
    const need = new Array(nr).fill(0);
    const spanNeeds = [];
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const sp = this._spanAt.get(r + "," + c);
      if (sp && (sp.r0 !== r || sp.c0 !== c)) continue;
      const cw = sp ? widths.slice(sp.c0, sp.c1 + 1).reduce((a, b) => a + b, 0) : widths[c];
      const m = this._measureCell(r, c, cw);
      if (sp && sp.r1 > sp.r0) spanNeeds.push({ sp, h: m.h }); else need[r] = Math.max(need[r], m.h);
    }
    for (let r = 0; r < nr; r++) if (heights[r] == null) heights[r] = need[r];
    for (const { sp, h } of spanNeeds) { const cur = heights.slice(sp.r0, sp.r1 + 1).reduce((a, b) => a + b, 0); if (h > cur) heights[sp.r1] += h - cur; }
    // lignes fusionnées sur une seule rangée mais plus hautes que la ligne : déjà couvert par need[r]
    this._rh = heights;
    this.width = widths.reduce((a, b) => a + b, 0); this.height = heights.reduce((a, b) => a + b, 0);
    return [this.width, this.height];
  }

  // ———— découpe ————
  split(availWidth, availHeight) {
    if (!this.splitByRow) return [];
    if (!this._rh || this._availW !== availWidth) { this.wrap(availWidth, availHeight); this._availW = availWidth; }
    const rep = this.repeatRows, nr = this._nrows;
    let used = 0, n = 0;
    for (let r = 0; r < nr; r++) { if (used + this._rh[r] > availHeight + 0.01) break; used += this._rh[r]; n++; }
    if (n >= nr) return [];
    const crosses = (k) => this._spans.some((s) => s.r0 < k && s.r1 >= k);
    while (n > rep && crosses(n)) n--;
    if (n <= rep) return [];
    const head = Array.from({ length: rep }, (_, i) => i);
    const a = this._sub(Array.from({ length: n }, (_, i) => i));
    const b = this._sub([...head, ...Array.from({ length: nr - n }, (_, i) => n + i)]);
    return [a, b];
  }
  _sub(rows) {
    const t = Object.create(Table.prototype);
    Object.assign(t, { width: 0, height: 0, hAlign: this.hAlign, vAlign: this.vAlign, spaceBefore: this.spaceBefore, spaceAfter: this.spaceAfter, keepWithNext: false, canv: this.canv, repeatRows: this.repeatRows, splitByRow: this.splitByRow });
    t._data = rows.map((r) => this._data[r]); t._nrows = rows.length; t._ncols = this._ncols;
    t._colSpec = this._cw.slice(); t._rowSpec = rows.map((r) => this._rh[r]);
    const pos = new Map(rows.map((old, i) => [old, i]));
    t._cmds = [];
    for (const cmd of this._cmds) {
      const [name, start, stop, ...args] = cmd; const R = this._range(start, stop);
      const mapped = []; for (let r = R.r0; r <= R.r1; r++) if (pos.has(r)) mapped.push(pos.get(r));
      mapped.sort((x, y) => x - y);
      let i = 0;
      while (i < mapped.length) { let j = i; while (j + 1 < mapped.length && mapped[j + 1] === mapped[j] + 1) j++; t._cmds.push([name, [R.c0, mapped[i]], [R.c1, mapped[j]], ...args]); i = j + 1; }
    }
    return t;
  }

  // ———— dessin ————
  draw() {
    const c = this.canv, nr = this._nrows, nc = this._ncols, cw = this._cw, rh = this._rh, H = this.height;
    const xs = [0]; for (let i = 0; i < nc; i++) xs.push(xs[i] + cw[i]);
    const ys = [H]; for (let i = 0; i < nr; i++) ys.push(ys[i] - rh[i]);   // ys[r] = haut de la ligne r
    const box = (r, col) => { const sp = this._spanAt.get(r + "," + col); if (sp) return { r0: sp.r0, r1: sp.r1, c0: sp.c0, c1: sp.c1 }; return { r0: r, r1: r, c0: col, c1: col }; };
    // fonds
    for (let r = 0; r < nr; r++) for (let col = 0; col < nc; col++) {
      const sp = this._spanAt.get(r + "," + col); if (sp && (sp.r0 !== r || sp.c0 !== col)) continue;
      const s = this._cs[r][col]; if (!s.back) continue;
      const b = box(r, col);
      c.saveState(); c.setFillColor(s.back); c.rect(xs[b.c0], ys[b.r1 + 1], xs[b.c1 + 1] - xs[b.c0], ys[b.r0] - ys[b.r1 + 1], 0, 1); c.restoreState();
    }
    // contenus
    for (let r = 0; r < nr; r++) for (let col = 0; col < nc; col++) {
      const sp = this._spanAt.get(r + "," + col); if (sp && (sp.r0 !== r || sp.c0 !== col)) continue;
      const v = this._data[r][col]; if (v === null || v === undefined || v === "") continue;
      const s = this._cs[r][col], b = box(r, col), x0 = xs[b.c0], x1 = xs[b.c1 + 1], yTop = ys[b.r0], yBot = ys[b.r1 + 1];
      const innerW = x1 - x0 - s.padL - s.padR, innerH = yTop - yBot - s.padT - s.padB;
      const k = this._cellKind(v);
      if (k === "t") {
        const lines = this._textLines(v), f = getFont(s.fontName), [asc, desc] = f.getAscentDescent(s.fontSize);
        const blockH = lines.length * s.leading;
        const off = s.valign === "TOP" ? 0 : s.valign === "MIDDLE" ? (innerH - blockH) / 2 : innerH - blockH;
        const top = yTop - s.padT - Math.max(0, off);
        c.saveState(); c.setFont(s.fontName, s.fontSize, s.leading); c.setFillColor(s.color);
        lines.forEach((ln, i) => {
          const lineTop = top - i * s.leading, base = lineTop - (s.leading - (asc - desc)) / 2 - asc;
          const w = f.stringWidth(ln, s.fontSize);
          let x = x0 + s.padL;
          if (s.align === "CENTER" || s.align === "CENTRE") x += (innerW - w) / 2; else if (s.align === "RIGHT" || s.align === "DECIMAL") x += innerW - w;
          c.drawString(x, base, ln);
        });
        c.restoreState();
      } else {
        const list = k === "f" ? [v] : v; let total = 0, prev = 0;
        const items = list.map((f, i) => { const [fw, fh] = f.wrapOn(c, innerW, 1e9); const sb = i ? Math.max(f.getSpaceBefore() - prev, 0) : 0; const it = { f, fw, fh, sb, y: total + sb }; total += sb + fh; prev = f.getSpaceAfter(); return it; });
        const off = s.valign === "TOP" ? 0 : s.valign === "MIDDLE" ? (innerH - total) / 2 : innerH - total;
        const top = yTop - s.padT - Math.max(0, off);
        for (const it of items) {
          let x = x0 + s.padL;
          const a = s.align; if (a === "CENTER" || a === "CENTRE") x += (innerW - it.fw) / 2; else if (a === "RIGHT") x += innerW - it.fw;
          it.f.drawOn(c, x, top - it.y - it.fh);
        }
      }
    }
    // lignes
    const skipH = (r, col) => { const a = this._spanAt.get((r - 1) + "," + col), b = this._spanAt.get(r + "," + col); return a && a === b; };
    const skipV = (col, r) => { const a = this._spanAt.get(r + "," + (col - 1)), b = this._spanAt.get(r + "," + col); return a && a === b; };
    const same = (a, b) => a.w === b.w && a.cap === b.cap && a.color.equals(b.color) && String(a.dash) === String(b.dash);
    c.saveState();
    const stroke = (ln, x1, y1, x2, y2) => { c.setLineWidth(ln.w); c.setStrokeColor(ln.color); c.setLineCap(ln.cap); c.setDash(ln.dash || []); c.line(x1, y1, x2, y2); };
    for (let r = 0; r <= nr; r++) {
      let col = 0;
      while (col < nc) {
        const ln = this._h.get(r + "," + col);
        if (!ln || skipH(r, col)) { col++; continue; }
        let e = col; while (e + 1 < nc && this._h.get(r + "," + (e + 1)) && !skipH(r, e + 1) && same(this._h.get(r + "," + (e + 1)), ln)) e++;
        stroke(ln, xs[col], ys[r], xs[e + 1], ys[r]); col = e + 1;
      }
    }
    for (let col = 0; col <= nc; col++) {
      let r = 0;
      while (r < nr) {
        const ln = this._v.get(col + "," + r);
        if (!ln || skipV(col, r)) { r++; continue; }
        let e = r; while (e + 1 < nr && this._v.get(col + "," + (e + 1)) && !skipV(col, e + 1) && same(this._v.get(col + "," + (e + 1)), ln)) e++;
        stroke(ln, xs[col], ys[r], xs[col], ys[e + 1]); r = e + 1;
      }
    }
    c.restoreState();
  }
}

/** Raccourci : tableau de listes déjà en Paragraph pour une colonne de texte long. */
function paragraphCells(rows, style) { return rows.map((r) => r.map((v) => (typeof v === "string" ? new Paragraph(v, style) : v))); }

return { Table, paragraphCells };
})();

// ───── doctemplate.mjs ─────
const __m_doctemplate = (() => {
// pdfLab — modèles de document (équivalent de reportlab.platypus.doctemplate) : Frame, PageTemplate, BaseDocTemplate,
// SimpleDocTemplate, TableOfContents. Le moteur répartit les « flowables » dans les cadres, page après page.
const { PdfLabError, LayoutError, fmt } = __m_utils;
const { toColor, colors } = __m_colors;
const { A4, inch, resolvePageSize } = __m_units;
const { Canvas } = __m_canvas;
const { getFont } = __m_fonts;
const { Flowable, PageBreak, FrameBreak, CondPageBreak, NextPageTemplate, Indenter, ActionFlowable, KeepTogether } = __m_flowables;
const { Paragraph } = __m_paragraph;
const { ParagraphStyle, getSampleStyleSheet } = __m_styles;
const FUZZ = 1e-6 + 0.01;
const isControl = (f) => f instanceof PageBreak || f instanceof FrameBreak || f instanceof CondPageBreak || f instanceof NextPageTemplate || f instanceof Indenter || f instanceof ActionFlowable;

class Frame {
  constructor(x1, y1, width, height, { leftPadding = 6, bottomPadding = 6, rightPadding = 6, topPadding = 6, id = null, showBoundary = 0 } = {}) {
    Object.assign(this, { _x1: x1, _y1: y1, _width: width, _height: height, _leftPadding: leftPadding, _bottomPadding: bottomPadding, _rightPadding: rightPadding, _topPadding: topPadding, id, showBoundary });
    this._geom();
    this._reset();
  }
  _geom() {
    this._x1p = this._x1 + this._leftPadding; this._y1p = this._y1 + this._bottomPadding;
    this._aW = this._width - this._leftPadding - this._rightPadding; this._aH = this._height - this._bottomPadding - this._topPadding;
  }
  _reset() { this._y = this._y1 + this._height - this._topPadding; this._atTop = true; this._prevASpace = 0; this.leftExtra = 0; this.rightExtra = 0; }
  get availableWidth() { return this._aW - this.leftExtra - this.rightExtra; }
  get availableHeight() { return this._y - this._y1p; }
  _spaceBefore(f) { return this._atTop ? 0 : Math.max(f.getSpaceBefore() - this._prevASpace, 0); }
  /** Place le flowable s'il tient ; renvoie true si dessiné. */
  add(f, canv, trySplit = false) {
    const s = this._spaceBefore(f), aW = this.availableWidth, avail = this._y - this._y1p - s;
    if (avail <= 0) return false;
    const [w, h] = f.wrapOn(canv, aW, avail);
    const bottom = this._y - s - h;
    if (bottom < this._y1p - FUZZ) {
      if (!trySplit && (h > this._aH + FUZZ || w > aW + FUZZ) && this._atTop && !f.split) throw new LayoutError(`Élément trop grand (${fmt(w)} × ${fmt(h)}) pour le cadre (${fmt(aW)} × ${fmt(this._aH)}).`);
      return false;
    }
    f.drawOn(canv, this._x1p + this.leftExtra, bottom, aW - w);
    this._lastTop = this._y - s; this._lastBottom = bottom;
    this._y = bottom - f.getSpaceAfter(); this._prevASpace = f.getSpaceAfter(); this._atTop = false;
    return true;
  }
  split(f, canv) {
    const s = this._spaceBefore(f), aW = this.availableWidth, avail = this._y - this._y1p - s;
    if (avail <= 0) return [];
    f.wrapOn(canv, aW, avail);
    return f.split(aW, avail) || [];
  }
  drawBoundary(canv) {
    canv.saveState(); canv.setStrokeColor(colors.red); canv.setLineWidth(0.5); canv.rect(this._x1, this._y1, this._width, this._height, 1, 0);
    canv.setStrokeColor(colors.lightgrey); canv.rect(this._x1p, this._y1p, this._aW, this._aH, 1, 0); canv.restoreState();
  }
}

class PageTemplate {
  constructor(id = null, frames = [], onPage = null, onPageEnd = null, pagesize = null, autoNextPageTemplate = null) {
    this.id = id; this.frames = Array.isArray(frames) ? frames : [frames]; this.onPage = onPage; this.onPageEnd = onPageEnd;
    this.pagesize = pagesize ? resolvePageSize(pagesize) : null; this.autoNextPageTemplate = autoNextPageTemplate;
  }
}

function flatten(list, out = []) { for (const x of list) { if (Array.isArray(x)) flatten(x, out); else if (x) out.push(x); } return out; }

class BaseDocTemplate {
  constructor(filename = "document.pdf", options = {}) {
    const o = { pagesize: A4, leftMargin: inch, rightMargin: inch, topMargin: inch, bottomMargin: inch, showBoundary: 0, allowSplitting: true, ...options };
    this.filename = filename; this.pagesize = resolvePageSize(o.pagesize);
    this.leftMargin = o.leftMargin; this.rightMargin = o.rightMargin; this.topMargin = o.topMargin; this.bottomMargin = o.bottomMargin;
    this.showBoundary = o.showBoundary; this.allowSplitting = o.allowSplitting; this.autoOutline = !!o.autoOutline;
    this.title = o.title || ""; this.author = o.author || ""; this.subject = o.subject || ""; this.creator = o.creator || ""; this.keywords = o.keywords || "";
    this.encrypt = o.encrypt || null; this.invariant = !!o.invariant; this.pageCompression = o.pageCompression ?? true; this.pageTemplates = [];
    this.page = 0; this._listeners = []; this._tocs = [];
    if (o.pageTemplates) this.addPageTemplates(o.pageTemplates);
    this._userHooks = { afterFlowable: o.afterFlowable, afterPage: o.afterPage, beforePage: o.beforePage };
  }
  get width() { return this.pagesize[0] - this.leftMargin - this.rightMargin; }
  get height() { return this.pagesize[1] - this.topMargin - this.bottomMargin; }
  addPageTemplates(t) { for (const x of Array.isArray(t) ? t : [t]) this.pageTemplates.push(x); return this; }
  // crochets surchargeables
  beforeDocument() {} afterDocument() {} beforePage() {} afterPage() {}
  afterFlowable(flowable) {}
  /** Signale un événement (ex. « TOCEntry ») aux sommaires. */
  notify(kind, payload) { for (const t of this._tocs) t.notify(kind, payload); }

  _openPage() {
    const doc = this, canv = this.canv;
    doc.page++;
    const pt = doc._pickTemplate();
    doc.pageTemplate = pt; doc._frameIndex = 0; doc._count = 0;
    canv.setPageSize(pt.pagesize || doc.pagesize);
    for (const f of pt.frames) f._reset();
    doc._pageOpen = true;
    doc.beforePage(); if (doc._userHooks.beforePage) doc._userHooks.beforePage(canv, doc);
    if (pt.onPage) pt.onPage(canv, doc);
    if (doc.showBoundary || pt.frames.some((f) => f.showBoundary)) for (const f of pt.frames) if (doc.showBoundary || f.showBoundary) f.drawBoundary(canv);
    if (pt.autoNextPageTemplate && !doc._nextPT) doc._nextPT = pt.autoNextPageTemplate;
  }
  _pickTemplate() {
    const list = this.pageTemplates; if (!list.length) throw new PdfLabError("Aucun PageTemplate défini.");
    if (this._nextPT !== undefined && this._nextPT !== null) {
      const want = this._nextPT; this._nextPT = null;
      const t = typeof want === "number" ? list[want] : list.find((p) => p.id === want);
      if (!t) throw new PdfLabError(`PageTemplate « ${want} » introuvable.`);
      return t;
    }
    return this.page === 1 || !this.pageTemplate ? list[0] : this.pageTemplate;
  }
  _closePage() {
    if (!this._pageOpen) return;
    const doc = this, pt = doc.pageTemplate;
    doc.afterPage(); if (doc._userHooks.afterPage) doc._userHooks.afterPage(doc.canv, doc);
    if (pt.onPageEnd) pt.onPageEnd(doc.canv, doc);
    doc.canv.showPage(); doc._pageOpen = false;
  }
  _newPage() { this._closePage(); this._openPage(); }
  get frame() { return this.pageTemplate.frames[this._frameIndex]; }
  _nextFrame() { if (this._frameIndex + 1 < this.pageTemplate.frames.length) this._frameIndex++; else this._newPage(); }

  _groupKeepWithNext(story) {
    const out = [];
    for (let i = 0; i < story.length; i++) {
      const f = story[i];
      if (f.keepWithNext && i + 1 < story.length) {
        const group = [f]; let j = i;
        while (story[j].keepWithNext && j + 1 < story.length) { group.push(story[++j]); }
        out.push(new KeepTogether(group)); i = j;
      } else out.push(f);
    }
    return out;
  }

  /** Construit le PDF et renvoie ses octets (Uint8Array). */
  build(flowables, onFirstPage = null, onLaterPages = null, canvasmaker = Canvas) {
    if (!this.pageTemplates.length) throw new PdfLabError("build() : aucun PageTemplate.");
    this._buildHooks = { onFirstPage, onLaterPages };
    const story = this._groupKeepWithNext(flatten(Array.isArray(flowables) ? flowables : [flowables]));
    const canv = new canvasmaker(this.filename, { pagesize: this.pagesize, pageCompression: this.pageCompression, invariant: this.invariant, encrypt: this.encrypt, title: this.title, author: this.author, subject: this.subject, creator: this.creator });
    this.canv = canv; this.page = 0; this._pageOpen = false; this._nextPT = null; this.pageTemplate = null;
    if (this.title) canv.setTitle(this.title); if (this.author) canv.setAuthor(this.author); if (this.subject) canv.setSubject(this.subject);
    if (this.keywords) canv.setKeywords(this.keywords); if (this.creator) canv.setCreator(this.creator);
    this.beforeDocument();
    this._openPage();
    while (story.length) this._handle(story.shift(), story);
    if (this._pageOpen) this._closePage();
    this.afterDocument();
    return canv.save();
  }

  _handle(f, story) {
    const doc = this;
    if (f instanceof NextPageTemplate) { doc._nextPT = f.pt; return; }
    if (f instanceof Indenter) { doc.frame.leftExtra += f.left; doc.frame.rightExtra += f.right; return; }
    if (f instanceof ActionFlowable) { f.action(doc.canv, doc); return; }
    if (f instanceof PageBreak) { if (doc._count > 0 || !doc.frame._atTop) doc._newPage(); return; }
    if (f instanceof FrameBreak) { if (!doc.frame._atTop) doc._nextFrame(); return; }
    if (f instanceof CondPageBreak) { if (!doc.frame._atTop && doc.frame.availableHeight < f.height) doc._nextFrame(); return; }
    for (let guard = 0; guard < 10000; guard++) {
      const frame = doc.frame;
      if (frame.add(f, doc.canv)) { doc._count++; doc._after(f, frame); return; }
      const S = doc.allowSplitting ? frame.split(f, doc.canv) : [];
      if (S.length) {
        if (isControl(S[0])) { story.unshift(...S); return; }
        const first = S[0];
        if (frame.add(first, doc.canv, true)) { doc._count++; doc._after(first, frame); story.unshift(...S.slice(1)); doc._nextFrame(); return; }
      }
      if (frame._atTop) {
        const [w, h] = f.wrapOn(doc.canv, frame.availableWidth, 1e9);
        if (h === 0 && w === 0) return;
        throw new LayoutError(`Élément « ${f.constructor.name} » trop grand pour la page ${doc.page} (${fmt(w)} × ${fmt(h)} pour un cadre de ${fmt(frame.availableWidth)} × ${fmt(frame._aH)}).`);
      }
      doc._nextFrame();
    }
    throw new LayoutError("Mise en page impossible (boucle).");
  }
  _after(f, frame) {
    this._lastFlowableTop = frame._lastTop;
    if (this.autoOutline) {
      const paras = f instanceof Paragraph ? [f] : f instanceof KeepTogether ? f._content.filter((x) => x instanceof Paragraph) : [];
      for (const p of paras) {
        const m = /^Heading([1-6])$/.exec((p.style && p.style.name) || "");
        if (!m) continue;
        this._hseq = (this._hseq || 0) + 1;
        const key = `h${this._hseq}_p${this.page}`, text = p.getPlainText(), lvl = Number(m[1]) - 1;
        this.canv.bookmarkHorizontal(key, frame._x1p, frame._lastTop, null); this.canv.addOutlineEntry(text, key, lvl, false);
        this.notify("TOCEntry", [lvl, text, this.page, key]);
      }
    }
    this.afterFlowable(f); if (this._userHooks.afterFlowable) this._userHooks.afterFlowable(f, this);
  }
  /** Génère plusieurs passes (sommaire) jusqu'à stabilité, puis renvoie les octets du PDF. */
  multiBuild(flowables, maxPasses = 4, ...args) {
    const story = flatten(Array.isArray(flowables) ? flowables : [flowables]);
    this._tocs = story.filter((f) => f instanceof TableOfContents);
    let bytes = null, prev = null;
    for (let pass = 0; pass < maxPasses; pass++) {
      for (const t of this._tocs) t.beginPass();
      this._hseq = 0;
      const copy = story.map((f) => f);
      bytes = this.build(copy, ...args);
      const sig = JSON.stringify(this._tocs.map((t) => t._next));
      for (const t of this._tocs) t.endPass();
      if (sig === prev) break; prev = sig;
    }
    return bytes;
  }
}

class SimpleDocTemplate extends BaseDocTemplate {
  constructor(filename = "document.pdf", options = {}) {
    super(filename, options);
    this._simple = true;
  }
  build(flowables, onFirstPage = null, onLaterPages = null, canvasmaker = Canvas) {
    if (!this.pageTemplates.length) {
      const mk = () => [new Frame(this.leftMargin, this.bottomMargin, this.pagesize[0] - this.leftMargin - this.rightMargin, this.pagesize[1] - this.topMargin - this.bottomMargin, { id: "normal" })];
      this._autoTemplates = true;
      this.pageTemplates = [new PageTemplate("First", mk(), (c, d) => onFirstPage && onFirstPage(c, d), null, null, "Later"), new PageTemplate("Later", mk(), (c, d) => onLaterPages && onLaterPages(c, d))];
    } else if (this._autoTemplates) { const [first, later] = this.pageTemplates; first.onPage = (c, d) => onFirstPage && onFirstPage(c, d); later.onPage = (c, d) => onLaterPages && onLaterPages(c, d); }
    return super.build(flowables, onFirstPage, onLaterPages, canvasmaker);
  }
}

/** Ligne de sommaire : texte, points de conduite, numéro de page (cliquable). */
class TOCLine extends Flowable {
  constructor(text, page, key, style, indent) { super(); Object.assign(this, { text, page, key, style, indent }); }
  getSpaceBefore() { return this.style.spaceBefore || 0; } getSpaceAfter() { return this.style.spaceAfter || 0; }
  wrap(aw) { this.width = aw; this.height = this.style.leading; return [aw, this.height]; }
  draw() {
    const c = this.canv, s = this.style, f = getFont(s.fontName), pg = String(this.page), pw = f.stringWidth(pg, s.fontSize), W = this.width;
    c.setFont(s.fontName, s.fontSize); c.setFillColor(s.textColor);
    const [asc] = f.getAscentDescent(s.fontSize), y = this.height - asc - (this.height - s.fontSize) / 2 + 1;
    let t = this.text; const maxW = W - this.indent - pw - 18;
    while (t.length > 1 && f.stringWidth(t, s.fontSize) > maxW) t = t.slice(0, -1);
    if (t !== this.text) t = t.slice(0, -1) + "…";
    c.drawString(this.indent, y, t); c.drawRightString(W, y, pg);
    const tw = f.stringWidth(t, s.fontSize), dot = f.stringWidth(". ", s.fontSize);
    let x = this.indent + tw + 6; const end = W - pw - 6;
    const dots = []; for (; x + dot < end; x += dot) dots.push(". ");
    if (dots.length) { c.setFillColor(colors.grey); c.drawString(end - dot * dots.length, y, dots.join("")); }
    if (this.key) c.linkRect("", this.key, [0, 0, W, this.height], true);
  }
}

/** Sommaire : à utiliser avec doc.multiBuild(story) ; les titres Heading1–6 y sont ajoutés si doc.autoOutline est actif. */
class TableOfContents extends Flowable {
  constructor({ levelStyles = null, title = null } = {}) {
    super(); this.entries = []; this._next = [];
    const base = getSampleStyleSheet().Normal;
    this.levelStyles = levelStyles || [0, 1, 2].map((i) => base.clone({ fontSize: i === 0 ? 11 : 10, leading: i === 0 ? 17 : 15, fontName: i === 0 ? "Helvetica-Bold" : "Helvetica", leftIndent: 0 }, "TOC" + i));
    this.isTOC = true;
  }
  beginPass() { this._next = []; }
  endPass() { this.entries = this._next; }
  notify(kind, payload) { if (kind === "TOCEntry") this._next.push(payload); }
  _lines() { return this.entries.map(([lvl, text, page, key]) => new TOCLine(text, page, key, this.levelStyles[Math.min(lvl, this.levelStyles.length - 1)], 14 * lvl)); }
  wrap(aw, ah) { this._ls = this._lines(); let h = 0; for (const l of this._ls) h += l.wrapOn(this.canv, aw, ah)[1]; this.width = aw; this.height = h; return [aw, h]; }
  split(aw, ah) {
    this.wrap(aw, ah); if (this.height <= ah) return [];
    let h = 0, k = 0; while (k < this._ls.length && h + this._ls[k].style.leading <= ah) { h += this._ls[k].style.leading; k++; }
    if (k === 0 || k >= this._ls.length) return [];
    return [...this._ls.slice(0, k), ...this._ls.slice(k)].reduce((acc, l, i) => (i === 0 ? [[l]] : (i < k ? (acc[0].push(l), acc) : (acc[1] = acc[1] || [], acc[1].push(l), acc))), []).map((arr) => new KeepTogetherLines(arr));
  }
  draw() { let y = this.height; for (const l of this._ls) { y -= l.height; l.drawOn(this.canv, 0, y); } }
}
class KeepTogetherLines extends Flowable {
  constructor(lines) { super(); this.lines = lines; }
  wrap(aw) { let h = 0; for (const l of this.lines) h += l.wrapOn(this.canv, aw, 1e9)[1]; this.width = aw; this.height = h; return [aw, h]; }
  draw() { let y = this.height; for (const l of this.lines) { y -= l.height; l.drawOn(this.canv, 0, y); } }
}

return { Frame, PageTemplate, BaseDocTemplate, SimpleDocTemplate, TableOfContents };
})();

// ───── graphics.mjs ─────
const __m_graphics = (() => {
// pdfLab — graphiques vectoriels (équivalent de reportlab.graphics) : Drawing, formes, histogrammes, courbes, secteurs.
const { PdfLabError, toRad } = __m_utils;
const { toColor, colors, Color } = __m_colors;
const { Flowable } = __m_flowables;
const { getFont } = __m_fonts;
const DEFAULT_PALETTE = ["#2563eb", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"].map((h) => toColor(h));

class Shape {
  constructor(props = {}) { this.fillColor = colors.black; this.strokeColor = colors.black; this.strokeWidth = 1; this.strokeDashArray = null; Object.assign(this, props); }
  _style(c) {
    const fill = this.fillColor != null, stroke = this.strokeColor != null && this.strokeWidth > 0;
    if (fill) c.setFillColor(this.fillColor); if (stroke) { c.setStrokeColor(this.strokeColor); c.setLineWidth(this.strokeWidth); c.setDash(this.strokeDashArray || []); }
    return [stroke ? 1 : 0, fill ? 1 : 0];
  }
  render(c) { c.saveState(); this.draw(c); c.restoreState(); }
}
class Rect extends Shape { constructor(x, y, width, height, props = {}) { super({ fillColor: colors.white, ...props }); Object.assign(this, { x, y, width, height, rx: props.rx || 0 }); } draw(c) { const [s, f] = this._style(c); if (this.rx) c.roundRect(this.x, this.y, this.width, this.height, this.rx, s, f); else c.rect(this.x, this.y, this.width, this.height, s, f); } }
class Circle extends Shape { constructor(cx, cy, r, props = {}) { super(props); Object.assign(this, { cx, cy, r }); } draw(c) { const [s, f] = this._style(c); c.circle(this.cx, this.cy, this.r, s, f); } }
class Ellipse extends Shape { constructor(cx, cy, rx, ry, props = {}) { super(props); Object.assign(this, { cx, cy, rx, ry }); } draw(c) { const [s, f] = this._style(c); c.ellipse(this.cx - this.rx, this.cy - this.ry, this.cx + this.rx, this.cy + this.ry, s, f); } }
class Line extends Shape { constructor(x1, y1, x2, y2, props = {}) { super({ fillColor: null, ...props }); Object.assign(this, { x1, y1, x2, y2 }); } draw(c) { this._style(c); c.line(this.x1, this.y1, this.x2, this.y2); } }
class PolyLine extends Shape { constructor(points, props = {}) { super({ fillColor: null, ...props }); this.points = points; } draw(c) { this._style(c); const p = c.beginPath(); this.points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); c.drawPath(p, 1, 0); } }
class Polygon extends Shape { constructor(points, props = {}) { super(props); this.points = points; } draw(c) { const [s, f] = this._style(c); const p = c.beginPath(); this.points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.close(); c.drawPath(p, s, f); } }
class Wedge extends Shape { constructor(cx, cy, r, startAngle, endAngle, props = {}) { super(props); Object.assign(this, { cx, cy, r, startAngle, endAngle }); } draw(c) { const [s, f] = this._style(c); c.wedge(this.cx - this.r, this.cy - this.r, this.cx + this.r, this.cy + this.r, this.startAngle, this.endAngle - this.startAngle, s, f); } }
class StringShape extends Shape {
  constructor(x, y, text, props = {}) { super({ fontName: "Helvetica", fontSize: 10, textAnchor: "start", ...props }); Object.assign(this, { x, y, text: String(text) }); }
  draw(c) { c.setFillColor(this.fillColor || colors.black); c.setFont(this.fontName, this.fontSize); const t = this.text; if (this.textAnchor === "middle") c.drawCentredString(this.x, this.y, t); else if (this.textAnchor === "end") c.drawRightString(this.x, this.y, t); else c.drawString(this.x, this.y, t); }
}
class Group { constructor(...shapes) { this.shapes = shapes; this.transform = null; } add(s) { this.shapes.push(s); return this; } render(c) { c.saveState(); if (this.transform) c.transform(...this.transform); for (const s of this.shapes) s.render(c); c.restoreState(); } }

function niceScale(min, max, ticks = 5) {
  if (max === min) { max = min + 1; }
  const raw = (max - min) / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step };
}
const numFmt = (v) => (Math.abs(v) >= 1000 ? v.toLocaleString("fr-FR").replace(/ | /g, " ") : String(Math.round(v * 100) / 100));

class Chart extends Shape {
  constructor(props = {}) { super({ x: 0, y: 0, width: 300, height: 150, data: [[]], categoryNames: [], colors: DEFAULT_PALETTE, fontName: "Helvetica", fontSize: 8, valueMin: null, valueMax: null, valueStep: null, showValues: false, legend: null, strokeColor: null, ...props }); }
  _color(i) { return toColor(this.colors[i % this.colors.length]); }
  _axes(c, horizontalBase = true) {
    const all = this.data.flat(), lo = Math.min(0, ...all), hi = Math.max(...all, 0);
    const sc = niceScale(this.valueMin ?? lo, this.valueMax ?? hi); if (this.valueStep) sc.step = this.valueStep;
    return sc;
  }
  _legend(c) {
    if (!this.legend || !this.legend.length) return;
    c.setFont(this.fontName, this.fontSize); let x = this.x;
    this.legend.forEach((l, i) => { c.setFillColor(this._color(i)); c.rect(x, this.y + this.height + 6, 7, 7, 0, 1); c.setFillColor(colors.black); c.drawString(x + 10, this.y + this.height + 6, String(l)); x += 18 + c.stringWidth(String(l)); });
  }
}

class VerticalBarChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length)), series = this.data.length;
    const pad = 28, plotX = x + pad, plotW = W - pad, plotY = y + 14, plotH = H - 14;
    const yv = (v) => plotY + ((v - sc.min) / (sc.max - sc.min)) * plotH;
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(plotX, yv(v), plotX + plotW, yv(v)); c.setFillColor(colors.grey); c.drawRightString(plotX - 4, yv(v) - 2.5, numFmt(v)); }
    const group = plotW / n, bw = (group * 0.7) / series;
    this.data.forEach((s, si) => s.forEach((v, i) => {
      const bx = plotX + i * group + group * 0.15 + si * bw, y0 = yv(Math.max(0, sc.min)), y1 = yv(v);
      c.setFillColor(this._color(si)); c.rect(bx, Math.min(y0, y1), bw, Math.abs(y1 - y0), 0, 1);
      if (this.showValues) { c.setFillColor(colors.black); c.drawCentredString(bx + bw / 2, (v >= 0 ? y1 + 2 : y1 - 9), numFmt(v)); }
    }));
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawCentredString(plotX + i * group + group / 2, y + 3, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX + plotW, plotY); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
class HorizontalBarChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length)), series = this.data.length;
    const lab = Math.max(20, ...this.categoryNames.map((s) => c.stringWidth(String(s), this.fontName, this.fontSize))) + 6;
    const plotX = x + lab, plotW = W - lab - 6, plotY = y + 12, plotH = H - 12, xv = (v) => plotX + ((v - sc.min) / (sc.max - sc.min)) * plotW;
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(xv(v), plotY, xv(v), plotY + plotH); c.setFillColor(colors.grey); c.drawCentredString(xv(v), y + 2, numFmt(v)); }
    const group = plotH / n, bh = (group * 0.7) / series;
    this.data.forEach((s, si) => s.forEach((v, i) => {
      const by = plotY + plotH - (i + 1) * group + group * 0.15 + (series - 1 - si) * bh;
      c.setFillColor(this._color(si)); c.rect(xv(Math.max(0, sc.min)), by, xv(v) - xv(Math.max(0, sc.min)), bh, 0, 1);
      if (this.showValues) { c.setFillColor(colors.black); c.drawString(xv(v) + 3, by + bh / 2 - 2.5, numFmt(v)); }
    }));
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawRightString(plotX - 4, plotY + plotH - (i + 1) * group + group / 2 - 2.5, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
class LineChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length));
    const pad = 28, plotX = x + pad, plotW = W - pad - 6, plotY = y + 14, plotH = H - 14, yv = (v) => plotY + ((v - sc.min) / (sc.max - sc.min)) * plotH;
    const xv = (i) => plotX + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(plotX, yv(v), plotX + plotW, yv(v)); c.setFillColor(colors.grey); c.drawRightString(plotX - 4, yv(v) - 2.5, numFmt(v)); }
    this.data.forEach((s, si) => {
      c.setStrokeColor(this._color(si)); c.setLineWidth(1.6); c.setLineJoin(1);
      const p = c.beginPath(); s.forEach((v, i) => (i ? p.lineTo(xv(i), yv(v)) : p.moveTo(xv(i), yv(v)))); c.drawPath(p, 1, 0);
      c.setFillColor(this._color(si)); s.forEach((v, i) => c.circle(xv(i), yv(v), 2.2, 0, 1));
      if (this.showValues) { c.setFillColor(colors.black); s.forEach((v, i) => c.drawCentredString(xv(i), yv(v) + 5, numFmt(v))); }
    });
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawCentredString(xv(i), y + 3, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX + plotW, plotY); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
class Pie extends Chart {
  draw(c) {
    const vals = this.data.flat ? this.data.flat() : this.data, total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const r = Math.min(this.width, this.height) / 2 - 2, cx = this.x + r + 2, cy = this.y + this.height / 2; let a = 90;
    c.setLineWidth(1); c.setStrokeColor(colors.white);
    vals.forEach((v, i) => { const ext = (Math.max(0, v) / total) * 360; if (ext > 0) { c.setFillColor(this._color(i)); c.wedge(cx - r, cy - r, cx + r, cy + r, a, -ext, 1, 1); } a -= ext; });
    c.setFont(this.fontName, this.fontSize + 1); let ly = this.y + this.height - 4;
    const lx = cx + r + 14; vals.forEach((v, i) => { c.setFillColor(this._color(i)); c.rect(lx, ly - 7, 8, 8, 0, 1); c.setFillColor(colors.black); c.drawString(lx + 12, ly - 6, `${this.categoryNames[i] ?? ""}  ${Math.round((v / total) * 1000) / 10} %`); ly -= 14; });
  }
}

/** Dessin vectoriel utilisable comme flowable ou via renderPDF.draw(). */
class Drawing extends Flowable {
  constructor(width = 400, height = 200, ...shapes) { super(); this.width = width; this.height = height; this.contents = shapes; this.hAlign = "LEFT"; }
  add(shape) { this.contents.push(shape); return this; }
  wrap() { return [this.width, this.height]; }
  draw() { for (const s of this.contents) s.render(this.canv); }
}
const renderPDF = { draw(drawing, canvas, x = 0, y = 0) { canvas.saveState(); canvas.translate(x, y); drawing.canv = canvas; drawing.draw(); canvas.restoreState(); return canvas; } };

return { DEFAULT_PALETTE, Rect, Circle, Ellipse, Line, PolyLine, Polygon, Wedge, StringShape, Group, VerticalBarChart, HorizontalBarChart, LineChart, Pie, Drawing, renderPDF };
})();

// ───── barcode.mjs ─────
const __m_barcode = (() => {
// pdfLab — code-barres Code 128 (jeux B et C automatiques), équivalent de reportlab.graphics.barcode.code128.
const { PdfLabError } = __m_utils;
const { Flowable } = __m_flowables;
const { toColor, colors } = __m_colors;
const { getFont } = __m_fonts;
const PATTERNS = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");

/** Texte → liste de valeurs de symboles Code 128 (avec départ, somme de contrôle et arrêt). */
function code128Encode(text) {
  const s = String(text);
  if (!s.length) throw new PdfLabError("Code 128 : texte vide.");
  for (const ch of s) if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) throw new PdfLabError("Code 128 : caractères ASCII imprimables uniquement.");
  const out = []; let i = 0, mode = null;
  const digitsAhead = (k) => { let n = 0; while (k + n < s.length && /\d/.test(s[k + n])) n++; return n; };
  while (i < s.length) {
    const d = digitsAhead(i);
    const wantC = d >= 4 || (d >= 2 && i === 0 && d === s.length) || (d >= 2 && mode === "C");
    if (wantC) {
      if (mode !== "C") { out.push(mode === null ? 105 : 99); mode = "C"; }
      const n = d - (d % 2);
      for (let k = 0; k < n; k += 2) out.push(parseInt(s.substr(i + k, 2), 10));
      i += n;
    } else {
      if (mode !== "B") { out.push(mode === null ? 104 : 100); mode = "B"; }
      out.push(s.charCodeAt(i) - 32); i++;
    }
  }
  let sum = out[0]; for (let k = 1; k < out.length; k++) sum += out[k] * k;
  out.push(sum % 103, 106);
  return out;
}

class Code128 extends Flowable {
  /** new Code128("ABC-123", { barWidth: 1, barHeight: 40, quiet: 10, humanReadable: true, color }) */
  constructor(value, { barWidth = 1, barHeight = 40, quiet = 10, humanReadable = true, color = colors.black, fontName = "Helvetica", fontSize = 8, hAlign = "CENTER" } = {}) {
    super(); Object.assign(this, { value: String(value), barWidth, barHeight, quiet, humanReadable, color: toColor(color), fontName, fontSize, hAlign });
    this.symbols = code128Encode(this.value);
    const modules = this.symbols.reduce((a, v) => a + PATTERNS[v].split("").reduce((x, y) => x + Number(y), 0), 0);
    this.width = modules * barWidth + 2 * quiet; this.height = barHeight + (humanReadable ? fontSize + 3 : 0);
  }
  wrap() { return [this.width, this.height]; }
  draw() {
    const c = this.canv; c.saveState(); c.setFillColor(this.color);
    let x = this.quiet; const y0 = this.humanReadable ? this.fontSize + 3 : 0;
    for (const v of this.symbols) {
      const p = PATTERNS[v];
      for (let k = 0; k < p.length; k++) { const w = Number(p[k]) * this.barWidth; if (k % 2 === 0) c.rect(x, y0, w, this.barHeight, 0, 1); x += w; }
    }
    if (this.humanReadable) { c.setFont(this.fontName, this.fontSize); c.drawCentredString(this.width / 2, 0, this.value); }
    c.restoreState();
  }
}

return { code128Encode, Code128 };
})();

// ───── qrcode.mjs ─────
const __m_qrcode = (() => {
// pdfLab — QR Code (ISO 18004, mode octets UTF-8, versions 1 à 10, niveaux L/M/Q/H), rendu vectoriel.
const { Flowable } = __m_flowables;
const { colors, toColor } = __m_colors;
const { PdfLabError } = __m_utils;
const ECC_PER_BLOCK = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24], H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28] };
const NUM_BLOCKS = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4], M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8], H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8] };
const FMT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

const rawModules = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };

// Corps de Galois GF(256), polynôme 0x11D
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rsRemainder(data, deg) {
  let gen = [1];
  for (let i = 0; i < deg; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= gmul(c, EXP[i]); }); gen = next; }
  const rem = new Array(deg).fill(0);
  for (const b of data) { const f = b ^ rem.shift(); rem.push(0); for (let i = 0; i < deg; i++) rem[i] ^= gmul(gen[i + 1], f); }
  return rem;
}

/** Calcule la matrice QR : renvoie un tableau de lignes de booléens (true = module sombre). */
function qrMatrix(text, ecl = "M") {
  ecl = String(ecl).toUpperCase(); if (!ECC_PER_BLOCK[ecl]) throw new PdfLabError(`Niveau de correction QR inconnu : ${ecl} (L, M, Q ou H).`);
  const bytes = new TextEncoder().encode(String(text));
  let ver = 0;
  for (let v = 1; v <= 10; v++) { const cap = Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[ecl][v - 1] * NUM_BLOCKS[ecl][v - 1]; if ((4 + (v < 10 ? 8 : 16) + bytes.length * 8 + 7) >> 3 <= cap) { ver = v; break; } }
  if (!ver) throw new PdfLabError("Texte trop long pour ce QR code (versions 1 à 10 : 271 octets au plus en niveau L).");
  const eccLen = ECC_PER_BLOCK[ecl][ver - 1], nBlocks = NUM_BLOCKS[ecl][ver - 1], rawCw = Math.floor(rawModules(ver) / 8), dataCw = rawCw - eccLen * nBlocks;
  // Flux de bits
  const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, dataCw * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad);
  // Blocs + correction d'erreur + entrelacement
  const shortLen = Math.floor(rawCw / nBlocks), numShort = nBlocks - (rawCw % nBlocks), blocks = []; let k = 0;
  for (let i = 0; i < nBlocks; i++) { const d = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1)); k += d.length; blocks.push({ d, e: rsRemainder(d, eccLen) }); }
  const out = [];
  for (let i = 0; i < shortLen - eccLen + 1; i++) blocks.forEach((b) => { if (i < b.d.length) out.push(b.d[i]); });
  for (let i = 0; i < eccLen; i++) blocks.forEach((b) => out.push(b.e[i]));
  // Matrice
  const size = ver * 4 + 17, mod = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, v) => { mod[y][x] = v; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } }
  if (ver > 1) {
    const n = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2, pos = [6]; for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    pos.forEach((cy, i) => pos.forEach((cx, j) => { if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  }
  const drawFormat = (mask) => {
    const d = (FMT_BITS[ecl] << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) { let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (ver << 12) | r; for (let i = 0; i < 18; i++) { const c = ((b >>> i) & 1) === 1, a = size - 11 + (i % 3), q = Math.floor(i / 3); set(a, q, c); set(q, a, c); } }
  // Codets en zigzag
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert; if (!fn[y][x] && bi < out.length * 8) { mod[y][x] = ((out[bi >> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; } } }
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
  const penalty = () => {
    let s = 0, dark = 0;
    const lines = [...mod, ...Array.from({ length: size }, (_, x) => mod.map((r) => r[x]))];
    for (const L of lines) {
      let run = 1; for (let i = 1; i <= size; i++) { if (i < size && L[i] === L[i - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
      const str = L.map((v) => (v ? "1" : "0")).join(""); for (const pat of ["10111010000", "00001011101"]) { let i = -1; while ((i = str.indexOf(pat, i + 1)) >= 0) s += 40; }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (mod[y][x]) dark++; if (x && y && mod[y][x] === mod[y][x - 1] && mod[y][x] === mod[y - 1][x] && mod[y][x] === mod[y - 1][x - 1]) s += 3; }
    return s + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
  };
  let best = 0, bestScore = Infinity;
  for (let m = 0; m < 8; m++) { applyMask(m); drawFormat(m); const sc = penalty(); if (sc < bestScore) { bestScore = sc; best = m; } applyMask(m); }
  applyMask(best); drawFormat(best);
  return mod;
}

class QrCode extends Flowable {
  /** new QrCode("https://exemple.org", { size: 100, ecl: "M", quiet: 4, color }) — size en points (zone de silence comprise). */
  constructor(value, { size = 100, ecl = "M", quiet = 4, color = colors.black, hAlign = "CENTER" } = {}) {
    super(); this.value = String(value); this.matrix = qrMatrix(this.value, ecl); this.size = size; this.quiet = quiet; this.color = toColor(color); this.hAlign = hAlign;
    this.width = size; this.height = size;
  }
  wrap() { return [this.width, this.height]; }
  draw() {
    const c = this.canv, n = this.matrix.length, m = this.size / (n + 2 * this.quiet);
    c.saveState(); c.setFillColor(this.color);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (this.matrix[y][x]) c.rect((x + this.quiet) * m, this.size - (y + this.quiet + 1) * m, m + 0.02, m + 0.02, 0, 1);
    c.restoreState();
  }
}

return { qrMatrix, QrCode };
})();

// ───── forms.mjs ─────
const __m_forms = (() => {
// pdfLab — champs de formulaire (AcroForm) utilisables dans un récit platypus.
const { Flowable } = __m_flowables;
class FormField extends Flowable {
  /** new FormField("texte", "nom", 200, 20, { value }) — kind : "texte" | "case" | "liste" ; pour « liste », options: [...] */
  constructor(kind, name, width, height, options = {}) {
    super(); this.kind = kind; this.name = name; this.width = width; this.height = height; this.o = options; this.hAlign = "LEFT";
  }
  wrap() { return [this.width, this.height]; }
  draw() {
    const r = [0, 0, this.width, this.height], c = this.canv;
    if (this.kind === "case") c.checkBox(this.name, r, this.o);
    else if (this.kind === "liste") c.comboBox(this.name, r, this.o.options || [], this.o);
    else c.textField(this.name, r, this.o);
  }
}

return { FormField };
})();

// ───── session.mjs ─────
const __m_session = (() => {
// pdfLab — couche « document déclaratif » et session de commandes pour BERKIOS CODE.
// buildDocument(spec) : description JSON → PDF ; PdfSession : construit la description verbe par verbe (commande `pdf …`).
const { PdfLabError, base64Decode } = __m_utils;
const { toColor, colors } = __m_colors;
const { mm, resolvePageSize, landscape, portrait } = __m_units;
const { getFont } = __m_fonts;
const { ParagraphStyle, getSampleStyleSheet, TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY } = __m_styles;
const { Spacer, PageBreak, HRFlowable, Image, Preformatted, KeepTogether, ActionFlowable } = __m_flowables;
const { Paragraph, ListFlowable, escapeMarkup } = __m_paragraph;
const { Table } = __m_tables;
const { Frame, PageTemplate, BaseDocTemplate, TableOfContents } = __m_doctemplate;
const { Drawing, VerticalBarChart, HorizontalBarChart, LineChart, Pie, DEFAULT_PALETTE } = __m_graphics;
const { Code128 } = __m_barcode;
const { QrCode } = __m_qrcode;
const { FormField } = __m_forms;
const { downloadPdf, printPdf, openPdf, pdfToObjectUrl, pdfFileName } = __m_browser;
const PDFLAB_VERSION = "1.0.0";
const ALIGN = { left: TA_LEFT, gauche: TA_LEFT, center: TA_CENTER, centre: TA_CENTER, centré: TA_CENTER, right: TA_RIGHT, droite: TA_RIGHT, justify: TA_JUSTIFY, justifie: TA_JUSTIFY, justifié: TA_JUSTIFY };
const TABLE_ALIGN = { left: "LEFT", gauche: "LEFT", center: "CENTER", centre: "CENTER", right: "RIGHT", droite: "RIGHT" };
const FONTS = { helvetica: "Helvetica", sans: "Helvetica", arial: "Helvetica", times: "Times-Roman", serif: "Times-Roman", courier: "Courier", mono: "Courier" };

function makeStyles(theme) {
  const font = FONTS[String(theme.font || "helvetica").toLowerCase()] || theme.font || "Helvetica";
  const bold = font === "Helvetica" ? "Helvetica-Bold" : font === "Times-Roman" ? "Times-Bold" : font === "Courier" ? "Courier-Bold" : font;
  const accent = toColor(theme.accent || "#2563eb"), ink = toColor(theme.ink || "#1f2937"), size = theme.fontSize || 10.5;
  const body = new ParagraphStyle("body", { fontName: font, fontSize: size, leading: size * 1.45, textColor: ink, spaceAfter: 6, alignment: TA_LEFT });
  return {
    font, bold, accent, ink, size, body,
    title: body.clone({ fontName: bold, fontSize: size * 2.4, leading: size * 2.8, textColor: accent, spaceAfter: 4 }, "title"),
    subtitle: body.clone({ fontSize: size * 1.25, leading: size * 1.7, textColor: toColor("#6b7280"), spaceAfter: 14 }, "subtitle"),
    h1: body.clone({ fontName: bold, fontSize: size * 1.7, leading: size * 2.1, textColor: accent, spaceBefore: 16, spaceAfter: 6, keepWithNext: 1 }, "Heading1"),
    h2: body.clone({ fontName: bold, fontSize: size * 1.3, leading: size * 1.7, textColor: ink, spaceBefore: 12, spaceAfter: 4, keepWithNext: 1 }, "Heading2"),
    h3: body.clone({ fontName: bold, fontSize: size * 1.1, leading: size * 1.5, textColor: ink, spaceBefore: 10, spaceAfter: 3, keepWithNext: 1 }, "Heading3"),
    small: body.clone({ fontSize: size * 0.85, leading: size * 1.2, textColor: toColor("#6b7280") }, "small"),
    code: body.clone({ fontName: "Courier", fontSize: size * 0.85, leading: size * 1.15, backColor: "#f3f4f6", borderPadding: 6, spaceBefore: 4, spaceAfter: 10 }, "code"),
    cell: body.clone({ fontSize: size * 0.95, leading: size * 1.25, spaceAfter: 0 }, "cell"),
    cellHead: body.clone({ fontName: bold, fontSize: size * 0.95, leading: size * 1.25, spaceAfter: 0, textColor: "#ffffff" }, "cellHead"),
  };
}

const lenMm = (v, fallback) => (v === undefined || v === null || v === "" ? fallback : Number(v) * mm);
function pageSizeOf(spec) {
  let ps = resolvePageSize(spec.pageSize || "A4");
  const o = String(spec.orientation || "").toLowerCase();
  if (o === "landscape" || o === "paysage") ps = landscape(ps); else if (o === "portrait") ps = portrait(ps);
  return ps;
}
function marginsOf(spec) {
  const m = spec.margins ?? 20;
  if (typeof m === "number") return { l: m * mm, r: m * mm, t: m * mm, b: m * mm };
  if (Array.isArray(m)) return { l: lenMm(m[0], 20 * mm), r: lenMm(m[1], 20 * mm), t: lenMm(m[2], 20 * mm), b: lenMm(m[3], 20 * mm) };
  return { l: lenMm(m.left, 20 * mm), r: lenMm(m.right, 20 * mm), t: lenMm(m.top, 20 * mm), b: lenMm(m.bottom, 20 * mm) };
}
const esc = (s) => escapeMarkup(String(s ?? ""));
/** Texte de contenu : balisage autorisé si markup:true, sinon échappé. */
const txt = (b) => (b.markup ? String(b.text ?? "") : esc(b.text).replace(/\r?\n/g, "<br/>"));

function parseNumber(v) { if (typeof v === "number") return v; const n = parseFloat(String(v).replace(/\s/g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : NaN; }

function tableFlowable(b, st, availW) {
  const rows = (b.rows || []).map((r) => r.map((v) => (v === null || v === undefined ? "" : v)));
  const header = b.header && b.header.length ? b.header : null;
  const ncols = Math.max(header ? header.length : 0, ...rows.map((r) => r.length), 1);
  const aligns = Array.from({ length: ncols }, (_, i) => (b.align && b.align[i]) || (rows.length && rows.every((r) => r[i] === "" || !Number.isNaN(parseNumber(r[i])) && /^[\s\d.,\-+€$%]+$/.test(String(r[i]))) ? "right" : "left"));
  const mk = (v, i, head) => new Paragraph(esc(v).replace(/\r?\n/g, "<br/>"), (head ? st.cellHead : st.cell).clone({ alignment: ALIGN[aligns[i]] ?? TA_LEFT }));
  const data = [];
  if (header) data.push(header.map((v, i) => mk(v, i, true)));
  for (const r of rows) data.push(Array.from({ length: ncols }, (_, i) => mk(r[i] ?? "", i, false)));
  if (b.totals && b.totals.length) data.push(Array.from({ length: ncols }, (_, i) => new Paragraph(`<b>${esc(b.totals[i] ?? "")}</b>`, st.cell.clone({ alignment: ALIGN[aligns[i]] ?? TA_LEFT }))));
  let widths = null;
  if (b.widths && b.widths.length) { const tot = b.widths.reduce((a, c) => a + Number(c), 0); widths = Array.from({ length: ncols }, (_, i) => ((Number(b.widths[i]) || 1) / tot) * availW); }
  else if (b.fullWidth !== false) {
    // largeurs proportionnelles au contenu, bornées
    const w = Array.from({ length: ncols }, (_, i) => Math.min(60, Math.max(6, ...[header ? header[i] : "", ...rows.map((r) => r[i])].map((v) => String(v ?? "").length))));
    const tot = w.reduce((a, c) => a + c, 0); widths = w.map((x) => (x / tot) * availW);
  }
  const cmds = [["VALIGN", [0, 0], [-1, -1], "MIDDLE"], ["TOPPADDING", [0, 0], [-1, -1], 4], ["BOTTOMPADDING", [0, 0], [-1, -1], 4], ["LINEBELOW", [0, 0], [-1, -1], 0.4, "#e5e7eb"]];
  const first = header ? 1 : 0;
  if (header) cmds.push(["BACKGROUND", [0, 0], [-1, 0], st.accent]);
  if (b.zebra !== false && data.length > first + 1) cmds.push(["ROWBACKGROUNDS", [0, first], [-1, -1], [null, "#f8fafc"]]);
  if (b.totals && b.totals.length) { cmds.push(["BACKGROUND", [0, -1], [-1, -1], "#eef2ff"]); cmds.push(["LINEABOVE", [0, -1], [-1, -1], 1, st.accent]); }
  if (b.border) cmds.push(["BOX", [0, 0], [-1, -1], 0.8, st.accent]);
  return new Table(data, { colWidths: widths, repeatRows: header ? 1 : 0, hAlign: "LEFT", style: cmds });
}

function chartFlowable(b, st, availW) {
  const w = Math.min(availW, (b.width ? Number(b.width) * mm : availW)), h = (b.height ? Number(b.height) : 60) * mm;
  const series = (b.series || []).map((s) => (Array.isArray(s) ? s : s.values || []).map(Number));
  const names = (b.series || []).map((s, i) => (s && s.name) || `Série ${i + 1}`);
  const d = new Drawing(w, h); d.hAlign = "CENTER";
  const common = { x: 4, y: 4, width: w - 8, height: h - (b.title ? 34 : 22), data: series, categoryNames: b.labels || [], showValues: b.showValues !== false, colors: b.colors ? b.colors.map((c) => toColor(c)) : [st.accent, ...DEFAULT_PALETTE.slice(1)], fontName: st.font };
  const kind = String(b.kind || "bar").toLowerCase();
  if (kind === "pie" || kind === "secteurs" || kind === "camembert") d.add(new Pie({ ...common, y: 2, height: h - (b.title ? 14 : 4), data: series[0] || [] }));
  else { const C = kind === "line" || kind === "courbe" ? LineChart : kind === "hbar" ? HorizontalBarChart : VerticalBarChart; d.add(new C({ ...common, legend: series.length > 1 ? names : null })); }
  if (b.title) d.contents.unshift({ render(c) { c.setFillColor(st.ink); c.setFont(st.bold, 10); c.drawString(4, h - 11, b.title); } });
  return d;
}

function blockToFlowables(b, st, ctx) {
  const t = String(b.type || "paragraph").toLowerCase();
  const al = b.align ? ALIGN[String(b.align).toLowerCase()] : undefined;
  switch (t) {
    case "title": case "titre": return [new Paragraph(txt(b), st.title.clone(al !== undefined ? { alignment: al } : {}))];
    case "subtitle": case "soustitre": case "sous-titre": return [new Paragraph(txt(b), st.subtitle)];
    case "heading": case "titre-section": case "section": { const lvl = Math.min(3, Math.max(1, Number(b.level) || 1)); return [new Paragraph(txt(b), st["h" + lvl])]; }
    case "paragraph": case "texte": case "text": return [new Paragraph(txt(b), st.body.clone({ ...(al !== undefined ? { alignment: al } : {}), ...(b.bold ? { fontName: st.bold } : {}), ...(b.color ? { textColor: b.color } : {}), ...(b.size ? { fontSize: Number(b.size), leading: Number(b.size) * 1.45 } : {}) }))];
    case "small": case "note": return [new Paragraph(txt(b), st.small)];
    case "quote": case "citation": return [new Paragraph(txt(b), st.body.clone({ leftIndent: 14, borderPadding: 6, backColor: "#f1f5f9", fontName: st.font === "Helvetica" ? "Helvetica-Oblique" : st.font, spaceBefore: 4, spaceAfter: 10 }))];
    case "list": case "liste": case "bullets": case "puces": case "numbered": case "numerotee": {
      const ordered = t === "numbered" || t === "numerotee" || b.ordered;
      return [new ListFlowable((b.items || []).map((i) => new Paragraph(esc(i), st.body.clone({ spaceAfter: 2 }))), { bulletType: ordered ? "1" : "bullet", start: ordered ? 1 : "•", leftIndent: 16, style: st.body, bulletFontName: st.font, bulletColor: st.accent, spaceAfter: 8 })];
    }
    case "table": case "tableau": return [tableFlowable(b, st, ctx.availW), new Spacer(0, 8)];
    case "keyvalue": case "fiche": return [tableFlowable({ rows: (b.rows || []).map(([k, v]) => [`${k}`, `${v}`]), widths: [1, 2], zebra: true, align: ["left", "left"] }, st, ctx.availW), new Spacer(0, 8)];
    case "image": {
      const bytes = typeof b.src === "string" && !/^data:/.test(b.src) ? base64Decode(b.src) : b.src;
      const w = b.width ? (String(b.width).endsWith("%") ? ctx.availW * parseFloat(b.width) / 100 : Number(b.width) * mm) : null;
      return [new Image(bytes, w, b.height ? Number(b.height) * mm : null, { kind: "bound", hAlign: (b.align || "center").toUpperCase(), spaceBefore: 4, spaceAfter: 8 })];
    }
    case "spacer": case "espace": return [new Spacer(0, (Number(b.height) || 6) * mm)];
    case "hr": case "ligne": return [new HRFlowable({ width: "100%", thickness: 0.8, color: b.color || "#d1d5db", spaceBefore: 6, spaceAfter: 6 })];
    case "pagebreak": case "saut": case "saut-page": return [new PageBreak()];
    case "chart": case "graphique": return [chartFlowable(b, st, ctx.availW), new Spacer(0, 8)];
    case "qr": case "qrcode": { const c = new QrCode(String(b.value ?? b.text ?? ""), { size: (Number(b.size) || 30) * mm, ecl: b.ecl || "M" }); c.hAlign = (b.align || "left").toUpperCase(); return [c, new Spacer(0, 6)]; }
    case "field": case "champ": case "checkbox": case "case": case "select": case "liste": {
      const kind = /^(checkbox|case)$/.test(b.type) ? "case" : /^(select|liste)$/.test(b.type) ? "liste" : "texte";
      const label = b.label ? [new Paragraph(escapeMarkup(String(b.label)), st.BodyText)] : [];
      const f = new FormField(kind, String(b.name || ""), kind === "case" ? 14 : (Number(b.width) || 120) * mm, kind === "case" ? 14 : (Number(b.height) || (b.multiline ? 20 : 7)) * mm, { value: b.value, checked: !!b.checked, multiline: !!b.multiline, options: b.options, tooltip: b.label });
      return [...label, f, new Spacer(0, 6)];
    }
    case "barcode": case "code-barres": { const c = new Code128(String(b.value ?? b.text ?? ""), { barWidth: Number(b.barWidth) || 1.1, barHeight: (Number(b.height) || 14) * mm }); c.hAlign = (b.align || "left").toUpperCase(); return [c, new Spacer(0, 6)]; }
    case "code": case "pre": return [new Preformatted(String(b.text ?? ""), st.code)];
    case "toc": case "sommaire": { ctx.toc = ctx.toc || new TableOfContents(); return [new Paragraph(esc(b.title || "Sommaire"), st.h1.clone({ keepWithNext: 0 }, "TocTitle")), ctx.toc, new PageBreak()]; }
    case "columns2": return [];
    default: throw new PdfLabError(`Bloc inconnu : « ${b.type} ».`);
  }
}

const subst = (s, v) => String(s ?? "").replace(/\{(page|pages|titre|title|date|auteur|author)\}/g, (m, k) => ({ page: v.page, pages: v.pages ?? "?", titre: v.title, title: v.title, date: v.date, auteur: v.author, author: v.author })[k] ?? "");
const frDate = (d = new Date()) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

function renderOnce(spec, totalPages, invariant) {
  const theme = spec.theme || {}, st = makeStyles(theme), ps = pageSizeOf(spec), m = marginsOf(spec);
  const hdr = spec.header ? (typeof spec.header === "string" ? { center: spec.header } : spec.header) : null;
  const pageNumbers = spec.pageNumbers !== false;
  const ftr = spec.footer ? (typeof spec.footer === "string" ? { center: spec.footer } : spec.footer) : null;
  const date = spec.date || frDate(), vars = (page) => ({ page, pages: totalPages, title: spec.title || "", date, author: spec.author || "" });
  const doc = new BaseDocTemplate(spec.filename || "document.pdf", { pagesize: ps, encrypt: spec.encrypt || null, title: spec.title, author: spec.author, subject: spec.subject, keywords: spec.keywords, creator: spec.creator || "BERKIOS pdfLab", invariant, autoOutline: spec.outline !== false, leftMargin: m.l, rightMargin: m.r, topMargin: m.t, bottomMargin: m.b });
  const headH = hdr ? 10 * mm : 0, footH = (ftr || pageNumbers) ? 10 * mm : 0;
  const frame = new Frame(m.l, m.b + footH * 0.6, ps[0] - m.l - m.r, ps[1] - m.t - m.b - headH * 0.6 - footH * 0.6, { leftPadding: 0, rightPadding: 0, topPadding: 0, bottomPadding: 0, id: "main" });
  const wm = spec.watermark;
  const onPage = (c, d) => {
    const v = vars(d.page);
    if (wm) { c.saveState(); c.setFillColor(st.ink, 0.07); c.setFont(st.bold, Math.min(ps[0], ps[1]) / (Math.max(6, String(wm).length) * 0.45)); c.translate(ps[0] / 2, ps[1] / 2); c.rotate(45); c.drawCentredString(0, 0, String(wm)); c.restoreState(); }
    c.saveState(); c.setFont(st.font, 8); c.setFillColor("#6b7280"); c.setStrokeColor("#e5e7eb"); c.setLineWidth(0.5);
    if (hdr) { const y = ps[1] - m.t + 4 * mm; if (hdr.left) c.drawString(m.l, y, subst(hdr.left, v)); if (hdr.center) c.drawCentredString(ps[0] / 2, y, subst(hdr.center, v)); if (hdr.right) c.drawRightString(ps[0] - m.r, y, subst(hdr.right, v)); c.line(m.l, y - 2.5 * mm, ps[0] - m.r, y - 2.5 * mm); }
    if (ftr || pageNumbers) {
      const y = m.b - 5 * mm; c.line(m.l, y + 3.5 * mm, ps[0] - m.r, y + 3.5 * mm);
      const f = ftr || {}; if (f.left) c.drawString(m.l, y, subst(f.left, v)); if (f.center) c.drawCentredString(ps[0] / 2, y, subst(f.center, v));
      const right = f.right ? subst(f.right, v) : pageNumbers ? `Page ${v.page}${totalPages ? " / " + totalPages : ""}` : "";
      if (right) c.drawRightString(ps[0] - m.r, y, right);
    }
    c.restoreState();
  };
  doc.addPageTemplates(new PageTemplate("main", [frame], onPage));
  const ctx = { availW: frame._aW, st };
  const story = [];
  for (const b of spec.content || []) story.push(...blockToFlowables(b, st, ctx));
  const bytes = ctx.toc ? doc.multiBuild(story) : doc.build(story);
  return { bytes, pages: doc.page };
}

/** Construit un PDF à partir d'une description JSON (voir docs/pdflab.md). Renvoie un Uint8Array. */
function buildDocument(spec, { invariant = false } = {}) {
  if (!spec || typeof spec !== "object") throw new PdfLabError("buildDocument : description manquante.");
  const needsTotal = /\{pages\}/.test(JSON.stringify([spec.header, spec.footer])) || spec.pageNumbers !== false;
  const first = renderOnce(spec, null, invariant);
  if (!needsTotal) return first.bytes;
  return renderOnce(spec, first.pages, invariant).bytes;
}

// ———— table depuis du texte ————
function parseTableText(text) {
  const s = String(text ?? "").trim();
  if (!s) return [];
  if (s.startsWith("[")) { try { const v = JSON.parse(s); if (Array.isArray(v)) return v.map((r) => (Array.isArray(r) ? r : Object.values(r))); } catch { /* texte */ } }
  const lines = s.split(/\r?\n|\|/).map((l) => l.trim()).filter(Boolean);
  const sep = lines.some((l) => l.includes(";")) ? ";" : lines.some((l) => l.includes("\t")) ? "\t" : ",";
  return lines.map((l) => l.split(sep).map((c) => c.trim()));
}

const A = (names, fn) => ({ names, fn });
/**
 * Session de commandes : accumule des blocs puis produit le PDF.
 *   const s = new PdfSession(); s.exec("titre", ["Facture"]); s.exec("texte", ["Bonjour"]); const octets = s.build();
 * Les noms d'actions existent en français et en anglais (voir ACTIONS).
 */
class PdfSession {
  constructor() { this.reset(); }
  reset(title = "") { this.spec = { title, pageSize: "A4", orientation: "portrait", margins: 20, theme: { accent: "#2563eb", font: "helvetica" }, pageNumbers: true, outline: true, content: [] }; this.bytes = null; this.url = null; this.lastName = "document.pdf"; return this; }
  _add(b) { this.spec.content.push(b); return this; }
  build() { this.bytes = buildDocument({ ...this.spec, filename: this.lastName }); return this.bytes; }
  _ensure() { return this.bytes || this.build(); }
  get pageCount() { const m = this.bytes ? new TextDecoder("latin1").decode(this.bytes).match(/\/Type \/Pages \/Count (\d+)/) : null; return m ? Number(m[1]) : 0; }
  revoke() { if (this.url && typeof URL !== "undefined") { URL.revokeObjectURL(this.url); this.url = null; } }
  /** Exécute une action (nom FR/EN) ; renvoie le résultat éventuel (URL d'aperçu, nombre de pages…). */
  exec(action, args = []) {
    const key = String(action || "").toLowerCase().replace(/_/g, "-");
    const a = ACTIONS.find((x) => x.names.includes(key));
    if (!a) throw new PdfLabError(`Action pdf inconnue : « ${action} ». Actions : ${ACTIONS.map((x) => x.names[0]).join(", ")}.`);
    if (!/^(apercu|preview|apercu-url|telecharger|download|enregistrer|save|imprimer|print|ouvrir|open|pages|generer|generate|build)$/.test(key)) this.bytes = null; // contenu modifié : l'aperçu devra être régénéré
    return a.fn(this, args.map((v) => (v === undefined || v === null ? "" : v)));
  }
}
const on = (v) => /^(oui|yes|true|1|on|vrai|si)$/i.test(String(v).trim());
const need = (args, n, usage) => { if (args.length < n) throw new PdfLabError(`Arguments manquants — usage : pdf ${usage}`); };
const ACTIONS = [
  A(["nouveau", "new", "reset"], (s, a) => { s.reset(a[0] || ""); if (a[0]) s.spec.title = String(a[0]); return true; }),
  A(["titre", "title"], (s, a) => { need(a, 1, 'titre "Texte"'); if (!s.spec.title) s.spec.title = String(a[0]); s._add({ type: "title", text: a[0] }); }),
  A(["sous-titre", "soustitre", "subtitle"], (s, a) => { need(a, 1, 'sous-titre "Texte"'); s._add({ type: "subtitle", text: a[0] }); }),
  A(["section", "titre1", "heading", "h1"], (s, a) => { need(a, 1, 'section "Texte"'); s._add({ type: "heading", level: 1, text: a[0] }); }),
  A(["sous-section", "titre2", "h2"], (s, a) => { need(a, 1, 'sous-section "Texte"'); s._add({ type: "heading", level: 2, text: a[0] }); }),
  A(["titre3", "h3"], (s, a) => { need(a, 1, 'titre3 "Texte"'); s._add({ type: "heading", level: 3, text: a[0] }); }),
  A(["texte", "text", "paragraphe", "paragraph"], (s, a) => { need(a, 1, 'texte "Texte" [alignement]'); s._add({ type: "paragraph", text: a[0], align: a[1] || undefined }); }),
  A(["note"], (s, a) => { need(a, 1, 'note "Texte"'); s._add({ type: "note", text: a[0] }); }),
  A(["citation", "quote"], (s, a) => { need(a, 1, 'citation "Texte"'); s._add({ type: "quote", text: a[0] }); }),
  A(["puces", "bullets", "liste"], (s, a) => { need(a, 1, 'puces "un;deux;trois"'); s._add({ type: "list", items: String(a[0]).split(/[;\n]/).map((x) => x.trim()).filter(Boolean) }); }),
  A(["numerotee", "numbered"], (s, a) => { need(a, 1, 'numerotee "un;deux;trois"'); s._add({ type: "numbered", items: String(a[0]).split(/[;\n]/).map((x) => x.trim()).filter(Boolean) }); }),
  A(["tableau", "table"], (s, a) => { need(a, 1, 'tableau "En-tête1;En-tête2|a;b|c;d" [sans-en-tete]'); const rows = parseTableText(a[0]); const noHead = a[1] && /sans|no/i.test(a[1]); s._add({ type: "table", header: noHead ? null : rows[0], rows: noHead ? rows : rows.slice(1) }); }),
  A(["total", "totals"], (s, a) => { need(a, 1, 'total "Total;;;123,00"'); const t = [...s.spec.content].reverse().find((b) => b.type === "table"); if (!t) throw new PdfLabError("pdf total : aucun tableau avant."); t.totals = String(a[0]).split(";"); }),
  A(["fiche", "keyvalue"], (s, a) => { need(a, 1, 'fiche "Clé;Valeur|Clé;Valeur"'); s._add({ type: "keyvalue", rows: parseTableText(a[0]) }); }),
  A(["image"], (s, a) => { need(a, 1, 'image "data:image/png;base64,…" [largeur_mm]'); s._add({ type: "image", src: a[0], width: a[1] || undefined }); }),
  A(["graphique", "chart"], (s, a) => { need(a, 3, 'graphique "barres|courbe|secteurs" "Jan;Fév;Mar" "10;20;15" ["Titre"]'); const kind = /courb|line/i.test(a[0]) ? "line" : /sect|pie|camem/i.test(a[0]) ? "pie" : /hbar|horiz/i.test(a[0]) ? "hbar" : "bar"; s._add({ type: "chart", kind, labels: String(a[1]).split(";").map((x) => x.trim()), series: [{ name: a[3] || "", values: String(a[2]).split(";").map(parseNumber) }], title: a[3] || undefined }); }),
  A(["champ", "field"], (s, a) => { need(a, 1, 'champ "nom" ["libellé"] [valeur] [largeur-mm] [hauteur-mm] [multiligne]'); s._add({ type: "field", name: a[0], label: a[1], value: a[2], width: a[3], height: a[4], multiline: /^(1|oui|true|multi)/i.test(String(a[5] ?? "")) }); }),
  A(["case-a-cocher", "checkbox"], (s, a) => { need(a, 1, 'case-a-cocher "nom" ["libellé"] [coche : oui]'); s._add({ type: "checkbox", name: a[0], label: a[1], checked: /^(1|oui|true)/i.test(String(a[2] ?? "")) }); }),
  A(["liste-deroulante", "select"], (s, a) => { need(a, 2, 'liste-deroulante "nom" "choix1;choix2" ["libellé"] [valeur]'); s._add({ type: "select", name: a[0], options: String(a[1]).split(";").map((x) => x.trim()).filter(Boolean), label: a[2], value: a[3] }); }),
  A(["qr", "qrcode"], (s, a) => { need(a, 1, 'qr "https://exemple.org" [taille-mm] [niveau]'); s._add({ type: "qr", value: a[0], size: a[1], ecl: a[2] }); }),
  A(["code-barres", "barcode"], (s, a) => { need(a, 1, 'code-barres "ABC-123"'); s._add({ type: "barcode", value: a[0] }); }),
  A(["code", "pre"], (s, a) => { need(a, 1, 'code "texte"'); s._add({ type: "code", text: a[0] }); }),
  A(["espace", "space"], (s, a) => { s._add({ type: "spacer", height: parseNumber(a[0]) || 6 }); }),
  A(["ligne", "hr", "separateur"], (s) => { s._add({ type: "hr" }); }),
  A(["saut-page", "saut", "pagebreak"], (s) => { s._add({ type: "pagebreak" }); }),
  A(["sommaire", "toc"], (s, a) => { s._add({ type: "toc", title: a[0] || undefined }); }),
  A(["format", "pagesize"], (s, a) => { need(a, 1, 'format "A4|A5|Letter"'); s.spec.pageSize = String(a[0]); }),
  A(["orientation"], (s, a) => { need(a, 1, 'orientation "portrait|paysage"'); s.spec.orientation = String(a[0]); }),
  A(["marges", "margins"], (s, a) => { need(a, 1, "marges mm"); const n = a.map(parseNumber); s.spec.margins = n.length === 1 ? n[0] : n; }),
  A(["auteur", "author"], (s, a) => { s.spec.author = String(a[0] ?? ""); }),
  A(["sujet", "subject"], (s, a) => { s.spec.subject = String(a[0] ?? ""); }),
  A(["couleur", "accent", "color"], (s, a) => { need(a, 1, 'couleur "#2563eb"'); s.spec.theme.accent = String(a[0]); }),
  A(["police", "font"], (s, a) => { need(a, 1, 'police "helvetica|times|courier"'); s.spec.theme.font = String(a[0]); }),
  A(["taille-texte", "fontsize"], (s, a) => { s.spec.theme.fontSize = parseNumber(a[0]) || 10.5; }),
  A(["entete", "header"], (s, a) => { s.spec.header = a.length > 1 ? { left: a[0], center: a[1], right: a[2] } : String(a[0] ?? ""); }),
  A(["pied", "footer"], (s, a) => { s.spec.footer = a.length > 1 ? { left: a[0], center: a[1], right: a[2] } : String(a[0] ?? ""); }),
  A(["numerotation", "pagenumbers"], (s, a) => { s.spec.pageNumbers = a.length && a[0] !== "" ? on(a[0]) : true; }),
  A(["proteger", "protect", "encrypt"], (s, a) => { // proteger "mot-de-passe-ouverture" ["mot-de-passe-proprietaire"] ["copie,modification,impression"] : interdit les droits listés
    const denied = String(a[2] ?? "").toLowerCase().split(/[,;\s]+/).filter(Boolean), map = { copie: "copy", copy: "copy", modification: "modify", modify: "modify", impression: "print", print: "print", annotation: "annotate", annotate: "annotate" };
    const permissions = {}; for (const d of denied) { if (!map[d]) throw new PdfLabError(`Droit inconnu : « ${d} » (copie, modification, impression, annotation).`); permissions[map[d]] = false; }
    s.spec.encrypt = { userPassword: String(a[0] ?? ""), ownerPassword: a[1] ? String(a[1]) : undefined, permissions };
  }),
  A(["filigrane", "watermark"], (s, a) => { s.spec.watermark = String(a[0] ?? ""); }),
  A(["nom", "filename", "fichier"], (s, a) => { s.lastName = pdfFileName(a[0] || "document.pdf"); }),
  A(["generer", "build", "generate"], (s) => { s.revoke(); s.build(); return s.pageCount; }),
  A(["pages", "pagecount"], (s) => { s._ensure(); return s.pageCount; }),
  A(["apercu", "preview", "apercu-url"], (s) => { s._ensure(); s.revoke(); s.url = pdfToObjectUrl(s.bytes); return s.url; }),
  A(["telecharger", "download", "enregistrer", "save"], (s, a) => { if (a[0]) s.lastName = pdfFileName(a[0]); s.build(); return downloadPdf(s.bytes, s.lastName); }),
  A(["imprimer", "print"], (s) => { s._ensure(); return printPdf(s.bytes); }),
  A(["ouvrir", "open"], (s) => { s._ensure(); openPdf(s.bytes); return true; }),
];
const PDF_ACTIONS = ACTIONS.map((a) => a.names);

return { PDFLAB_VERSION, buildDocument, parseTableText, PdfSession, PDF_ACTIONS };
})();

global.pdfLab = { PdfLabError: __m_utils.PdfLabError, LayoutError: __m_utils.LayoutError, base64Encode: __m_utils.base64Encode, base64Decode: __m_utils.base64Decode, toBytes: __m_utils.toBytes, deflate: __m_flate.deflate, inflate: __m_flate.inflate, adler32: __m_flate.adler32, crc32: __m_flate.crc32, Color: __m_colors.Color, CMYKColor: __m_colors.CMYKColor, HexColor: __m_colors.HexColor, colors: __m_colors.colors, toColor: __m_colors.toColor, linearlyInterpolatedColor: __m_colors.linearlyInterpolatedColor, inch: __m_units.inch, cm: __m_units.cm, mm: __m_units.mm, pica: __m_units.pica, point: __m_units.point, toLength: __m_units.toLength, A0: __m_units.A0, A1: __m_units.A1, A2: __m_units.A2, A3: __m_units.A3, A4: __m_units.A4, A5: __m_units.A5, A6: __m_units.A6, B4: __m_units.B4, B5: __m_units.B5, LETTER: __m_units.LETTER, letter: __m_units.letter, LEGAL: __m_units.LEGAL, legal: __m_units.legal, ELEVENSEVENTEEN: __m_units.ELEVENSEVENTEEN, TABLOID: __m_units.TABLOID, landscape: __m_units.landscape, portrait: __m_units.portrait, PAGE_SIZES: __m_units.PAGE_SIZES, resolvePageSize: __m_units.resolvePageSize, StdFont: __m_fonts.StdFont, Font: __m_fonts.Font, registerFont: __m_fonts.registerFont, registerFontFamily: __m_fonts.registerFontFamily, getFont: __m_fonts.getFont, stringWidth: __m_fonts.stringWidth, getAscentDescent: __m_fonts.getAscentDescent, fontVariant: __m_fonts.fontVariant, pdfmetrics: __m_fonts.pdfmetrics, STANDARD_FONT_NAMES: __m_fonts.STANDARD_FONT_NAMES, getRegisteredFontNames: __m_fonts.getRegisteredFontNames, TTFont: __m_ttf.TTFont, registerTTFont: __m_ttf.registerTTFont, PdfImage: __m_images.PdfImage, loadImage: __m_images.loadImage, imageFromRGBA: __m_images.imageFromRGBA, encodePng: __m_images.encodePng, Canvas: __m_canvas.Canvas, PDFPathObject: __m_canvas.PDFPathObject, PDFTextObject: __m_canvas.PDFTextObject, FILL_EVEN_ODD: __m_canvas.FILL_EVEN_ODD, FILL_NON_ZERO: __m_canvas.FILL_NON_ZERO, bezierArc: __m_canvas.bezierArc, pdfToBlob: __m_browser.pdfToBlob, pdfToDataUri: __m_browser.pdfToDataUri, pdfToObjectUrl: __m_browser.pdfToObjectUrl, downloadPdf: __m_browser.downloadPdf, openPdf: __m_browser.openPdf, printPdf: __m_browser.printPdf, loadImageAsync: __m_browser.loadImageAsync, pdfFileName: __m_browser.pdfFileName, ParagraphStyle: __m_styles.ParagraphStyle, StyleSheet1: __m_styles.StyleSheet1, getSampleStyleSheet: __m_styles.getSampleStyleSheet, TableStyle: __m_styles.TableStyle, TA_LEFT: __m_styles.TA_LEFT, TA_CENTER: __m_styles.TA_CENTER, TA_RIGHT: __m_styles.TA_RIGHT, TA_JUSTIFY: __m_styles.TA_JUSTIFY, Flowable: __m_flowables.Flowable, Spacer: __m_flowables.Spacer, PageBreak: __m_flowables.PageBreak, PageBreakIfNotEmpty: __m_flowables.PageBreakIfNotEmpty, FrameBreak: __m_flowables.FrameBreak, CondPageBreak: __m_flowables.CondPageBreak, NextPageTemplate: __m_flowables.NextPageTemplate, Indenter: __m_flowables.Indenter, ActionFlowable: __m_flowables.ActionFlowable, KeepTogether: __m_flowables.KeepTogether, HRFlowable: __m_flowables.HRFlowable, Image: __m_flowables.Image, Preformatted: __m_flowables.Preformatted, XPreformatted: __m_flowables.XPreformatted, DrawingFlowable: __m_flowables.DrawingFlowable, Paragraph: __m_paragraph.Paragraph, ListFlowable: __m_paragraph.ListFlowable, escapeMarkup: __m_paragraph.escapeMarkup, Table: __m_tables.Table, paragraphCells: __m_tables.paragraphCells, Frame: __m_doctemplate.Frame, PageTemplate: __m_doctemplate.PageTemplate, BaseDocTemplate: __m_doctemplate.BaseDocTemplate, SimpleDocTemplate: __m_doctemplate.SimpleDocTemplate, TableOfContents: __m_doctemplate.TableOfContents, DEFAULT_PALETTE: __m_graphics.DEFAULT_PALETTE, Rect: __m_graphics.Rect, Circle: __m_graphics.Circle, Ellipse: __m_graphics.Ellipse, Line: __m_graphics.Line, PolyLine: __m_graphics.PolyLine, Polygon: __m_graphics.Polygon, Wedge: __m_graphics.Wedge, StringShape: __m_graphics.StringShape, Group: __m_graphics.Group, VerticalBarChart: __m_graphics.VerticalBarChart, HorizontalBarChart: __m_graphics.HorizontalBarChart, LineChart: __m_graphics.LineChart, Pie: __m_graphics.Pie, Drawing: __m_graphics.Drawing, renderPDF: __m_graphics.renderPDF, Code128: __m_barcode.Code128, code128Encode: __m_barcode.code128Encode, QrCode: __m_qrcode.QrCode, qrMatrix: __m_qrcode.qrMatrix, PdfSession: __m_session.PdfSession, buildDocument: __m_session.buildDocument, PDFLAB_VERSION: __m_session.PDFLAB_VERSION, Encryption: __m_encrypt.Encryption, PERMISSIONS: __m_encrypt.PERMISSIONS, md5: __m_encrypt.md5, FormField: __m_forms.FormField };
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
