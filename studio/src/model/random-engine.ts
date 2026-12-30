// BERKIOS CODE v0.7.288 — moteur aléatoire « Randomy » : clone du module `random` de Python (CPython 3.12/3.13).
// Module pur (sans DOM, sans eval, sans dépendance). Mersenne Twister MT19937 + les mêmes algorithmes que CPython :
// pour une même graine entière ou texte, random(), randint(), randrange(), choice(), shuffle(), sample(), choices(),
// getrandbits(), randbytes(), gauss(), normalvariate()… produisent les mêmes suites qu'en Python (tests de référence).
// Écarts connus : une graine décimale (1.5) est lue comme du texte ; les dernières décimales des lois continues peuvent
// différer d'un ulp selon la bibliothèque mathématique de la plateforme.

const N = 624, M = 397, MATRIX_A = 0x9908b0df, UPPER = 0x80000000, LOWER = 0x7fffffff;
const TWOPI = 2 * Math.PI, LOG4 = Math.log(4), SG_MAGICCONST = 1 + Math.log(4.5), NV_MAGICCONST = 4 * Math.exp(-0.5) / Math.sqrt(2);

/** Erreur de domaine (équivalent des ValueError de Python) : le message est affiché tel quel dans le script. */
export class RandomDomainError extends Error {}
const fail = (message: string): never => { throw new RandomDomainError(message); };

// ───────────────────────── SHA-512 (graines textuelles, comme `random.seed("texte")`) ─────────────────────────
const K512 = [
  "428a2f98d728ae22", "7137449123ef65cd", "b5c0fbcfec4d3b2f", "e9b5dba58189dbbc", "3956c25bf348b538", "59f111f1b605d019", "923f82a4af194f9b", "ab1c5ed5da6d8118",
  "d807aa98a3030242", "12835b0145706fbe", "243185be4ee4b28c", "550c7dc3d5ffb4e2", "72be5d74f27b896f", "80deb1fe3b1696b1", "9bdc06a725c71235", "c19bf174cf692694",
  "e49b69c19ef14ad2", "efbe4786384f25e3", "0fc19dc68b8cd5b5", "240ca1cc77ac9c65", "2de92c6f592b0275", "4a7484aa6ea6e483", "5cb0a9dcbd41fbd4", "76f988da831153b5",
  "983e5152ee66dfab", "a831c66d2db43210", "b00327c898fb213f", "bf597fc7beef0ee4", "c6e00bf33da88fc2", "d5a79147930aa725", "06ca6351e003826f", "142929670a0e6e70",
  "27b70a8546d22ffc", "2e1b21385c26c926", "4d2c6dfc5ac42aed", "53380d139d95b3df", "650a73548baf63de", "766a0abb3c77b2a8", "81c2c92e47edaee6", "92722c851482353b",
  "a2bfe8a14cf10364", "a81a664bbc423001", "c24b8b70d0f89791", "c76c51a30654be30", "d192e819d6ef5218", "d69906245565a910", "f40e35855771202a", "106aa07032bbd1b8",
  "19a4c116b8d2d0c8", "1e376c085141ab53", "2748774cdf8eeb99", "34b0bcb5e19b48a8", "391c0cb3c5c95a63", "4ed8aa4ae3418acb", "5b9cca4f7763e373", "682e6ff3d6b2b8a3",
  "748f82ee5defb2fc", "78a5636f43172f60", "84c87814a1f0ab72", "8cc702081a6439ec", "90befffa23631e28", "a4506cebde82bde9", "bef9a3f7b2c67915", "c67178f2e372532b",
  "ca273eceea26619c", "d186b8c721c0c207", "eada7dd6cde0eb1e", "f57d4f7fee6ed178", "06f067aa72176fba", "0a637dc5a2c898a6", "113f9804bef90dae", "1b710b35131c471b",
  "28db77f523047d84", "32caab7b40c72493", "3c9ebe0a15c9bebc", "431d67c49c100d4c", "4cc5d4becb3e42b6", "597f299cfc657e2a", "5fcb6fab3ad6faec", "6c44198c4a475817",
].map((h) => BigInt(`0x${h}`));
const MASK64 = (1n << 64n) - 1n;
const rotr = (x: bigint, n: bigint) => ((x >> n) | (x << (64n - n))) & MASK64;

