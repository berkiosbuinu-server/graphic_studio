// numLib v1.0.0 — moteur de tableaux numériques N-D, équivalent de NumPy (module pur : sans DOM, sans eval, sans dépendance).
//
// Format texte des tableaux (celui que lisent et écrivent les commandes) :
//   • style « texte » (≤ 2 dimensions, compatible avec les commandes « Matrices & vecteurs ») :
//       vecteur  « 1, 2, 3 »     matrice « 1, 2; 3, 4 »     une seule ligne « 1, 2, 3; »     scalaire « 5 »
//   • style « crochets » (toutes dimensions, comme NumPy) : « [[1, 2], [3, 4]] », « [[[1, 2]], [[3, 4]]] », « [] ».
//   • valeurs : nombres décimaux avec le POINT, nan, inf, -inf, true/false (lus comme 1/0).
// Les résultats reprennent le style du premier tableau passé à la commande (crochets au-delà de 2 dimensions).
// Les indices et les axes suivent NumPy : à partir de 0, les négatifs comptent depuis la fin.
// Tous les calculs sont en double précision ; les sorties sont arrondies à 12 chiffres significatifs.
export class NumDomainError extends Error {}
const fail = (message: string): never => { throw new NumDomainError(message); };

export interface NDArray { readonly shape: number[]; readonly data: number[]; }
export type ArrayStyle = "text" | "brackets";
export interface ParsedArray { arr: NDArray; style: ArrayStyle; }

/** Nombre total de valeurs et nombre de dimensions acceptés : borne le coût de chaque commande. */
export const MAX_SIZE = 100_000;
export const MAX_NDIM = 8;
export const EPS = 2.220446049250313e-16;

