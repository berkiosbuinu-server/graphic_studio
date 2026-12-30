// numLib v1.0.0 — algèbre linéaire (numpy.linalg), produits (dot, matmul, kron…), polynômes et covariance.
// Module pur, double précision, matrices réelles à 2 dimensions (sauf matmul et dot, qui diffusent les dimensions de tête).
// Les valeurs qui ne sont que du bruit de calcul devant la plus grande valeur (écart relatif < 1e-12) sont écrites 0 par `clean`.
import { EPS, NumDomainError, alongAxis, binary, broadcastShape, expandTo, make, matrix, normAxis, reduce, scalar, sizeOf, stat, vector, type NDArray } from "./numlib-engine.ts";

const fail = (message: string): never => { throw new NumDomainError(message); };

/** Écrit 0 à la place des valeurs qui ne sont que du bruit de calcul devant la plus grande valeur du tableau. */
export function clean(a: NDArray): NDArray {
  const big = a.data.reduce((m, x) => (Number.isFinite(x) ? Math.max(m, Math.abs(x)) : m), 0);
  return { shape: a.shape, data: a.data.map((x) => (Math.abs(x) < big * 1e-12 ? 0 : x)) };
}

type Rows = number[][];
const dims2 = (a: NDArray, what: string): [number, number] => (a.shape.length === 2 ? [a.shape[0], a.shape[1]] : fail(`${what} attend une matrice à 2 dimensions (reçu ${a.shape.length}).`));
const toRows = (a: NDArray): Rows => { const [r, c] = a.shape; return Array.from({ length: r }, (_, i) => a.data.slice(i * c, (i + 1) * c)); };
const fromRows = (rows: Rows, cols: number): NDArray => matrix(rows.length, rows.length ? rows[0].length : cols, rows.flat());
const identityRows = (n: number): Rows => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
const finiteOnly = (a: NDArray, what: string): void => { if (a.data.some((x) => !Number.isFinite(x))) fail(`${what} : les valeurs nan et inf ne sont pas acceptées.`); };
const squareOf = (a: NDArray, what: string): number => { const [r, c] = dims2(a, what); if (r !== c) fail(`${what} demande une matrice carrée (reçu ${r}×${c}).`); finiteOnly(a, what); return r; };