/** SHA-512 d'un tableau d'octets (synchrone, BigInt). */
export function sha512(data: Uint8Array): Uint8Array {
  const H = ["6a09e667f3bcc908", "bb67ae8584caa73b", "3c6ef372fe94f82b", "a54ff53a5f1d36f1", "510e527fade682d1", "9b05688c2b3e6c1f", "1f83d9abfb41bd6b", "5be0cd19137e2179"].map((h) => BigInt(`0x${h}`));
  const total = Math.ceil((data.length + 17) / 128) * 128;
  const buf = new Uint8Array(total);
  buf.set(data); buf[data.length] = 0x80;
  new DataView(buf.buffer).setBigUint64(total - 8, BigInt(data.length) * 8n);
  const w = new Array<bigint>(80);
  for (let off = 0; off < total; off += 128) {
    const dv = new DataView(buf.buffer, off, 128);
    for (let i = 0; i < 16; i++) w[i] = dv.getBigUint64(i * 8);
    for (let i = 16; i < 80; i++) {
      const s0 = rotr(w[i - 15], 1n) ^ rotr(w[i - 15], 8n) ^ (w[i - 15] >> 7n);
      const s1 = rotr(w[i - 2], 19n) ^ rotr(w[i - 2], 61n) ^ (w[i - 2] >> 6n);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & MASK64;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 80; i++) {
      const S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n);
      const t1 = (h + S1 + ((e & f) ^ (~e & MASK64 & g)) + K512[i] + w[i]) & MASK64;
      const S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) & MASK64;
      h = g; g = f; f = e; e = (d + t1) & MASK64; d = c; c = b; b = a; a = (t1 + t2) & MASK64;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) & MASK64; });
  }
  const out = new Uint8Array(64);
  const odv = new DataView(out.buffer);
  H.forEach((v, i) => odv.setBigUint64(i * 8, v));
  return out;
}

/** Octets aléatoires du système (crypto.getRandomValues) ; jamais de repli sur Math.random pour les usages sécurisés. */
export function systemRandomBytes(length: number): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.getRandomValues) throw new RandomDomainError("Le générateur sécurisé du système n'est pas disponible ici.");
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += 65536) c.getRandomValues(out.subarray(i, Math.min(length, i + 65536)));
  return out;
}

/** Entier uniforme dans [0, n) avec le générateur du système (rejet sans biais). */
export function secureBelow(n: number): number {
  if (!Number.isSafeInteger(n) || n < 1) fail("La borne doit être un entier supérieur ou égal à 1.");
  const limit = BigInt(n);
  const bits = limit.toString(2).length;
  const bytes = Math.ceil(bits / 8);
  const mask = (1n << BigInt(bits)) - 1n;
  for (;;) {
    let r = 0n;
    for (const b of systemRandomBytes(bytes)) r = (r << 8n) | BigInt(b);
    r &= mask;
    if (r < limit) return Number(r);
  }
}