export const sizeOf = (shape: readonly number[]): number => shape.reduce((a, b) => a * b, 1);
export function make(shape: number[], data: number[]): NDArray {
  if (shape.length > MAX_NDIM) fail(`Au plus ${MAX_NDIM} dimensions sont acceptées.`);
  if (data.length > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  if (shape.some((n) => !Number.isInteger(n) || n < 0) || sizeOf(shape) !== data.length) fail(`Forme (${shape.join(", ")}) incompatible avec ${data.length} valeurs.`);
  return { shape, data };
}
export const scalar = (x: number): NDArray => ({ shape: [], data: [x] });
export const vector = (data: number[]): NDArray => make([data.length], data);
export const matrix = (rows: number, cols: number, data: number[]): NDArray => make([rows, cols], data);
export const ndim = (a: NDArray): number => a.shape.length;

// ───────────────────────────── lecture et écriture ─────────────────────────────
export function formatNumber(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  const r = Number(x.toPrecision(12));
  return Object.is(r, -0) || r === 0 ? "0" : String(r);
}

const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseToken(tok: string, label: string): number {
  if (NUM_RE.test(tok)) return Number(tok);
  const t = tok.toLowerCase();
  if (t === "nan") return NaN;
  if (t === "inf" || t === "+inf" || t === "infinity") return Infinity;
  if (t === "-inf" || t === "-infinity") return -Infinity;
  if (t === "true" || t === "vrai") return 1;
  if (t === "false" || t === "faux") return 0;
  return fail(`${label} : « ${tok} » n'est pas un nombre (séparateur décimal : le point).`);
}

function shapeOfNested(v: unknown, depth = 0): number[] {
  if (!Array.isArray(v)) return [];
  if (depth >= MAX_NDIM) fail(`Au plus ${MAX_NDIM} dimensions sont acceptées.`);
  if (v.length === 0) return [0];
  const sub = shapeOfNested(v[0], depth + 1);
  for (const item of v) {
    const s = shapeOfNested(item, depth + 1);
    if (s.length !== sub.length || s.some((n, i) => n !== sub[i])) fail("Le tableau est irrégulier : toutes les lignes doivent avoir la même taille.");
  }
  return [v.length, ...sub];
}
function flattenNested(v: unknown, out: number[]): void {
  if (Array.isArray(v)) for (const item of v) flattenNested(item, out); else out.push(v as number);
}

function parseBrackets(s: string, label: string): NDArray {
  let i = 0;
  const skip = (): void => { while (i < s.length && /\s/.test(s[i])) i++; };
  const value = (depth: number): unknown => {
    skip();
    if (depth > MAX_NDIM) fail(`Au plus ${MAX_NDIM} dimensions sont acceptées.`);
    if (s[i] === "[") {
      i++; const items: unknown[] = []; skip();
      if (s[i] === "]") { i++; return items; }
      for (;;) {
        items.push(value(depth + 1)); skip();
        if (s[i] === ",") { i++; continue; }
        if (s[i] === "]") { i++; return items; }
        return fail(`${label} : « ] » ou « , » attendu à la position ${i + 1}.`);
      }
    }
    const start = i;
    while (i < s.length && !/[\s,\]\[]/.test(s[i])) i++;
    if (i === start) return fail(`${label} : valeur attendue à la position ${i + 1}.`);
    return parseToken(s.slice(start, i), label);
  };
  const root = value(0); skip();
  if (i < s.length) fail(`${label} : texte inattendu après la fin du tableau (« ${s.slice(i, i + 10)} »).`);
  const shape = shapeOfNested(root);
  const data: number[] = []; flattenNested(root, data);
  return make(shape, data);
}

/** Lit un tableau écrit en texte (voir l'en-tête du fichier) ; renvoie aussi le style utilisé. */
export function parseArray(text: string, label = "Le tableau"): ParsedArray {
  const s = text.trim();
  if (s === "") return fail(`${label} est vide.`);
  if (s.includes("[")) return { arr: parseBrackets(s, label), style: "brackets" };
  const rows = s.split(/[;\n]/).map((r) => r.trim()).filter((r) => r !== "");
  const cells = rows.map((r) => r.split(/[,\s]+/).filter((v) => v !== ""));
  const twoD = s.includes(";") || cells.length > 1;
  if (!twoD) {
    if (cells[0].length === 1 && !s.includes(",")) return { arr: scalar(parseToken(cells[0][0], label)), style: "text" };
    return { arr: vector(cells[0].map((t) => parseToken(t, label))), style: "text" };
  }
  const width = cells[0].length;
  if (cells.some((r) => r.length !== width)) fail(`${label} est irrégulier : toutes les lignes doivent avoir le même nombre de valeurs.`);
  return { arr: matrix(cells.length, width, cells.flatMap((r) => r.map((t) => parseToken(t, label)))), style: "text" };
}

function nested(shape: number[], data: number[], offset: number, dim: number, stride: number[]): string {
  if (dim === shape.length) return formatNumber(data[offset]);
  const parts: string[] = [];
  for (let i = 0; i < shape[dim]; i++) parts.push(nested(shape, data, offset + i * stride[dim], dim + 1, stride));
  return `[${parts.join(", ")}]`;
}
function stridesOf(shape: readonly number[]): number[] {
  const st = new Array<number>(shape.length).fill(1);
  for (let i = shape.length - 2; i >= 0; i--) st[i] = st[i + 1] * shape[i + 1];
  return st;
}

/** Écrit un tableau : « texte » jusqu'à 2 dimensions (si le style le demande), « crochets » sinon. */
export function formatArray(a: NDArray, style: ArrayStyle = "text"): string {
  if (a.shape.length === 0) return formatNumber(a.data[0]);
  if (style === "brackets" || a.shape.length > 2 || a.data.length === 0) return nested(a.shape, a.data, 0, 0, stridesOf(a.shape));
  if (a.shape.length === 1) return a.data.map(formatNumber).join(", ");
  const [r, c] = a.shape;
  const lines: string[] = [];
  for (let i = 0; i < r; i++) lines.push(a.data.slice(i * c, (i + 1) * c).map(formatNumber).join(", "));
  return r === 1 ? `${lines[0]};` : lines.join("; ");
}

/** Lit une forme : « 2, 3 », « (2, 3) », « 2x3 », « 5 », « -1, 4 » (un -1 au plus, uniquement pour reshape). */
export function parseShape(text: string, allowInfer = false): number[] {
  const parts = text.trim().split(/[\s,x×;()[\]]+/).filter((v) => v !== "");
  if (parts.length === 0) return fail("Forme vide : écrivez par exemple « 2, 3 ».");
  const shape = parts.map((p) => { const n = Number(p); return Number.isInteger(n) ? n : fail(`Forme invalide : « ${p} » n'est pas un entier.`); });
  if (shape.length > MAX_NDIM) fail(`Au plus ${MAX_NDIM} dimensions sont acceptées.`);
  const infer = shape.filter((n) => n === -1).length;
  if (shape.some((n) => n < -1 || (n === -1 && !allowInfer)) || infer > 1) fail("Forme invalide : les dimensions sont des entiers positifs ou nuls (un seul -1 est permis pour reshape).");
  if (!allowInfer && sizeOf(shape) > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  return shape;
}

// ───────────────────────────── diffusion (broadcasting) ─────────────────────────────
export function broadcastShape(a: readonly number[], b: readonly number[]): number[] {
  const n = Math.max(a.length, b.length), out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = a[a.length - 1 - i] ?? 1, y = b[b.length - 1 - i] ?? 1;
    if (x !== y && x !== 1 && y !== 1) fail(`Dimensions incompatibles pour un calcul terme à terme : (${a.join(", ")}) et (${b.join(", ")}).`);
    out.unshift(x === 1 ? y : x);
  }
  return out;
}
/** Valeurs de `a` étendues (diffusées) à la forme `out`. */
export function expandTo(a: NDArray, out: readonly number[]): number[] {
  if (a.shape.length === out.length && a.shape.every((n, i) => n === out[i])) return a.data;
  const nd = out.length, size = sizeOf(out), sstr = new Array<number>(nd).fill(0);
  let st = 1;
  for (let i = a.shape.length - 1; i >= 0; i--) { sstr[nd - (a.shape.length - i)] = a.shape[i] === 1 ? 0 : st; st *= a.shape[i]; }
  const res = new Array<number>(size), idx = new Array<number>(nd).fill(0);
  let src = 0;
  for (let k = 0; k < size; k++) {
    res[k] = a.data[src];
    for (let d = nd - 1; d >= 0; d--) { idx[d]++; src += sstr[d]; if (idx[d] < out[d]) break; src -= sstr[d] * out[d]; idx[d] = 0; }
  }
  return res;
}
export function binary(a: NDArray, b: NDArray, f: (x: number, y: number) => number): NDArray {
  const shape = broadcastShape(a.shape, b.shape), da = expandTo(a, shape), db = expandTo(b, shape);
  return make(shape, da.map((x, i) => f(x, db[i])));
}
export const mapArray = (a: NDArray, f: (x: number) => number): NDArray => ({ shape: a.shape, data: a.data.map(f) });
export function ternary(a: NDArray, b: NDArray, c: NDArray, f: (x: number, y: number, z: number) => number): NDArray {
  const shape = broadcastShape(broadcastShape(a.shape, b.shape), c.shape);
  const da = expandTo(a, shape), db = expandTo(b, shape), dc = expandTo(c, shape);
  return make(shape, da.map((x, i) => f(x, db[i], dc[i])));
}

// ───────────────────────────── fonctions terme à terme ─────────────────────────────
/** Arrondi au plus proche, les demi-valeurs allant au pair (comme numpy.rint et Python round). */
export function rint(x: number): number {
  if (!Number.isFinite(x)) return x;
  return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x);
}
export function roundDecimals(x: number, d: number): number {
  if (!Number.isFinite(x)) return x;
  if (d === 0) return rint(x);
  if (d > 0) { const f = 10 ** d; const y = rint(x * f) / f; return Number.isFinite(y) ? y : x; }
  const f = 10 ** -d; return rint(x / f) * f;
}
const gcd2 = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const integerOnly = (x: number, what: string): number => Number.isInteger(x) ? x : fail(`${what} attend des entiers (reçu ${formatNumber(x)}).`);

