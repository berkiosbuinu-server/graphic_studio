// pdfLab — chiffrement PDF : gestionnaire standard V4/R4, AES-128 (CBC), mots de passe utilisateur/propriétaire et permissions.
import { latin1Bytes, concatBytes } from "./utils.mjs";

// ---- MD5 ----
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
export function md5(input) {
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
export function rc4(key, data) {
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
export function aes128cbc(key, iv, data) {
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

export const PERMISSIONS = { print: 4 | 2048, modify: 8, copy: 16, annotate: 32, forms: 256, accessibility: 512, assemble: 1024 };

export class Encryption {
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