// ───────────────────────────── produits ─────────────────────────────
export function dot(a: NDArray, b: NDArray): NDArray {
  if (a.shape.length === 0 || b.shape.length === 0) return binary(a, b, (x, y) => x * y);
  const K = a.shape[a.shape.length - 1], kb = b.shape.length === 1 ? b.shape[0] : b.shape[b.shape.length - 2];
  if (K !== kb) fail(`dot : dimensions incompatibles (${a.shape.join(", ")}) et (${b.shape.join(", ")}).`);
  const A = sizeOf(a.shape.slice(0, -1)), N = b.shape.length === 1 ? 1 : b.shape[b.shape.length - 1], Bb = b.shape.length <= 2 ? 1 : sizeOf(b.shape.slice(0, -2));
  const out = new Array<number>(A * Bb * N).fill(0);
  for (let i = 0; i < A; i++) for (let ib = 0; ib < Bb; ib++) for (let j = 0; j < N; j++) {
    let s = 0; for (let k = 0; k < K; k++) s += a.data[i * K + k] * b.data[(ib * K + k) * N + j]; out[(i * Bb + ib) * N + j] = s;
  }
  const shape = [...a.shape.slice(0, -1), ...(b.shape.length <= 2 ? [] : b.shape.slice(0, -2)), ...(b.shape.length === 1 ? [] : [N])];
  return make(shape, out);
}
export function matmul(a: NDArray, b: NDArray): NDArray {
  if (a.shape.length === 0 || b.shape.length === 0) return fail("matmul n'accepte pas les scalaires : utilisez multiply.");
  const aVec = a.shape.length === 1, bVec = b.shape.length === 1;
  const A = aVec ? make([1, a.shape[0]], a.data) : a, B = bVec ? make([b.shape[0], 1], b.data) : b;
  const m = A.shape[A.shape.length - 2], k = A.shape[A.shape.length - 1], k2 = B.shape[B.shape.length - 2], n = B.shape[B.shape.length - 1];
  if (k !== k2) fail(`matmul : dimensions incompatibles (${a.shape.join(", ")}) et (${b.shape.join(", ")}).`);
  const batch = broadcastShape(A.shape.slice(0, -2), B.shape.slice(0, -2)), nb = sizeOf(batch);
  const da = expandTo(A, [...batch, m, k]), db = expandTo(B, [...batch, k, n]), out = new Array<number>(nb * m * n).fill(0);
  for (let t = 0; t < nb; t++) for (let i = 0; i < m; i++) for (let p = 0; p < k; p++) {
    const x = da[(t * m + i) * k + p]; if (x === 0) continue;
    for (let j = 0; j < n; j++) out[(t * m + i) * n + j] += x * db[(t * k + p) * n + j];
  }
  return make([...batch, ...(aVec ? [] : [m]), ...(bVec ? [] : [n])], out);
}
export function inner(a: NDArray, b: NDArray): NDArray {
  if (a.shape.length === 0 || b.shape.length === 0) return binary(a, b, (x, y) => x * y);
  const K = a.shape[a.shape.length - 1];
  if (K !== b.shape[b.shape.length - 1]) fail(`inner : les derniers axes doivent avoir la même taille (${K} et ${b.shape[b.shape.length - 1]}).`);
  const A = a.data.length / (K || 1), B = b.data.length / (K || 1), out: number[] = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { let s = 0; for (let k = 0; k < K; k++) s += a.data[i * K + k] * b.data[j * K + k]; out.push(s); }
  return make([...a.shape.slice(0, -1), ...b.shape.slice(0, -1)], out);
}
export function outer(a: NDArray, b: NDArray): NDArray {
  const out: number[] = []; for (const x of a.data) for (const y of b.data) out.push(x * y); return matrix(a.data.length, b.data.length, out);
}
export function cross(a: NDArray, b: NDArray): NDArray {
  if (a.shape[a.shape.length - 1] !== 3 || b.shape[b.shape.length - 1] !== 3) fail("cross attend des vecteurs à 3 composantes (dernier axe de taille 3).");
  const batch = broadcastShape(a.shape.slice(0, -1), b.shape.slice(0, -1)), da = expandTo(a, [...batch, 3]), db = expandTo(b, [...batch, 3]), out: number[] = [];
  for (let t = 0; t < sizeOf(batch); t++) {
    const [x1, y1, z1] = da.slice(t * 3, t * 3 + 3), [x2, y2, z2] = db.slice(t * 3, t * 3 + 3);
    out.push(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2);
  }
  return make([...batch, 3], out);
}
export function kron(a: NDArray, b: NDArray): NDArray {
  if (a.shape.length > 2 || b.shape.length > 2) fail("kron accepte des vecteurs et des matrices (2 dimensions au plus).");
  const as = a.shape.length === 2, bs = b.shape.length === 2, one = !as && !bs;
  const [ar, ac] = as ? [a.shape[0], a.shape[1]] : [1, a.data.length], [br, bc] = bs ? [b.shape[0], b.shape[1]] : [1, b.data.length], out = new Array<number>(ar * br * ac * bc);
  for (let i = 0; i < ar; i++) for (let j = 0; j < ac; j++) for (let k = 0; k < br; k++) for (let l = 0; l < bc; l++) out[(i * br + k) * (ac * bc) + j * bc + l] = a.data[i * ac + j] * b.data[k * bc + l];
  return one ? vector(out) : matrix(ar * br, ac * bc, out);
}
export function trace(a: NDArray, offset: number): NDArray {
  const [r, c] = dims2(a, "trace"); let s = 0;
  for (let i = 0; i < r; i++) { const j = i + offset; if (j >= 0 && j < c) s += a.data[i * c + j]; }
  return scalar(s);
}