export const UNARY: Readonly<Record<string, (x: number) => number>> = {
  abs: Math.abs, sqrt: Math.sqrt, cbrt: Math.cbrt, square: (x) => x * x, exp: Math.exp, expm1: Math.expm1, log: Math.log, log2: Math.log2, log10: Math.log10, log1p: Math.log1p,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  arcsinh: Math.asinh, arccosh: Math.acosh, arctanh: Math.atanh,
  floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc, rint, sign: (x) => (Number.isNaN(x) ? NaN : Math.sign(x)), negative: (x) => -x, reciprocal: (x) => 1 / x,
  radians: (x) => (x * Math.PI) / 180, degrees: (x) => (x * 180) / Math.PI,
  isnan: (x) => (Number.isNaN(x) ? 1 : 0), isinf: (x) => (x === Infinity || x === -Infinity ? 1 : 0), isfinite: (x) => (Number.isFinite(x) ? 1 : 0),
  logical_not: (x) => (x === 0 ? 1 : 0),
};
export const BINARY: Readonly<Record<string, (x: number, y: number) => number>> = {
  add: (x, y) => x + y, subtract: (x, y) => x - y, multiply: (x, y) => x * y, divide: (x, y) => x / y,
  floor_divide: (x, y) => Math.floor(x / y),
  mod: (x, y) => { if (y === 0) return NaN; const r = x % y; return r !== 0 && (r < 0) !== (y < 0) ? r + y : r; },
  power: (x, y) => x ** y, maximum: (x, y) => (Number.isNaN(x) || Number.isNaN(y) ? NaN : Math.max(x, y)), minimum: (x, y) => (Number.isNaN(x) || Number.isNaN(y) ? NaN : Math.min(x, y)),
  arctan2: Math.atan2, hypot: Math.hypot, copysign: (x, y) => (Object.is(y, -0) || y < 0 ? -Math.abs(x) : Math.abs(x)),
  gcd: (x, y) => gcd2(integerOnly(x, "gcd"), integerOnly(y, "gcd")),
  lcm: (x, y) => { integerOnly(x, "lcm"); integerOnly(y, "lcm"); return x === 0 || y === 0 ? 0 : Math.abs(x / gcd2(x, y) * y); },
  equal: (x, y) => (x === y ? 1 : 0), not_equal: (x, y) => (x !== y ? 1 : 0), greater: (x, y) => (x > y ? 1 : 0), greater_equal: (x, y) => (x >= y ? 1 : 0),
  less: (x, y) => (x < y ? 1 : 0), less_equal: (x, y) => (x <= y ? 1 : 0),
  logical_and: (x, y) => (x !== 0 && y !== 0 ? 1 : 0), logical_or: (x, y) => (x !== 0 || y !== 0 ? 1 : 0), logical_xor: (x, y) => ((x !== 0) !== (y !== 0) ? 1 : 0),
};
export const isclose = (a: NDArray, b: NDArray, rtol = 1e-5, atol = 1e-8): NDArray =>
  binary(a, b, (x, y) => (x === y || Math.abs(x - y) <= atol + rtol * Math.abs(y) ? 1 : 0));

// ───────────────────────────── axes et réductions ─────────────────────────────
export function normAxis(axis: number, nd: number): number {
  if (!Number.isInteger(axis)) fail("L'axe doit être un entier.");
  const k = axis < 0 ? axis + nd : axis;
  if (k < 0 || k >= nd) fail(`L'axe ${axis} est hors limites pour un tableau à ${nd} dimension(s).`);
  return k;
}
function splitAxis(shape: readonly number[], k: number): { outer: number; n: number; inner: number } {
  return { outer: sizeOf(shape.slice(0, k)), n: shape[k], inner: sizeOf(shape.slice(k + 1)) };
}
/** Applique `fn` à chaque fibre (vecteur le long de l'axe) ; `fn` renvoie un vecteur de longueur fixe m qui remplace l'axe. */
export function alongAxis(a: NDArray, axis: number, fn: (v: number[]) => number[]): NDArray {
  const k = normAxis(axis, a.shape.length), { outer, n, inner } = splitAxis(a.shape, k);
  if (outer * inner === 0) { const m = fn(new Array<number>(n).fill(0)).length; return make(a.shape.map((d, i) => (i === k ? m : d)), []); }
  let m = -1, out: number[] = [];
  for (let o = 0; o < outer; o++) for (let i = 0; i < inner; i++) {
    const fiber = new Array<number>(n);
    for (let j = 0; j < n; j++) fiber[j] = a.data[(o * n + j) * inner + i];
    const r = fn(fiber);
    if (m < 0) { m = r.length; out = new Array<number>(outer * m * inner); }
    for (let j = 0; j < m; j++) out[(o * m + j) * inner + i] = r[j];
  }
  return make(a.shape.map((d, i) => (i === k ? m : d)), out);
}
/** Réduction : tout le tableau (axis = null) ou une dimension. */
export function reduce(a: NDArray, axis: number | null, f: (v: number[]) => number): NDArray {
  if (axis === null) return scalar(f(a.data));
  const k = normAxis(axis, a.shape.length), r = alongAxis(a, k, (v) => [f(v)]);
  return make(a.shape.filter((_, i) => i !== k), r.data);
}
export const flat = (a: NDArray): NDArray => make([a.data.length], a.data);
/** Applique `fn` le long d'un axe (ou sur le tableau aplati si axis = null). */
export function alongOrFlat(a: NDArray, axis: number | null, fn: (v: number[]) => number[]): NDArray {
  if (axis === null) return vector(fn(a.data));
  return alongAxis(a, axis, fn);
}

