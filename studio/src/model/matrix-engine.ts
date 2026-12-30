// BERKIOS CODE v0.7.297 — moteur « Matrices & vecteurs » (module pur : sans DOM, sans eval, sans dépendance).
//
// Format texte (celui que lisent et écrivent les commandes) :
//   • une matrice s'écrit « 1, 2; 3, 4 » : lignes séparées par « ; » (ou un retour à la ligne), valeurs par « , » ou des espaces ;
//   • un vecteur s'écrit « 1, 2, 3 » (une ligne) ; une colonne « 1; 2; 3 » est aussi acceptée en lecture ;
//   • le séparateur décimal est le point (la virgule sépare les valeurs).
// Les résultats sont arrondis à 12 chiffres significatifs pour effacer le bruit de calcul flottant (-2.0000000000000004 → -2).
export class MatrixDomainError extends Error {}

export type Matrix = number[][];

const fail = (message: string): never => { throw new MatrixDomainError(message); };

/** Plus grande dimension acceptée (lignes ou colonnes) et nombre total de valeurs : borne le coût des calculs. */
export const MAX_DIMENSION = 200;
export const MAX_CELLS = 10000;

/** Formate un nombre : 12 chiffres significatifs, jamais « -0 ». */
export function formatNumber(x: number): string {
  if (!Number.isFinite(x)) return fail("Résultat non défini (dépassement de capacité ou division par zéro).");
  const r = Number(x.toPrecision(12));
  return Object.is(r, -0) || r === 0 ? "0" : String(r);
}

export function parseMatrix(text: string, label = "La matrice"): Matrix {
  const source = text.trim();
  if (source === "") return fail(`${label} est vide.`);
  const rows = source.split(/[;\n]/).map((r) => r.trim()).filter((r) => r !== "");
  const matrix: Matrix = rows.map((row) => row.split(/[,\s]+/).filter((v) => v !== "").map((v) => {
    const x = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v) ? Number(v) : NaN;
    if (!Number.isFinite(x)) return fail(`${label} : « ${v} » n'est pas un nombre (séparateur décimal : le point).`);
    return x;
  }));
  const width = matrix[0].length;
  if (matrix.some((r) => r.length !== width)) fail(`${label} est irrégulière : toutes les lignes doivent avoir le même nombre de valeurs.`);
  if (matrix.length > MAX_DIMENSION || width > MAX_DIMENSION || matrix.length * width > MAX_CELLS) fail(`${label} est trop grande (au plus ${MAX_DIMENSION} lignes ou colonnes et ${MAX_CELLS} valeurs).`);
  return matrix;
}

/** Valeur écrite à la place de x : 0 quand x n'est que du bruit de calcul devant la plus grande valeur (écart relatif < 1e-12). */
const snap = (x: number, big: number): number => (Math.abs(x) < big * 1e-12 ? 0 : x);
export function formatMatrix(m: Matrix): string {
  const big = Math.max(0, ...m.map((r) => Math.max(0, ...r.map(Math.abs))));
  return m.map((row) => row.map((x) => formatNumber(snap(x, big))).join(", ")).join("; ");
}
export function formatVector(v: number[]): string {
  const big = Math.max(0, ...v.map(Math.abs));
  return v.map((x) => formatNumber(snap(x, big))).join(", ");
}

/** Lit un vecteur : une ligne ou une colonne d'une matrice. */
export function parseVector(text: string, label = "Le vecteur"): number[] {
  const m = parseMatrix(text, label);
  if (m.length === 1) return m[0];
  if (m[0].length === 1) return m.map((r) => r[0]);
  return fail(`${label} doit être une seule ligne (« 1, 2, 3 ») ou une seule colonne (« 1; 2; 3 »).`);
}

const rows = (m: Matrix): number => m.length;
const cols = (m: Matrix): number => m[0].length;
const clone = (m: Matrix): Matrix => m.map((r) => [...r]);
const requireSquare = (m: Matrix, what = "Cette opération"): void => { if (rows(m) !== cols(m)) fail(`${what} demande une matrice carrée (reçu ${rows(m)}×${cols(m)}).`); };
const sameShape = (a: Matrix, b: Matrix): void => { if (rows(a) !== rows(b) || cols(a) !== cols(b)) fail(`Dimensions incompatibles : ${rows(a)}×${cols(a)} et ${rows(b)}×${cols(b)}.`); };

