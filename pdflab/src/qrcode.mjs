// pdfLab — QR Code (ISO 18004, mode octets UTF-8, versions 1 à 10, niveaux L/M/Q/H), rendu vectoriel.
import { Flowable } from "./flowables.mjs";
import { colors, toColor } from "./colors.mjs";
import { PdfLabError } from "./utils.mjs";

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
export function qrMatrix(text, ecl = "M") {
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

export class QrCode extends Flowable {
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