const hasNaN = (v: number[]): boolean => v.some(Number.isNaN);
export const stat = {
  sum: (v: number[]): number => { let s = 0; for (const x of v) s += x; return s; },
  prod: (v: number[]): number => { let s = 1; for (const x of v) s *= x; return s; },
  mean: (v: number[]): number => (v.length === 0 ? NaN : stat.sum(v) / v.length),
  min: (v: number[]): number => { if (!v.length) return fail("min/max : tableau vide."); if (hasNaN(v)) return NaN; return v.reduce((m, x) => (x < m ? x : m)); },
  max: (v: number[]): number => { if (!v.length) return fail("min/max : tableau vide."); if (hasNaN(v)) return NaN; return v.reduce((m, x) => (x > m ? x : m)); },
  ptp: (v: number[]): number => stat.max(v) - stat.min(v),
  variance: (v: number[], ddof = 0): number => { if (!v.length) return NaN; const m = stat.mean(v); let s = 0; for (const x of v) s += (x - m) * (x - m); const d = v.length - ddof; return d <= 0 ? NaN : s / d; },
  std: (v: number[], ddof = 0): number => Math.sqrt(stat.variance(v, ddof)),
  argmin: (v: number[]): number => { if (!v.length) return fail("argmin/argmax : tableau vide."); const n = v.findIndex(Number.isNaN); if (n >= 0) return n; let b = 0; for (let i = 1; i < v.length; i++) if (v[i] < v[b]) b = i; return b; },
  argmax: (v: number[]): number => { if (!v.length) return fail("argmin/argmax : tableau vide."); const n = v.findIndex(Number.isNaN); if (n >= 0) return n; let b = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i; return b; },
  /** Quantile q dans [0, 1], interpolation linéaire (méthode par défaut de NumPy). */
  quantile: (v: number[], q: number): number => {
    if (!(q >= 0 && q <= 1)) fail("Le quantile doit être compris entre 0 et 1 (pourcentage entre 0 et 100).");
    if (!v.length) return NaN; if (hasNaN(v)) return NaN;
    const s = [...v].sort((x, y) => x - y), pos = q * (s.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos), g = pos - lo;
    return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * g;
  },
  median: (v: number[]): number => stat.quantile(v, 0.5),
  count: (v: number[]): number => v.reduce((n, x) => n + (x !== 0 ? 1 : 0), 0),
  any: (v: number[]): number => (v.some((x) => x !== 0) ? 1 : 0),
  all: (v: number[]): number => (v.every((x) => x !== 0) ? 1 : 0),
};
export const dropNaN = (v: number[]): number[] => v.filter((x) => !Number.isNaN(x));
export const cumulate = (v: number[], f: (acc: number, x: number) => number): number[] => { const out: number[] = []; let acc = 0; v.forEach((x, i) => { acc = i === 0 ? x : f(acc, x); out.push(acc); }); return out; };
export function diff(a: NDArray, n: number, axis: number): NDArray {
  if (!Number.isInteger(n) || n < 0) fail("n doit être un entier positif ou nul.");
  let r = a;
  for (let t = 0; t < n; t++) {
    if (r.shape[normAxis(axis, r.shape.length)] === 0) break;
    r = alongAxis(r, axis, (v) => v.slice(1).map((x, i) => x - v[i]));
  }
  return r;
}
const nanLast = (x: number, y: number): number => (Number.isNaN(x) ? (Number.isNaN(y) ? 0 : 1) : Number.isNaN(y) ? -1 : x - y);
export function sortArray(a: NDArray, axis: number | null): NDArray {
  return alongOrFlat(a, axis, (v) => [...v].sort(nanLast));
}
export function argsortArray(a: NDArray, axis: number | null): NDArray {
  return alongOrFlat(a, axis, (v) => v.map((x, i) => [x, i] as const).sort((p, q) => nanLast(p[0], q[0]) || p[1] - q[1]).map((p) => p[1]));
}