// ───────────────────────────── systèmes linéaires ─────────────────────────────
interface LU { lu: Rows; piv: number[]; sign: number; singular: boolean; }
function luDecompose(rows: Rows): LU {
  const n = rows.length, lu = rows.map((r) => [...r]), piv = Array.from({ length: n }, (_, i) => i);
  let sign = 1, singular = false;
  for (let k = 0; k < n; k++) {
    let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(lu[i][k]) > Math.abs(lu[p][k])) p = i;
    if (lu[p][k] === 0) { singular = true; continue; }
    if (p !== k) { [lu[p], lu[k]] = [lu[k], lu[p]]; [piv[p], piv[k]] = [piv[k], piv[p]]; sign = -sign; }
    for (let i = k + 1; i < n; i++) { lu[i][k] /= lu[k][k]; const f = lu[i][k]; if (f !== 0) for (let j = k + 1; j < n; j++) lu[i][j] -= f * lu[k][j]; }
  }
  return { lu, piv, sign, singular };
}
export function det(a: NDArray): NDArray {
  const n = squareOf(a, "det"); if (n === 0) return scalar(1);
  const f = luDecompose(toRows(a)); if (f.singular) return scalar(0);
  let d = f.sign; for (let i = 0; i < n; i++) d *= f.lu[i][i]; return scalar(d);
}
function solveRows(A: Rows, B: Rows, k: number): Rows {
  const n = A.length, f = luDecompose(A);
  if (f.singular) fail("Matrice singulière : le système n'a pas de solution unique.");
  const X = f.piv.map((p) => [...B[p]]);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const l = f.lu[i][j]; if (l !== 0) for (let c = 0; c < k; c++) X[i][c] -= l * X[j][c]; }
  for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) { const u = f.lu[i][j]; if (u !== 0) for (let c = 0; c < k; c++) X[i][c] -= u * X[j][c]; } for (let c = 0; c < k; c++) X[i][c] /= f.lu[i][i]; }
  return X;
}
export function solve(a: NDArray, b: NDArray): NDArray {
  const n = squareOf(a, "solve");
  if (b.shape.length === 1) {
    if (b.shape[0] !== n) fail(`solve : A est ${n}×${n} mais b a ${b.shape[0]} valeurs.`);
    return clean(vector(solveRows(toRows(a), b.data.map((x) => [x]), 1).map((r) => r[0])));
  }
  const [br, bc] = dims2(b, "solve"); if (br !== n) fail(`solve : A est ${n}×${n} mais b a ${br} lignes.`);
  return clean(fromRows(solveRows(toRows(a), toRows(b), bc), bc));
}
export function inv(a: NDArray): NDArray {
  const n = squareOf(a, "inv"); if (n === 0) return a;
  return clean(fromRows(solveRows(toRows(a), identityRows(n), n), n));
}
export function matrixPower(a: NDArray, p: number): NDArray {
  const n = squareOf(a, "matrix_power");
  if (!Number.isInteger(p) || Math.abs(p) > 1024) fail("matrix_power : l'exposant est un entier compris entre -1024 et 1024.");
  let base = p < 0 ? inv(a) : a, e = Math.abs(p), result = matrix(n, n, identityRows(n).flat());
  while (e > 0) { if (e & 1) result = matmul(result, base); e >>= 1; if (e) base = matmul(base, base); }
  return clean(result);
}