// ───────────────────────────── constructions ─────────────────────────────
export function identity(n: number): Matrix {
  if (!Number.isInteger(n) || n < 1 || n > MAX_DIMENSION) fail(`La taille doit être un entier de 1 à ${MAX_DIMENSION}.`);
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}
export function filled(r: number, c: number, value = 0): Matrix {
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || c < 1 || r > MAX_DIMENSION || c > MAX_DIMENSION || r * c > MAX_CELLS) fail(`Dimensions attendues : entiers de 1 à ${MAX_DIMENSION} (au plus ${MAX_CELLS} valeurs).`);
  return Array.from({ length: r }, () => Array<number>(c).fill(value));
}
export function diagonal(v: number[]): Matrix {
  const m = filled(v.length, v.length);
  v.forEach((x, i) => { m[i][i] = x; });
  return m;
}

// ───────────────────────────── opérations élémentaires ─────────────────────────────
export const transpose = (m: Matrix): Matrix => Array.from({ length: cols(m) }, (_, j) => m.map((r) => r[j]));
export function add(a: Matrix, b: Matrix): Matrix { sameShape(a, b); return a.map((r, i) => r.map((x, j) => x + b[i][j])); }
export function subtract(a: Matrix, b: Matrix): Matrix { sameShape(a, b); return a.map((r, i) => r.map((x, j) => x - b[i][j])); }
export const scale = (m: Matrix, k: number): Matrix => m.map((r) => r.map((x) => x * k));
export function multiply(a: Matrix, b: Matrix): Matrix {
  if (cols(a) !== rows(b)) fail(`Produit impossible : ${rows(a)}×${cols(a)} par ${rows(b)}×${cols(b)} (le nombre de colonnes de A doit égaler le nombre de lignes de B).`);
  const bt = transpose(b);
  return a.map((row) => bt.map((col) => row.reduce((s, x, k) => s + x * col[k], 0)));
}
export function trace(m: Matrix): number { requireSquare(m, "La trace"); return m.reduce((s, r, i) => s + r[i], 0); }

// ───────────────────────────── algèbre linéaire (élimination de Gauss à pivot partiel) ─────────────────────────────
/** Seuil sous lequel un pivot est considéré nul, relatif à l'amplitude de la matrice. */
function epsilonFor(m: Matrix): number {
  let big = 0;
  for (const r of m) for (const x of r) big = Math.max(big, Math.abs(x));
  return Math.max(big, 1) * Math.max(rows(m), cols(m)) * 1e-12;
}

export function determinant(m: Matrix): number {
  requireSquare(m, "Le déterminant");
  const n = rows(m), a = clone(m), eps = epsilonFor(m);
  let det = 1;
  for (let col = 0; col < n; col++) {
    let p = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r][col]) > Math.abs(a[p][col])) p = r;
    if (Math.abs(a[p][col]) <= eps) return 0;
    if (p !== col) { [a[p], a[col]] = [a[col], a[p]]; det = -det; }
    det *= a[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = a[r][col] / a[col][col];
      if (f !== 0) for (let k = col; k < n; k++) a[r][k] -= f * a[col][k];
    }
  }
  return det;
}

/** Forme échelonnée réduite (Gauss-Jordan) ; renvoie aussi le rang. */
export function rref(m: Matrix): { matrix: Matrix; rank: number } {
  const a = clone(m), eps = epsilonFor(m), R = rows(a), C = cols(a);
  let rank = 0;
  for (let col = 0; col < C && rank < R; col++) {
    let p = rank;
    for (let r = rank + 1; r < R; r++) if (Math.abs(a[r][col]) > Math.abs(a[p][col])) p = r;
    if (Math.abs(a[p][col]) <= eps) { for (let r = rank; r < R; r++) a[r][col] = 0; continue; }
    [a[p], a[rank]] = [a[rank], a[p]];
    const pivot = a[rank][col];
    for (let k = col; k < C; k++) a[rank][k] /= pivot;
    for (let r = 0; r < R; r++) {
      if (r === rank) continue;
      const f = a[r][col];
      if (f !== 0) for (let k = col; k < C; k++) a[r][k] -= f * a[rank][k];
    }
    rank++;
  }
  return { matrix: a, rank };
}
export const rank = (m: Matrix): number => rref(m).rank;

export function inverse(m: Matrix): Matrix {
  requireSquare(m, "L'inverse");
  const n = rows(m);
  const { matrix, rank: r } = rref(m.map((row, i) => [...row, ...identity(n)[i]]));
  // Le rang de la partie gauche doit être n : on vérifie que le bloc gauche est bien l'identité.
  const singular = r < n || matrix.some((row, i) => Math.abs(row[i] - 1) > 1e-9);
  if (singular) return fail("Matrice non inversible (déterminant nul).");
  return matrix.map((row) => row.slice(n));
}