// ───────────────────────────── formes ─────────────────────────────
export function reshape(a: NDArray, shape: number[]): NDArray {
  const infer = shape.indexOf(-1), known = sizeOf(shape.filter((n) => n !== -1));
  let target = shape;
  if (infer >= 0) {
    if (known === 0 || a.data.length % known !== 0) fail(`Impossible de remodeler ${a.data.length} valeurs en (${shape.join(", ")}).`);
    target = shape.map((n) => (n === -1 ? a.data.length / known : n));
  }
  if (sizeOf(target) !== a.data.length) fail(`Impossible de remodeler ${a.data.length} valeurs en (${shape.join(", ")}).`);
  return make(target, a.data);
}
export function transpose(a: NDArray, axes?: number[]): NDArray {
  const nd = a.shape.length;
  const perm = axes ?? Array.from({ length: nd }, (_, i) => nd - 1 - i);
  if (perm.length !== nd || new Set(perm.map((p) => normAxis(p, nd))).size !== nd) fail(`Permutation d'axes invalide : donnez chacun des ${nd} axes une fois (ex. « 1, 0 »).`);
  const p = perm.map((x) => normAxis(x, nd)), shape = p.map((i) => a.shape[i]), st = stridesOf(a.shape), size = a.data.length;
  const out = new Array<number>(size), idx = new Array<number>(nd).fill(0);
  for (let k = 0; k < size; k++) {
    let src = 0; for (let d = 0; d < nd; d++) src += idx[d] * st[p[d]];
    out[k] = a.data[src];
    for (let d = nd - 1; d >= 0; d--) { if (++idx[d] < shape[d]) break; idx[d] = 0; }
  }
  return make(shape, out);
}
export function swapaxes(a: NDArray, a1: number, a2: number): NDArray {
  const nd = a.shape.length, p = Array.from({ length: nd }, (_, i) => i), i = normAxis(a1, nd), j = normAxis(a2, nd);
  [p[i], p[j]] = [p[j], p[i]]; return transpose(a, p);
}
export function expandDims(a: NDArray, axis: number): NDArray {
  const nd = a.shape.length + 1, k = normAxis(axis, nd), shape = [...a.shape]; shape.splice(k, 0, 1); return make(shape, a.data);
}
export function squeeze(a: NDArray, axis: number | null): NDArray {
  if (axis === null) return make(a.shape.filter((n) => n !== 1), a.data);
  const k = normAxis(axis, a.shape.length);
  if (a.shape[k] !== 1) fail(`L'axe ${axis} a une taille ${a.shape[k]} : seul un axe de taille 1 peut être supprimé.`);
  return make(a.shape.filter((_, i) => i !== k), a.data);
}
export function concatenate(list: NDArray[], axis: number | null): NDArray {
  if (!list.length) return fail("Aucun tableau à assembler.");
  if (axis === null) return vector(list.flatMap((x) => x.data));
  if (list.some((x) => x.shape.length === 0)) fail("Les scalaires ne peuvent pas être assemblés : donnez-leur au moins une dimension.");
  const nd = list[0].shape.length;
  if (list.some((x) => x.shape.length !== nd)) fail("Les tableaux assemblés doivent avoir le même nombre de dimensions.");
  const k = normAxis(axis, nd);
  for (const x of list) if (x.shape.some((n, i) => i !== k && n !== list[0].shape[i])) fail(`Dimensions incompatibles pour assembler (${list[0].shape.join(", ")}) et (${x.shape.join(", ")}) sur l'axe ${axis}.`);
  const outer = sizeOf(list[0].shape.slice(0, k)), inner = sizeOf(list[0].shape.slice(k + 1));
  const total = list.reduce((s, x) => s + x.shape[k], 0), out: number[] = [];
  for (let o = 0; o < outer; o++) for (const x of list) { const len = x.shape[k] * inner; out.push(...x.data.slice(o * len, (o + 1) * len)); }
  return make(list[0].shape.map((n, i) => (i === k ? total : n)), out);
}
export function stack(list: NDArray[], axis: number): NDArray {
  if (!list.length) return fail("Aucun tableau à empiler.");
  if (list.some((x) => x.shape.length !== list[0].shape.length || x.shape.some((n, i) => n !== list[0].shape[i]))) fail("Tous les tableaux empilés doivent avoir la même forme.");
  return concatenate(list.map((x) => expandDims(x, axis)), axis);
}
export const atLeast2d = (a: NDArray): NDArray => (a.shape.length === 0 ? make([1, 1], a.data) : a.shape.length === 1 ? make([1, a.shape[0]], a.data) : a);
export const vstack = (list: NDArray[]): NDArray => concatenate(list.map(atLeast2d), 0);
export const hstack = (list: NDArray[]): NDArray => {
  const l = list.map((x) => (x.shape.length === 0 ? vector(x.data) : x));
  return concatenate(l, l[0].shape.length === 1 ? 0 : 1);
};
export function flip(a: NDArray, axis: number | null): NDArray {
  const axes = axis === null ? a.shape.map((_, i) => i) : [normAxis(axis, a.shape.length)];
  let r = a;
  for (const k of axes) r = alongAxis(r, k, (v) => [...v].reverse());
  return r;
}
export function roll(a: NDArray, shift: number, axis: number | null): NDArray {
  if (!Number.isInteger(shift)) fail("Le décalage doit être un entier.");
  const rot = (v: number[]): number[] => { const n = v.length; if (!n) return v; const s = ((shift % n) + n) % n; return [...v.slice(n - s), ...v.slice(0, n - s)]; };
  return axis === null ? make(a.shape, rot(a.data)) : alongAxis(a, axis, rot);
}
export function repeat(a: NDArray, reps: number | number[], axis: number | null): NDArray {
  const src = axis === null ? flat(a) : a, k = axis === null ? 0 : normAxis(axis, src.shape.length);
  if (src.shape.length === 0) fail("repeat : donnez un tableau avec au moins une dimension.");
  const n = src.shape[k], counts = Array.isArray(reps) ? reps : new Array<number>(n).fill(reps);
  if (counts.length === 1 && n !== 1) counts.splice(0, 1, ...new Array<number>(n).fill(counts[0]));
  if (counts.length !== n) fail(`repeat : ${counts.length} répétitions données pour ${n} éléments.`);
  if (counts.some((c) => !Number.isInteger(c) || c < 0)) fail("Les répétitions sont des entiers positifs ou nuls.");
  const idx: number[] = []; counts.forEach((c, i) => { for (let t = 0; t < c; t++) idx.push(i); });
  return takeAxis(src, idx, k);
}
export function tile(a: NDArray, reps: number[]): NDArray {
  if (reps.some((r) => !Number.isInteger(r) || r < 0)) fail("Les répétitions sont des entiers positifs ou nuls.");
  const nd = Math.max(a.shape.length, reps.length), r = [...new Array<number>(nd - reps.length).fill(1), ...reps];
  const s = [...new Array<number>(nd - a.shape.length).fill(1), ...a.shape], shape = s.map((n, i) => n * r[i]), size = sizeOf(shape);
  if (size > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  const st = stridesOf(s), out = new Array<number>(size), idx = new Array<number>(nd).fill(0);
  for (let k = 0; k < size; k++) {
    let src = 0; for (let d = 0; d < nd; d++) src += (idx[d] % s[d]) * st[d];
    out[k] = a.data[src];
    for (let d = nd - 1; d >= 0; d--) { if (++idx[d] < shape[d]) break; idx[d] = 0; }
  }
  return make(shape, out);
}
export function tri(a: NDArray, k: number, lower: boolean): NDArray {
  if (a.shape.length < 2) fail("tril/triu demandent un tableau d'au moins 2 dimensions.");
  const [r, c] = a.shape.slice(-2), batch = a.data.length / (r * c || 1), out = [...a.data];
  for (let b = 0; b < batch; b++) for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) if (lower ? j - i > k : j - i < k) out[b * r * c + i * c + j] = 0;
  return make(a.shape, out);
}