// ───────────────────────────── décompositions ─────────────────────────────
export function cholesky(a: NDArray): NDArray {
  const n = squareOf(a, "cholesky"), A = toRows(a), L: Rows = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (!(s > 0)) fail("cholesky : la matrice n'est pas définie positive."); L[i][j] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  return clean(fromRows(L, n));
}
/** Décomposition QR (réflexions de Householder, mode « réduit », mêmes signes que LAPACK). */
export function qr(a: NDArray): { q: NDArray; r: NDArray } {
  const [m, n] = dims2(a, "qr"); finiteOnly(a, "qr");
  const k = Math.min(m, n), R = toRows(a), vs: number[][] = [], taus: number[] = [];
  for (let j = 0; j < k; j++) {
    const alpha = R[j][j]; let xnorm = 0; for (let i = j + 1; i < m; i++) xnorm += R[i][j] * R[i][j]; xnorm = Math.sqrt(xnorm);
    if (xnorm === 0) { vs.push([]); taus.push(0); continue; }
    const beta = (alpha >= 0 ? -1 : 1) * Math.hypot(alpha, xnorm), tau = (beta - alpha) / beta, v = [1];
    for (let i = j + 1; i < m; i++) v.push(R[i][j] / (alpha - beta));
    for (let c = j; c < n; c++) { let s = 0; for (let i = j; i < m; i++) s += v[i - j] * R[i][c]; s *= tau; for (let i = j; i < m; i++) R[i][c] -= s * v[i - j]; }
    R[j][j] = beta; for (let i = j + 1; i < m; i++) R[i][j] = 0;
    vs.push(v); taus.push(tau);
  }
  const Q: Rows = Array.from({ length: m }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
  for (let j = k - 1; j >= 0; j--) {
    if (taus[j] === 0) continue;
    for (let c = 0; c < k; c++) { let s = 0; for (let i = j; i < m; i++) s += vs[j][i - j] * Q[i][c]; s *= taus[j]; for (let i = j; i < m; i++) Q[i][c] -= s * vs[j][i - j]; }
  }
  return { q: clean(fromRows(Q, k)), r: clean(fromRows(R.slice(0, k), n)) };
}
/** Valeurs et vecteurs propres d'une matrice symétrique (rotations de Jacobi) ; seul le triangle inférieur est lu, comme numpy.linalg.eigh. */
export function eigh(a: NDArray): { values: NDArray; vectors: NDArray } {
  const n = squareOf(a, "eigh"), A = toRows(a), V = identityRows(n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) A[i][j] = A[j][i];
  const total = A.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off <= total * 1e-32 || off === 0) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (A[p][q] === 0) continue;
      const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let r = 0; r < n; r++) { const x = A[r][p], y = A[r][q]; A[r][p] = c * x - s * y; A[r][q] = s * x + c * y; }
      for (let r = 0; r < n; r++) { const x = A[p][r], y = A[q][r]; A[p][r] = c * x - s * y; A[q][r] = s * x + c * y; }
      for (let r = 0; r < n; r++) { const x = V[r][p], y = V[r][q]; V[r][p] = c * x - s * y; V[r][q] = s * x + c * y; }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => A[i][i] - A[j][j]);
  return { values: clean(vector(order.map((i) => A[i][i]))), vectors: clean(fromRows(V.map((row) => order.map((j) => row[j])), n)) };
}
/** Décomposition en valeurs singulières « réduite » A = U·diag(S)·Vt (Jacobi unilatéral) : U m×k, S de taille k, Vt k×n, k = min(m, n). */
export function svd(a: NDArray): { u: NDArray; s: NDArray; vt: NDArray } {
  const [m0, n0] = dims2(a, "svd"); finiteOnly(a, "svd");
  if (m0 < n0) { const t = svd(make([n0, m0], transposeData(a.data, m0, n0))); return { u: transposeNd(t.vt), s: t.s, vt: transposeNd(t.u) }; }
  const m = m0, n = n0, U = toRows(a), V = identityRows(n);
  for (let sweep = 0; sweep < 60; sweep++) {
    let rotated = false;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      let al = 0, be = 0, ga = 0; for (let i = 0; i < m; i++) { al += U[i][p] * U[i][p]; be += U[i][q] * U[i][q]; ga += U[i][p] * U[i][q]; }
      if (ga === 0 || Math.abs(ga) <= 1e-15 * Math.sqrt(al * be)) continue;
      rotated = true;
      const zeta = (be - al) / (2 * ga), t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta)), c = 1 / Math.sqrt(1 + t * t), s = c * t;
      for (let i = 0; i < m; i++) { const x = U[i][p], y = U[i][q]; U[i][p] = c * x - s * y; U[i][q] = s * x + c * y; }
      for (let i = 0; i < n; i++) { const x = V[i][p], y = V[i][q]; V[i][p] = c * x - s * y; V[i][q] = s * x + c * y; }
    }
    if (!rotated) break;
  }
  const sv = Array.from({ length: n }, (_, j) => Math.sqrt(U.reduce((s, r) => s + r[j] * r[j], 0)));
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => sv[j] - sv[i]), smax = Math.max(0, ...sv);
  const cols: number[][] = order.map((j) => (sv[j] > smax * 1e-14 && sv[j] > 0 ? U.map((r) => r[j] / sv[j]) : []));
  cols.forEach((col, idx) => { if (!col.length) cols[idx] = completeBasis(cols.filter((c) => c.length), m); });
  const S = order.map((j) => (sv[j] > smax * 1e-14 ? sv[j] : sv[j]));
  return {
    u: clean(matrix(m, n, Array.from({ length: m * n }, (_, k) => cols[k % n][Math.floor(k / n)]))),
    s: vector(S),
    vt: clean(matrix(n, n, Array.from({ length: n * n }, (_, k) => V[k % n][order[Math.floor(k / n)]]))),
  };
}
const transposeData = (data: number[], r: number, c: number): number[] => { const out = new Array<number>(r * c); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j * r + i] = data[i * c + j]; return out; };
const transposeNd = (a: NDArray): NDArray => make([a.shape[1], a.shape[0]], transposeData(a.data, a.shape[0], a.shape[1]));
function completeBasis(existing: number[][], m: number): number[] {
  for (let e = 0; e < m; e++) {
    const v = new Array<number>(m).fill(0); v[e] = 1;
    for (let pass = 0; pass < 2; pass++) for (const u of existing) { const d = u.reduce((s, x, i) => s + x * v[i], 0); for (let i = 0; i < m; i++) v[i] -= d * u[i]; }
    const nv = Math.sqrt(v.reduce((s, x) => s + x * x, 0)); if (nv > 1e-8) { const w = v.map((x) => x / nv); existing.push(w); return w; }
  }
  return new Array<number>(m).fill(0);
}
export function matrixRank(a: NDArray): number {
  if (a.shape.length < 2) return a.data.some((x) => x !== 0) ? 1 : 0;
  const [m, n] = dims2(a, "matrix_rank"), s = svd(a).s.data; const tol = (s.length ? Math.max(...s) : 0) * Math.max(m, n) * EPS;
  return s.filter((x) => x > tol).length;
}
export function pinv(a: NDArray): NDArray {
  const [m, n] = dims2(a, "pinv"), { u, s, vt } = svd(a), tol = (s.data.length ? Math.max(...s.data) : 0) * Math.max(m, n) * EPS, k = s.data.length, out = new Array<number>(n * m).fill(0);
  for (let t = 0; t < k; t++) { if (!(s.data[t] > tol)) continue; const f = 1 / s.data[t]; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) out[i * m + j] += vt.data[t * n + i] * f * u.data[j * k + t]; }
  return clean(matrix(n, m, out));
}
export function lstsq(a: NDArray, b: NDArray): NDArray {
  const [m] = dims2(a, "lstsq"); if (b.shape[0] !== m || b.shape.length > 2) fail(`lstsq : A a ${m} lignes mais b est de forme (${b.shape.join(", ")}).`);
  return matmul(pinv(a), b);
}