export function power(m: Matrix, exponent: number): Matrix {
  requireSquare(m, "La puissance");
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 1024) fail("L'exposant doit être un entier entre -1024 et 1024.");
  let base = exponent < 0 ? inverse(m) : m, e = Math.abs(exponent), result = identity(rows(m));
  while (e > 0) { if (e & 1) result = multiply(result, base); e >>= 1; if (e > 0) base = multiply(base, base); }
  return result;
}

/** Résout A·x = b (système carré à solution unique) ; b est un vecteur. */
export function solve(a: Matrix, b: number[]): number[] {
  requireSquare(a, "La résolution");
  if (b.length !== rows(a)) fail(`Le second membre doit avoir ${rows(a)} valeurs (reçu ${b.length}).`);
  const { matrix, rank: r } = rref(a.map((row, i) => [...row, b[i]]));
  const n = rows(a);
  if (r < n || matrix.some((row, i) => Math.abs(row[i] - 1) > 1e-9)) return fail("Système sans solution unique (matrice non inversible).");
  return matrix.map((row) => row[n]);
}

export type MatrixProperty = "square" | "symmetric" | "diagonal" | "identity" | "orthogonal" | "invertible" | "zero";
export function hasProperty(m: Matrix, property: MatrixProperty): boolean {
  const tol = 1e-9, R = rows(m), C = cols(m), square = R === C;
  switch (property) {
    case "square": return square;
    case "zero": return m.every((r) => r.every((x) => Math.abs(x) <= tol));
    case "symmetric": return square && m.every((r, i) => r.every((x, j) => Math.abs(x - m[j][i]) <= tol));
    case "diagonal": return square && m.every((r, i) => r.every((x, j) => i === j || Math.abs(x) <= tol));
    case "identity": return square && m.every((r, i) => r.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) <= tol));
    case "orthogonal": return square && multiply(m, transpose(m)).every((r, i) => r.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) <= 1e-9));
    case "invertible": return square && rank(m) === R;
  }
}

// ───────────────────────────── vecteurs ─────────────────────────────
const sameLength = (u: number[], v: number[]): void => { if (u.length !== v.length) fail(`Les vecteurs n'ont pas la même taille (${u.length} et ${v.length}).`); };
export function vecAdd(u: number[], v: number[]): number[] { sameLength(u, v); return u.map((x, i) => x + v[i]); }
export function vecSub(u: number[], v: number[]): number[] { sameLength(u, v); return u.map((x, i) => x - v[i]); }
export function dot(u: number[], v: number[]): number { sameLength(u, v); return u.reduce((s, x, i) => s + x * v[i], 0); }
export function cross(u: number[], v: number[]): number[] {
  if (u.length !== 3 || v.length !== 3) return fail("Le produit vectoriel est défini pour deux vecteurs à 3 composantes.");
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}
/** Norme p (p = 2 euclidienne par défaut ; p = 1 somme des valeurs absolues ; « inf » → max). */
export function norm(u: number[], p = 2): number {
  if (p === Infinity) return Math.max(...u.map(Math.abs));
  if (!(p >= 1)) return fail("L'ordre de la norme doit être supérieur ou égal à 1 (ou « inf »).");
  if (p === 2) { const big = Math.max(...u.map(Math.abs)); return big === 0 ? 0 : big * Math.sqrt(u.reduce((s, x) => s + (x / big) ** 2, 0)); }
  return u.reduce((s, x) => s + Math.abs(x) ** p, 0) ** (1 / p);
}
export function normalize(u: number[]): number[] {
  const n = norm(u);
  if (n === 0) return fail("Le vecteur nul ne peut pas être normalisé.");
  return u.map((x) => x / n);
}
/** Angle entre deux vecteurs, en radians dans [0, π]. */
export function angle(u: number[], v: number[]): number {
  sameLength(u, v);
  const nu = norm(u), nv = norm(v);
  if (nu === 0 || nv === 0) return fail("L'angle n'est pas défini avec un vecteur nul.");
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (nu * nv))));
}
/** Projection orthogonale de u sur v. */
export function project(u: number[], v: number[]): number[] {
  sameLength(u, v);
  const d = dot(v, v);
  if (d === 0) return fail("On ne peut pas projeter sur le vecteur nul.");
  const k = dot(u, v) / d;
  return v.map((x) => x * k);
}
export const distance = (u: number[], v: number[]): number => norm(vecSub(u, v));