// ───────────────────────────── indexation ─────────────────────────────
const wrapIndex = (i: number, n: number, what: string): number => {
  if (!Number.isInteger(i)) fail(`${what} : indice entier attendu.`);
  const k = i < 0 ? i + n : i;
  return k < 0 || k >= n ? fail(`${what} : l'indice ${i} est hors limites (taille ${n}).`) : k;
};
export function takeAxis(a: NDArray, indices: number[], axis: number): NDArray {
  const k = normAxis(axis, a.shape.length), { outer, n, inner } = splitAxis(a.shape, k), idx = indices.map((i) => wrapIndex(i, n, "take")), out: number[] = [];
  for (let o = 0; o < outer; o++) for (const j of idx) out.push(...a.data.slice((o * n + j) * inner, (o * n + j + 1) * inner));
  return make(a.shape.map((d, i) => (i === k ? idx.length : d)), out);
}
export function take(a: NDArray, indices: NDArray, axis: number | null): NDArray {
  const src = axis === null ? flat(a) : a, k = axis === null ? 0 : axis;
  if (src.shape.length === 0) fail("take : donnez un tableau avec au moins une dimension.");
  const r = takeAxis(src, indices.data, k);
  if (indices.shape.length === 1) return r;
  const kk = normAxis(k, src.shape.length);
  return make([...src.shape.slice(0, kk), ...indices.shape, ...src.shape.slice(kk + 1)], r.data);
}
interface SliceDim { kind: "int" | "slice" | "new"; idx: number[]; }
/** Lit une expression d'indexation NumPy « 1:3, ::2, -1, ..., newaxis » et la résout sur la forme donnée. */
export function resolveIndex(spec: string, shape: readonly number[]): SliceDim[] {
  const parts = spec.split(",").map((p) => p.trim());
  if (parts.length === 1 && parts[0] === "") fail("Expression d'indexation vide : écrivez par exemple « 0:2, ::2 ».");
  const ell = parts.indexOf("..."), real = parts.filter((p) => p !== "..." && !/^(newaxis|none)$/i.test(p)).length;
  if (parts.filter((p) => p === "...").length > 1) fail("Un seul « ... » est permis.");
  if (real > shape.length) fail(`Trop d'indices : ${real} pour un tableau à ${shape.length} dimension(s).`);
  const expanded: string[] = [];
  parts.forEach((p, i) => { if (p === "...") expanded.push(...new Array<string>(shape.length - real).fill(":")); else expanded.push(p); void i; });
  if (ell < 0) while (expanded.filter((p) => !/^(newaxis|none)$/i.test(p)).length < shape.length) expanded.push(":");
  const dims: SliceDim[] = []; let d = 0;
  for (const p of expanded) {
    if (/^(newaxis|none)$/i.test(p)) { dims.push({ kind: "new", idx: [0] }); continue; }
    const n = shape[d++];
    if (/^[+-]?\d+$/.test(p)) { dims.push({ kind: "int", idx: [wrapIndex(Number(p), n, "Indice")] }); continue; }
    const m = /^([+-]?\d*)\s*:\s*([+-]?\d*)\s*(?::\s*([+-]?\d*))?$/.exec(p);
    if (!m) return fail(`Indice invalide « ${p} » : écrivez i, début:fin, début:fin:pas, « ... » ou newaxis.`);
    const step = m[3] ? Number(m[3]) : 1;
    if (step === 0) fail("Le pas d'une tranche ne peut pas être 0.");
    const clamp = (s: string, def: number): number => {
      if (s === "") return def;
      let v = Number(s); if (v < 0) v += n;
      return step > 0 ? Math.min(Math.max(v, 0), n) : Math.min(Math.max(v, -1), n - 1);
    };
    const start = clamp(m[1], step > 0 ? 0 : n - 1), stop = clamp(m[2], step > 0 ? n : -1), idx: number[] = [];
    if (step > 0) for (let i = start; i < stop; i += step) idx.push(i); else for (let i = start; i > stop; i += step) idx.push(i);
    dims.push({ kind: "slice", idx });
  }
  return dims;
}
export function sliceArray(a: NDArray, spec: string): NDArray {
  if (a.shape.length === 0) fail("Un scalaire ne s'indexe pas.");
  const dims = resolveIndex(spec, a.shape), st = stridesOf(a.shape), real = dims.filter((x) => x.kind !== "new"), out: number[] = [];
  const counts = real.map((x) => x.idx.length), total = sizeOf(counts), cnt = new Array<number>(real.length).fill(0);
  for (let k = 0; k < total; k++) {
    let src = 0; real.forEach((x, d) => { src += x.idx[cnt[d]] * st[d]; }); out.push(a.data[src]);
    for (let d = real.length - 1; d >= 0; d--) { if (++cnt[d] < counts[d]) break; cnt[d] = 0; }
  }
  return make(dims.filter((x) => x.kind !== "int").map((x) => (x.kind === "new" ? 1 : x.idx.length)), out);
}
/** a[spec] = valeur (la valeur est diffusée sur la région désignée). */
export function assignSlice(a: NDArray, spec: string, value: NDArray): NDArray {
  if (a.shape.length === 0) fail("Un scalaire ne s'indexe pas.");
  const dims = resolveIndex(spec, a.shape).filter((x) => x.kind !== "new"), st = stridesOf(a.shape);
  const region = dims.filter((x) => x.kind === "slice").map((x) => x.idx.length);
  const bs = broadcastShape(value.shape, region);
  if (bs.length !== region.length || bs.some((n, i) => n !== region[i])) fail(`La valeur de forme (${value.shape.join(", ")}) ne rentre pas dans la région (${region.join(", ")}).`);
  const regionData = expandTo(value, region), out = [...a.data], counts = dims.map((x) => x.idx.length), total = sizeOf(counts), cnt = new Array<number>(dims.length).fill(0);
  for (let k = 0; k < total; k++) {
    let dst = 0; dims.forEach((x, d) => { dst += x.idx[cnt[d]] * st[d]; });
    out[dst] = regionData[k];
    for (let d = dims.length - 1; d >= 0; d--) { if (++cnt[d] < counts[d]) break; cnt[d] = 0; }
  }
  return make(a.shape, out);
}
export function item(a: NDArray, indices: number[]): number {
  if (indices.length !== a.shape.length) fail(`item attend ${a.shape.length} indice(s) pour ce tableau (reçu ${indices.length}).`);
  const st = stridesOf(a.shape); let pos = 0; indices.forEach((i, d) => { pos += wrapIndex(i, a.shape[d], "item") * st[d]; }); return a.data[pos];
}
export function maskSelect(a: NDArray, mask: NDArray): NDArray {
  if (mask.shape.length === a.shape.length && mask.shape.every((n, i) => n === a.shape[i])) return vector(a.data.filter((_, i) => mask.data[i] !== 0));
  if (mask.shape.length === 1 && a.shape.length > 1 && mask.shape[0] === a.shape[0]) return takeAxis(a, mask.data.map((m, i) => (m !== 0 ? i : -1)).filter((i) => i >= 0), 0);
  return fail(`Le masque de forme (${mask.shape.join(", ")}) ne correspond pas au tableau de forme (${a.shape.join(", ")}).`);
}
export function argwhere(a: NDArray): NDArray {
  const nd = Math.max(a.shape.length, 1), st = stridesOf(a.shape), rows: number[] = [];
  a.data.forEach((x, k) => { if (x !== 0) { let rest = k; for (let d = 0; d < a.shape.length; d++) { rows.push(Math.floor(rest / st[d])); rest %= st[d]; } if (!a.shape.length) rows.push(0); } });
  return make([rows.length / nd, nd], rows);
}