// ───────────────────────────── normes ─────────────────────────────
function vectorNorm(v: number[], ord: number): number {
  if (ord === Infinity) return v.length ? Math.max(...v.map(Math.abs)) : fail("norm : tableau vide.");
  if (ord === -Infinity) return v.length ? Math.min(...v.map(Math.abs)) : fail("norm : tableau vide.");
  if (ord === 0) return v.filter((x) => x !== 0).length;
  if (ord === 2) return Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (ord === 1) return v.reduce((s, x) => s + Math.abs(x), 0);
  return v.reduce((s, x) => s + Math.abs(x) ** ord, 0) ** (1 / ord);
}
/** Norme : `ord` = nombre, inf, -inf, « fro » ou « nuc » (texte). */
export function norm(x: NDArray, ord: number | "fro" | "nuc" | null, axis: number | null): NDArray {
  if (axis !== null) {
    if (typeof ord === "string") return fail("norm : « fro » et « nuc » s'appliquent à une matrice entière (sans axe).");
    return reduce(x, normAxis(axis, x.shape.length), (v) => vectorNorm(v, ord ?? 2));
  }
  if (ord === null || ord === "fro" && x.shape.length !== 1) { if (ord === "fro" && x.shape.length !== 2) fail("norm « fro » attend une matrice."); return scalar(vectorNorm(x.data, 2)); }
  if (x.shape.length === 1 && typeof ord === "number") return scalar(vectorNorm(x.data, ord));
  if (x.shape.length !== 2) return fail("norm : donnez un vecteur ou une matrice (ou un axe).");
  const [r, c] = x.shape;
  if (ord === "fro") return scalar(vectorNorm(x.data, 2));
  if (ord === "nuc") return scalar(stat.sum(svd(x).s.data));
  if (ord === 1 || ord === -1) { const sums = Array.from({ length: c }, (_, j) => { let s = 0; for (let i = 0; i < r; i++) s += Math.abs(x.data[i * c + j]); return s; }); return scalar(ord === 1 ? Math.max(...sums) : Math.min(...sums)); }
  if (ord === Infinity || ord === -Infinity) { const sums = Array.from({ length: r }, (_, i) => { let s = 0; for (let j = 0; j < c; j++) s += Math.abs(x.data[i * c + j]); return s; }); return scalar(ord === Infinity ? Math.max(...sums) : Math.min(...sums)); }
  if (ord === 2 || ord === -2) { const s = svd(x).s.data; return scalar(ord === 2 ? Math.max(...s) : Math.min(...s)); }
  return fail("norm : ordre de matrice accepté : 1, -1, 2, -2, inf, -inf, fro, nuc.");
}