const bitLength = (n: number): number => { let k = 0; let x = n; while (x >= 1) { x = Math.floor(x / 2); k++; } return k; };
/** Variante de lgamma (Lanczos) : suffit au test d'acceptation de BTRS (binomialvariate). */
function lgamma(x: number): number {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export type PyRandomSeed = number | bigint | string | undefined;

export class PyRandom {
  private mt = new Uint32Array(N);
  private mti = N + 1;
  private gaussNext: number | null = null;

  constructor(seed?: PyRandomSeed) { this.seed(seed); }

  // ── génération brute (MT19937) ──
  private initGenrand(s: number): void {
    const mt = this.mt;
    mt[0] = s >>> 0;
    for (let i = 1; i < N; i++) { const prev = mt[i - 1] ^ (mt[i - 1] >>> 30); mt[i] = (Math.imul(1812433253, prev) + i) >>> 0; }
    this.mti = N;
  }
  private initByArray(key: number[]): void {
    const mt = this.mt;
    this.initGenrand(19650218);
    let i = 1, j = 0;
    for (let k = Math.max(N, key.length); k > 0; k--) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1664525)) + key[j] + j) >>> 0;
      i++; j++;
      if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (let k = N - 1; k > 0; k--) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1566083941)) - i) >>> 0;
      i++;
      if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
    }
    mt[0] = 0x80000000;
  }
  /** 32 bits uniformes (genrand_uint32). */
  genrand(): number {
    const mt = this.mt;
    if (this.mti >= N) {
      let kk = 0, y: number;
      for (; kk < N - M; kk++) { y = (mt[kk] & UPPER) | (mt[kk + 1] & LOWER); mt[kk] = mt[kk + M] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0); }
      for (; kk < N - 1; kk++) { y = (mt[kk] & UPPER) | (mt[kk + 1] & LOWER); mt[kk] = mt[kk + (M - N)] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0); }
      y = (mt[N - 1] & UPPER) | (mt[0] & LOWER); mt[N - 1] = mt[M - 1] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0);
      this.mti = 0;
    }
    let y = mt[this.mti++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  }

  // ── graine ──
  /** `random.seed(a)` : entier (BigInt/number entier) ou texte (SHA-512, version 2) ; sans argument, entropie du système. */
  seed(a?: PyRandomSeed): void {
    this.gaussNext = null;
    let n: bigint;
    if (a === undefined) {
      n = 0n;
      for (const b of systemRandomBytes(32)) n = (n << 8n) | BigInt(b);
    } else if (typeof a === "string") {
      const bytes = new TextEncoder().encode(a);
      const digest = sha512(bytes);
      n = 0n;
      for (const b of bytes) n = (n << 8n) | BigInt(b);
      for (const b of digest) n = (n << 8n) | BigInt(b);
    } else if (typeof a === "bigint") n = a < 0n ? -a : a;
    else { if (!Number.isInteger(a)) fail("La graine doit être un entier ou un texte."); n = BigInt(Math.abs(a)); }
    const key: number[] = [];
    if (n === 0n) key.push(0);
    while (n > 0n) { key.push(Number(n & 0xffffffffn)); n >>= 32n; }
    this.initByArray(key);
  }

  /** `random.getstate()` sous forme de texte ré-injectable dans `setState`. */
  getState(): string {
    return `MT3;${this.mti};${this.gaussNext === null ? "-" : String(this.gaussNext)};${Array.from(this.mt, (v) => v.toString(16)).join(",")}`;
  }
  setState(state: string): void {
    const parts = state.trim().split(";");
    const words = (parts[3] ?? "").split(",");
    if (parts[0] !== "MT3" || parts.length !== 4 || words.length !== N) return fail("État invalide : utilisez une valeur produite par etat-aleatoire.");
    const mti = Number(parts[1]);
    if (!Number.isInteger(mti) || mti < 0 || mti > N) fail("État invalide : position hors limites.");
    const gauss = parts[2] === "-" ? null : Number(parts[2]);
    if (gauss !== null && !Number.isFinite(gauss)) fail("État invalide : valeur gaussienne.");
    const next = new Uint32Array(N);
    words.forEach((w, i) => { if (!/^[0-9a-f]{1,8}$/.test(w)) fail("État invalide : mot illisible."); next[i] = parseInt(w, 16) >>> 0; });
    this.mt = next; this.mti = mti; this.gaussNext = gauss;
  }

  // ── nombres de base ──
  /** `random.random()` : flottant dans [0.0, 1.0) sur 53 bits. */
  random(): number { const a = this.genrand() >>> 5, b = this.genrand() >>> 6; return (a * 67108864 + b) / 9007199254740992; }
  /** `random.getrandbits(k)` (k ≥ 1). */
  getrandbits(k: number): bigint {
    if (!Number.isInteger(k) || k < 0) return fail("Le nombre de bits doit être un entier positif.");
    if (k === 0) return 0n;
    if (k <= 32) return BigInt(this.genrand() >>> (32 - k));
    const words = Math.floor((k - 1) / 32) + 1;
    let result = 0n, left = k;
    for (let i = 0; i < words; i++) {
      let r = this.genrand();
      if (left < 32) r >>>= 32 - left;
      result |= BigInt(r) << BigInt(32 * i);
      left -= 32;
    }
    return result;
  }
  /** `random.randbytes(n)` (octets little-endian de getrandbits(8n)). */
  randbytes(n: number): Uint8Array {
    if (!Number.isInteger(n) || n < 0) fail("Le nombre d'octets doit être un entier positif.");
    const v = this.getrandbits(n * 8);
    const out = new Uint8Array(n);
    for (let i = 0, x = v; i < n; i++, x >>= 8n) out[i] = Number(x & 0xffn);
    return out;
  }
  /** `_randbelow(n)` : entier dans [0, n), n ≥ 1 (jusqu'à 2^53). */
  randbelow(n: number): number {
    if (!Number.isSafeInteger(n) || n < 1) return fail("La borne doit être un entier supérieur ou égal à 1.");
    const k = bitLength(n);
    if (k <= 32) { let r = this.genrand() >>> (32 - k); while (r >= n) r = this.genrand() >>> (32 - k); return r; }
    const limit = BigInt(n);
    let r = this.getrandbits(k);
    while (r >= limit) r = this.getrandbits(k);
    return Number(r);
  }
  /** `random.randrange(start, stop, step)`. */
  randrange(start: number, stop?: number, step = 1): number {
    if (stop === undefined) { if (start > 0) return this.randbelow(start); return fail("randrange : la borne supérieure doit être positive."); }
    const width = stop - start;
    if (step === 1) { if (width > 0) return start + this.randbelow(width); return fail(`Intervalle vide pour randrange (${start}, ${stop}).`); }
    let n: number;
    if (step > 0) n = Math.floor((width + step - 1) / step);
    else if (step < 0) n = Math.floor((width + step + 1) / step);
    else return fail("Le pas de randrange ne peut pas être nul.");
    if (n <= 0) return fail(`Intervalle vide pour randrange (${start}, ${stop}, ${step}).`);
    return start + step * this.randbelow(n);
  }
  /** `random.randint(a, b)` (bornes incluses). */
  randint(a: number, b: number): number {
    if (b < a) return fail(`Intervalle vide pour randint (${a}, ${b}).`);
    return this.randrange(a, b + 1);
  }

  // ── séquences ──
  choice<T>(items: readonly T[]): T {
    if (!items.length) return fail("Impossible de choisir dans une liste vide.");
    return items[this.randbelow(items.length)];
  }
  /** `random.shuffle(x)` en place (Fisher-Yates de CPython : de la fin vers le début). */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i >= 1; i--) { const j = this.randbelow(i + 1); [items[i], items[j]] = [items[j], items[i]]; }
    return items;
  }
  /** Indices de `random.sample(range(n), k)` : même algorithme que CPython (réserve ou ensemble selon la taille). */
  sampleIndices(n: number, k: number): number[] {
    if (!Number.isInteger(k) || k < 0 || k > n) return fail("L'échantillon est plus grand que la population (ou négatif).");
    let setsize = 21;
    if (k > 5) setsize += 4 ** Math.ceil(Math.log(k * 3) / Math.log(4));
    const result: number[] = new Array(k);
    if (n <= setsize) {
      const pool = Array.from({ length: n }, (_, i) => i);
      for (let i = 0; i < k; i++) { const j = this.randbelow(n - i); result[i] = pool[j]; pool[j] = pool[n - i - 1]; }
    } else {
      const selected = new Set<number>();
      for (let i = 0; i < k; i++) { let j = this.randbelow(n); while (selected.has(j)) j = this.randbelow(n); selected.add(j); result[i] = j; }
    }
    return result;
  }
  sample<T>(items: readonly T[], k: number): T[] { return this.sampleIndices(items.length, k).map((i) => items[i]); }
  /** `random.choices(population, weights, k=k)` (avec remise ; poids facultatifs). */
  choices<T>(items: readonly T[], k: number, weights?: readonly number[]): T[] {
    const n = items.length;
    if (!Number.isInteger(k) || k < 0) fail("Le nombre de tirages doit être un entier positif.");
    if (!n) { if (k === 0) return []; return fail("Impossible de choisir dans une liste vide."); }
    if (!weights) return Array.from({ length: k }, () => items[Math.floor(this.random() * n)]);
    if (weights.length !== n) fail("Le nombre de poids ne correspond pas au nombre d'éléments.");
    const cum: number[] = []; let acc = 0;
    for (const w of weights) { acc += w; cum.push(acc); }
    const total = cum[n - 1];
    if (!(total > 0)) fail("Le total des poids doit être supérieur à zéro.");
    if (!Number.isFinite(total)) fail("Le total des poids doit être fini.");
    const hi = n - 1;
    return Array.from({ length: k }, () => {
      const x = this.random() * total; let lo = 0, h = hi;
      while (lo < h) { const mid = (lo + h) >> 1; if (x < cum[mid]) h = mid; else lo = mid + 1; }
      return items[lo];
    });
  }

  // ── lois de probabilité ──
  uniform(a: number, b: number): number { return a + (b - a) * this.random(); }
  triangular(low = 0, high = 1, mode?: number): number {
    const u0 = this.random();
    let u = u0, lo = low, hi = high, c: number;
    if (mode === undefined) c = 0.5; else { if (high === low) return low; c = (mode - low) / (high - low); }
    if (u > c) { u = 1 - u; c = 1 - c; [lo, hi] = [hi, lo]; }
    return lo + (hi - lo) * Math.sqrt(u * c);
  }
  normalvariate(mu = 0, sigma = 1): number {
    let z: number;
    for (;;) {
      const u1 = this.random(), u2 = 1 - this.random();
      z = NV_MAGICCONST * (u1 - 0.5) / u2;
      if (z * z / 4 <= -Math.log(u2)) break;
    }
    return mu + z * sigma;
  }
  gauss(mu = 0, sigma = 1): number {
    let z = this.gaussNext;
    this.gaussNext = null;
    if (z === null) {
      const x2pi = this.random() * TWOPI, g2rad = Math.sqrt(-2 * Math.log(1 - this.random()));
      z = Math.cos(x2pi) * g2rad;
      this.gaussNext = Math.sin(x2pi) * g2rad;
    }
    return mu + z * sigma;
  }
  lognormvariate(mu: number, sigma: number): number { return Math.exp(this.normalvariate(mu, sigma)); }
  expovariate(lambd = 1): number {
    if (lambd === 0) return fail("lambd ne peut pas être nul.");
    return -Math.log(1 - this.random()) / lambd;
  }
  vonmisesvariate(mu: number, kappa: number): number {
    if (kappa <= 1e-6) return TWOPI * this.random();
    const s = 0.5 / kappa, r = s + Math.sqrt(1 + s * s);
    let z: number;
    for (;;) {
      const u1 = this.random();
      z = Math.cos(Math.PI * u1);
      const d = z / (r + z), u2 = this.random();
      if (u2 < 1 - d * d || u2 <= (1 - d) * Math.exp(d)) break;
    }
    const q = 1 / r, f = (q + z) / (1 + q * z), u3 = this.random();
    const mod = (x: number) => ((x % TWOPI) + TWOPI) % TWOPI;
    return u3 > 0.5 ? mod(mu + Math.acos(f)) : mod(mu - Math.acos(f));
  }
  gammavariate(alpha: number, beta: number): number {
    if (!(alpha > 0) || !(beta > 0)) return fail("gammavariate : alpha et beta doivent être supérieurs à zéro.");
    if (alpha > 1) {
      const ainv = Math.sqrt(2 * alpha - 1), bbb = alpha - LOG4, ccc = alpha + ainv;
      for (;;) {
        const u1 = this.random();
        if (!(1e-7 < u1 && u1 < 0.9999999)) continue;
        const u2 = 1 - this.random(), v = Math.log(u1 / (1 - u1)) / ainv, x = alpha * Math.exp(v), z = u1 * u1 * u2, r = bbb + ccc * v - x;
        if (r + SG_MAGICCONST - 4.5 * z >= 0 || r >= Math.log(z)) return x * beta;
      }
    }
    if (alpha === 1) return -Math.log(1 - this.random()) * beta;
    for (;;) {
      const u = this.random(), b = (Math.E + alpha) / Math.E, p = b * u;
      const x = p <= 1 ? p ** (1 / alpha) : -Math.log((b - p) / alpha);
      const u1 = this.random();
      if (p > 1) { if (u1 <= x ** (alpha - 1)) return x * beta; } else if (u1 <= Math.exp(-x)) return x * beta;
    }
  }
  betavariate(alpha: number, beta: number): number {
    const y = this.gammavariate(alpha, 1);
    return y ? y / (y + this.gammavariate(beta, 1)) : 0;
  }
  paretovariate(alpha: number): number { const u = 1 - this.random(); return u ** (-1 / alpha); }
  weibullvariate(alpha: number, beta: number): number { const u = 1 - this.random(); return alpha * (-Math.log(u)) ** (1 / beta); }
  /** `random.binomialvariate(n, p)` (Python 3.12) : géométrique de Devroye pour n·p < 10, sinon BTRS de Hörmann. */
  binomialvariate(n = 1, p = 0.5): number {
    if (n < 0) fail("n doit être positif ou nul.");
    if (p <= 0 || p >= 1) { if (p === 0) return 0; if (p === 1) return n; return fail("p doit être compris entre 0.0 et 1.0."); }
    if (n === 1) return this.random() < p ? 1 : 0;
    if (p > 0.5) return n - this.binomialvariate(n, 1 - p);
    if (n * p < 10) {
      let x = 0, y = 0;
      const c = Math.log2(1 - p);
      if (!c) return x;
      for (;;) { y += Math.floor(Math.log2(this.random()) / c) + 1; if (y > n) return x; x++; }
    }
    const spq = Math.sqrt(n * p * (1 - p)), b = 1.15 + 2.53 * spq, a = -0.0873 + 0.0248 * b + 0.01 * p, c = n * p + 0.5, vr = 0.92 - 4.2 / b;
    let setup = false, alpha = 0, lpq = 0, m = 0, h = 0;
    for (;;) {
      let u = this.random(); u -= 0.5;
      const us = 0.5 - Math.abs(u), k = Math.floor((2 * a / us + b) * u + c);
      if (k < 0 || k > n) continue;
      let v = this.random();
      if (us >= 0.07 && v <= vr) return k;
      if (!setup) { alpha = (2.83 + 5.1 / b) * spq; lpq = Math.log(p / (1 - p)); m = Math.floor((n + 1) * p); h = lgamma(m + 1) + lgamma(n - m + 1); setup = true; }
      v *= alpha / (a / (us * us) + b);
      if (Math.log(v) <= h - lgamma(k + 1) - lgamma(n - k + 1) + (k - m) * lpq) return k;
    }
  }
}

/** Générateur global du module (comme l'instance cachée `random._inst` de Python) : partagé par toutes les commandes. */
export const globalRandom = new PyRandom();