// ───────────────────────────── création ─────────────────────────────
export const filled = (shape: number[], value: number): NDArray => make(shape, new Array<number>(sizeOf(shape)).fill(value));
export function eye(n: number, m: number, k: number): NDArray {
  if (!Number.isInteger(n) || !Number.isInteger(m) || !Number.isInteger(k) || n < 0 || m < 0) fail("eye : n, m et k doivent être des entiers (n et m positifs).");
  const out = new Array<number>(n * m).fill(0); for (let i = 0; i < n; i++) { const j = i + k; if (j >= 0 && j < m) out[i * m + j] = 1; }
  return make([n, m], out);
}
export function arange(start: number, stop: number, step: number): NDArray {
  if (step === 0 || !Number.isFinite(step) || !Number.isFinite(start) || !Number.isFinite(stop)) fail("arange : début, fin et pas doivent être finis, et le pas non nul.");
  const n = Math.max(0, Math.ceil((stop - start) / step));
  if (n > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  return vector(Array.from({ length: n }, (_, i) => start + i * step));
}
export function linspace(start: number, stop: number, num: number, endpoint: boolean): NDArray {
  if (!Number.isInteger(num) || num < 0) fail("linspace : le nombre de points est un entier positif ou nul.");
  if (num > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  const div = endpoint ? num - 1 : num, step = div > 0 ? (stop - start) / div : 0;
  const out = Array.from({ length: num }, (_, i) => (div > 0 ? i * step + start : start));
  if (endpoint && num > 1) out[num - 1] = stop;
  return vector(out);
}
export function diag(a: NDArray, k: number): NDArray {
  if (!Number.isInteger(k)) fail("diag : k doit être un entier.");
  if (a.shape.length === 1) {
    const n = a.shape[0] + Math.abs(k), out = new Array<number>(n * n).fill(0);
    a.data.forEach((x, i) => { out[(k >= 0 ? i : i - k) * n + (k >= 0 ? i + k : i)] = x; });
    return make([n, n], out);
  }
  if (a.shape.length === 2) {
    const [r, c] = a.shape, out: number[] = [];
    for (let i = 0; i < r; i++) { const j = i + k; if (j >= 0 && j < c) out.push(a.data[i * c + j]); }
    return vector(out);
  }
  return fail("diag attend un vecteur ou une matrice.");
}

// ───────────────────────────── ensembles, comptage, histogrammes ─────────────────────────────
export const uniqueValues = (a: NDArray): NDArray => {
  const s = [...dropNaN(a.data)].sort((x, y) => x - y), out: number[] = [];
  for (const x of s) if (!out.length || out[out.length - 1] !== x) out.push(x);
  if (a.data.some(Number.isNaN)) out.push(NaN);
  return vector(out);
};
export function uniqueCounts(a: NDArray): { values: NDArray; counts: NDArray } {
  const s = [...dropNaN(a.data)].sort((x, y) => x - y), values: number[] = [], counts: number[] = [];
  for (const x of s) { if (values.length && values[values.length - 1] === x) counts[counts.length - 1]++; else { values.push(x); counts.push(1); } }
  const nan = a.data.filter(Number.isNaN).length; if (nan) { values.push(NaN); counts.push(nan); }
  return { values: vector(values), counts: vector(counts) };
}
export function isin(a: NDArray, set: NDArray): NDArray {
  const s = new Set(set.data); return mapArray(a, (x) => (s.has(x) ? 1 : 0));
}
export const union1d = (a: NDArray, b: NDArray): NDArray => uniqueValues(vector([...a.data, ...b.data]));
export function intersect1d(a: NDArray, b: NDArray): NDArray {
  const s = new Set(b.data); return uniqueValues(vector(uniqueValues(a).data.filter((x) => s.has(x))));
}
export function setdiff1d(a: NDArray, b: NDArray): NDArray {
  const s = new Set(b.data); return uniqueValues(vector(a.data.filter((x) => !s.has(x))));
}
export function searchsorted(sorted: NDArray, values: NDArray, right: boolean): NDArray {
  if (sorted.shape.length !== 1) fail("searchsorted attend un tableau trié à une dimension.");
  const v = sorted.data;
  return mapArray(values, (x) => { let lo = 0, hi = v.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (right ? v[mid] <= x : v[mid] < x) lo = mid + 1; else hi = mid; } return lo; });
}
export function bincount(a: NDArray, minlength: number): NDArray {
  if (a.shape.length !== 1) fail("bincount attend un tableau à une dimension.");
  if (a.data.some((x) => !Number.isInteger(x) || x < 0)) fail("bincount attend des entiers positifs ou nuls.");
  const n = Math.max(minlength, a.data.length ? Math.max(...a.data) + 1 : 0);
  if (n > MAX_SIZE) fail(`Tableau trop grand (au plus ${MAX_SIZE} valeurs).`);
  const out = new Array<number>(n).fill(0); for (const x of a.data) out[x]++; return vector(out);
}
export function histogram(a: NDArray, bins: number, lo?: number, hi?: number): { counts: NDArray; edges: NDArray } {
  if (!Number.isInteger(bins) || bins < 1 || bins > MAX_SIZE) fail("histogram : le nombre de classes est un entier positif.");
  const v = dropNaN(a.data);
  if (v.some((x) => !Number.isFinite(x))) fail("histogram : les valeurs infinies ne sont pas acceptées.");
  let min = lo ?? (v.length ? Math.min(...v) : 0), max = hi ?? (v.length ? Math.max(...v) : 1);
  if (min > max) fail("histogram : min doit être inférieur ou égal à max.");
  if (min === max) { min -= 0.5; max += 0.5; }
  const edges = linspace(min, max, bins + 1, true).data, counts = new Array<number>(bins).fill(0);
  for (const x of v) {
    if (x < min || x > max) continue;
    let k = Math.floor(((x - min) / (max - min)) * bins); if (k === bins) k--;
    if (x < edges[k]) k--; else if (k + 1 < bins && x >= edges[k + 1]) k++;
    counts[k]++;
  }
  return { counts: vector(counts), edges: vector(edges) };
}

// ───────────────────────────── analyse numérique 1-D ─────────────────────────────
export function polyval(p: NDArray, x: NDArray): NDArray {
  if (p.shape.length !== 1) fail("polyval : les coefficients forment un vecteur (degré le plus haut en premier).");
  return mapArray(x, (t) => { let r = 0; for (const c of p.data) r = r * t + c; return r; });
}
export function interp(x: NDArray, xp: NDArray, fp: NDArray): NDArray {
  if (xp.shape.length !== 1 || fp.shape.length !== 1 || xp.data.length !== fp.data.length || !xp.data.length) fail("interp : xp et fp sont deux vecteurs de même longueur non nulle.");
  for (let i = 1; i < xp.data.length; i++) if (!(xp.data[i] > xp.data[i - 1])) fail("interp : xp doit être strictement croissant.");
  const n = xp.data.length;
  return mapArray(x, (t) => {
    if (Number.isNaN(t)) return NaN;
    if (t <= xp.data[0]) return fp.data[0];
    if (t >= xp.data[n - 1]) return fp.data[n - 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xp.data[mid] <= t) lo = mid; else hi = mid; }
    return fp.data[lo] + ((fp.data[lo + 1] - fp.data[lo]) * (t - xp.data[lo])) / (xp.data[lo + 1] - xp.data[lo]);
  });
}
export function trapezoid(y: NDArray, x?: NDArray, dx = 1): NDArray {
  if (y.shape.length === 0) fail("trapezoid attend au moins un vecteur.");
  if (x && (x.shape.length !== 1 || x.data.length !== y.shape[y.shape.length - 1])) fail("trapezoid : x doit être un vecteur de la longueur de y.");
  return reduce(y, y.shape.length - 1, (v) => { let s = 0; for (let i = 1; i < v.length; i++) s += ((v[i] + v[i - 1]) / 2) * (x ? x.data[i] - x.data[i - 1] : dx); return s; });
}
export function gradient(f: NDArray, h: number): NDArray {
  if (f.shape.length !== 1 || f.data.length < 2) fail("gradient attend un vecteur d'au moins 2 valeurs.");
  if (!(h > 0)) fail("gradient : le pas doit être positif.");
  const v = f.data, n = v.length;
  return vector(v.map((_, i) => (i === 0 ? (v[1] - v[0]) / h : i === n - 1 ? (v[n - 1] - v[n - 2]) / h : (v[i + 1] - v[i - 1]) / (2 * h))));
}
export function convolve(a: NDArray, v: NDArray, mode: string): NDArray {
  if (a.shape.length !== 1 || v.shape.length !== 1 || !a.data.length || !v.data.length) fail("convolve attend deux vecteurs non vides.");
  const n = a.data.length, m = v.data.length, full = new Array<number>(n + m - 1).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) full[i + j] += a.data[i] * v.data[j];
  if (mode === "full") return vector(full);
  if (mode === "same") { const len = Math.max(n, m), start = Math.floor((Math.min(n, m) - 1) / 2); return vector(full.slice(start, start + len)); }
  if (mode === "valid") { const len = Math.max(n, m) - Math.min(n, m) + 1; return vector(full.slice(Math.min(n, m) - 1, Math.min(n, m) - 1 + len)); }
  return fail("convolve : mode attendu « full », « same » ou « valid ».");
}