// ───────────────────────────── polynômes et statistiques ─────────────────────────────
export function polyfit(x: NDArray, y: NDArray, deg: number): NDArray {
  if (!Number.isInteger(deg) || deg < 0 || deg > 30) fail("polyfit : le degré est un entier de 0 à 30.");
  if (x.shape.length !== 1 || y.shape.length !== 1 || x.data.length !== y.data.length) fail("polyfit : x et y sont deux vecteurs de même longueur.");
  if (x.data.length < deg + 1) fail(`polyfit : il faut au moins ${deg + 1} points pour un degré ${deg}.`);
  finiteOnly(x, "polyfit"); finiteOnly(y, "polyfit");
  const scale = Math.max(...x.data.map(Math.abs)) || 1, n = x.data.length;
  const V = matrix(n, deg + 1, x.data.flatMap((t) => Array.from({ length: deg + 1 }, (_, j) => (t / scale) ** (deg - j))));
  const c = lstsq(V, y).data;
  return vector(c.map((v, j) => v / scale ** (deg - j)));
}
const variablesOf = (m: NDArray, y?: NDArray): number[][] => {
  const rows = m.shape.length === 2 ? toRows(m) : m.shape.length === 1 ? [m.data] : fail("cov/corrcoef attendent un vecteur ou une matrice (une variable par ligne).");
  const all = y ? [...rows, ...(y.shape.length === 2 ? toRows(y) : y.shape.length === 1 ? [y.data] : fail("cov/corrcoef : y doit être un vecteur ou une matrice."))] : rows;
  if (all.some((r) => r.length !== all[0].length)) fail("cov/corrcoef : toutes les variables doivent avoir le même nombre d'observations.");
  return all;
};
export function cov(m: NDArray, y?: NDArray, ddof = 1): NDArray {
  const v = variablesOf(m, y), n = v[0].length;
  if (n - ddof <= 0) return v.length === 1 ? scalar(NaN) : matrix(v.length, v.length, new Array<number>(v.length * v.length).fill(NaN));
  const means = v.map((r) => stat.mean(r)), out: number[] = [];
  for (let i = 0; i < v.length; i++) for (let j = 0; j < v.length; j++) { let s = 0; for (let t = 0; t < n; t++) s += (v[i][t] - means[i]) * (v[j][t] - means[j]); out.push(s / (n - ddof)); }
  return v.length === 1 ? scalar(out[0]) : matrix(v.length, v.length, out);
}
export function corrcoef(m: NDArray, y?: NDArray): NDArray {
  const c = cov(m, y), k = c.shape.length === 0 ? 1 : c.shape[0];
  if (k === 1) return scalar(c.data[0] / c.data[0]);
  const out = c.data.map((x, idx) => { const i = Math.floor(idx / k), j = idx % k; return x / Math.sqrt(c.data[i * k + i] * c.data[j * k + j]); });
  return matrix(k, k, out.map((x) => Math.max(-1, Math.min(1, x))));
}
export { alongAxis };
