// pdfLab — compression Flate (zlib) autonome : deflate (LZ77 + Huffman fixe) et inflate complet.
// Synchrone, sans dépendance : identique dans le navigateur et dans Node.

export function adler32(data) {
  let a = 1, b = 0;
  for (let i = 0; i < data.length; ) {
    const end = Math.min(i + 3800, data.length);
    for (; i < end; i++) { a += data[i]; b += a; }
    a %= 65521; b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

let CRC_TABLE = null;
export function crc32(data) {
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
export function deflate(data, level = 6) {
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
export function inflate(input, raw = false) {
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
