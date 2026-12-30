// numLib v1.0.0 — commandes BERKIOS CODE « Tableaux numériques » (équivalent de NumPy), catégorie du catalogue intégré.
// Une seule table (NUMLIB_ENTRIES) alimente à la fois :
//   • les commandes intégrées `np-<nom>` (ce fichier → EXTRA_COMMANDS),
//   • la bibliothèque `numlib.bkl` (scripts/build-numlib.mjs) : mêmes commandes sous leur nom NumPy (`sum`, `reshape`, `linalg`…) et en français.
//
// Syntaxe commune : commande "Résultat" "Tableau" … [option=valeur]
//   • tableau : « 1, 2, 3 », « 1, 2; 3, 4 » ou « [[1, 2], [3, 4]] » (voir numlib-engine.ts) ; un composant, une variable $x ou un texte ;
//   • options nommées comme en Python : axis=0 (ou axe=0), ddof=1, decimals=2, side=right, mode=same… ; axis=none = tout le tableau ;
//   • indices et axes à partir de 0 (les négatifs comptent depuis la fin), exactement comme NumPy.
import type { CommandContext, CommandDef } from "./component-script-commands.ts";
import { globalRandom } from "./random-engine.ts";
import * as E from "./numlib-engine.ts";
import * as L from "./numlib-linalg.ts";
import type { ArrayStyle, NDArray } from "./numlib-engine.ts";

export const NUMLIB_CATEGORY = "Tableaux numériques";

/** Noms d'options acceptés (français → anglais). */
const OPTION_ALIASES: Record<string, string> = { axe: "axis", decimales: "decimals", cote: "side", ordre: "ord", decalage: "offset", k: "offset", fin: "endpoint", longueur_min: "minlength", remplacement: "replace", nan: "nan", posinf: "posinf", neginf: "neginf", pas: "dx" };
const NO_AXIS = /^(none|null|aucun|aucune|tous|toutes|all|tout)$/i;

class Call {
  readonly c: CommandContext;
  readonly entry: NumEntry;
  readonly pos: number[] = [];
  readonly opts = new Map<string, number>();
  style: ArrayStyle | null = null;
  constructor(c: CommandContext, entry: NumEntry) {
    this.c = c; this.entry = entry;
    c.args.forEach((tok, i) => {
      const m = /^([A-Za-zÀ-ÿ_]+)=/.exec(tok);
      if (!m) { this.pos.push(i); return; }
      const name = m[1].toLowerCase(), key = OPTION_ALIASES[name] ?? name;
      if (!(entry.opts ?? []).includes(key)) c.fail(`Option « ${name}= » inconnue pour cette commande${entry.opts?.length ? ` (options : ${entry.opts.join(", ")})` : " (aucune option)"}. Syntaxe : ${entry.usage}`);
      this.opts.set(key, i);
    });
    if (this.pos.length < entry.min || this.pos.length > entry.max) c.fail(`Syntaxe : ${entry.usage}`);
  }
  private get outs(): number { return this.entry.outs ?? 1; }
  has(i: number): boolean { return this.pos[this.outs + i] !== undefined; }
  private idx(i: number): number { const p = this.pos[this.outs + i]; if (p === undefined) this.c.fail(`Syntaxe : ${this.entry.usage}`); return p; }
  text(i: number): string { return this.c.value(this.idx(i)); }
  arr(i: number, label = "Le tableau"): NDArray {
    const parsed = E.parseArray(this.text(i), label);
    if (this.style === null) this.style = parsed.style;
    return parsed.arr;
  }
  num(i: number, label = "La valeur"): number { return this.c.number(this.idx(i), label); }
  int(i: number, label = "La valeur"): number { const x = this.num(i, label); if (!Number.isInteger(x)) this.c.fail(`${label} doit être un entier.`); return x; }
  /** Valeur d'une option nommée (texte), ou undefined. */
  opt(name: string): string | undefined {
    const at = this.opts.get(name); if (at === undefined) return undefined;
    const raw = this.c.args[at].slice(this.c.args[at].indexOf("=") + 1).trim();
    if (raw.startsWith("$") && this.c.host.has(raw)) return this.c.host.get(raw).trim();
    const full = this.c.text(at); return full.slice(full.indexOf("=") + 1).trim();
  }
  optNum(name: string, def: number): number {
    const v = this.opt(name); if (v === undefined) return def;
    const x = Number(v.replace(",", "."));
    if (v === "" || !Number.isFinite(x)) this.c.fail(`L'option ${name} doit être un nombre (reçu « ${v} »).`);
    return x;
  }
  optInt(name: string, def: number): number { const x = this.optNum(name, def); if (!Number.isInteger(x)) this.c.fail(`L'option ${name} doit être un entier.`); return x; }
  optBool(name: string, def: boolean): boolean {
    const v = this.opt(name)?.toLowerCase(); if (v === undefined) return def;
    if (/^(true|vrai|oui|1)$/.test(v)) return true; if (/^(false|faux|non|0)$/.test(v)) return false;
    return this.c.fail(`L'option ${name} doit valoir true ou false.`);
  }
  /** axis=… : un entier, ou null pour « tout le tableau » (valeur par défaut `def`). */
  axis(def: number | null): number | null {
    const v = this.opt("axis"); if (v === undefined) return def;
    if (NO_AXIS.test(v)) return null;
    const x = Number(v); if (!Number.isInteger(x)) this.c.fail(`axis doit être un entier ou none (reçu « ${v} »).`);
    return x;
  }
  out(a: NDArray, k = 0): void { this.c.write(this.pos[k], E.formatArray(a, this.style ?? "text")); }
  outNum(x: number, k = 0): void { this.c.write(this.pos[k], E.formatNumber(x)); }
  outText(t: string, k = 0): void { this.c.write(this.pos[k], t); }
}

export interface NumEntry {
  id: string;           // np-<nom>
  py: string;           // nom NumPy (bibliothèque)
  fr: string[];         // noms français (bibliothèque)
  usage: string;
  args: string;         // syntaxe après le nom
  summary: string;
  group: string;
  min: number; max: number;  // arguments positionnels (cibles comprises)
  opts?: string[];
  outs?: number;        // nombre de cibles en tête (1 par défaut)
  run(k: Call): void;
}

export const NUMLIB_ENTRIES: NumEntry[] = [];
function add(group: string, py: string, fr: string[], args: string, summary: string, min: number, max: number, run: (k: Call) => void, opts: string[] = [], outs = 1): void {
  const id = `np-${py.replaceAll("_", "-")}`;
  NUMLIB_ENTRIES.push({ id, py, fr, args, usage: `${id} ${args}`, summary, group, min, max, opts, outs, run });
}
const R = '"Résultat"', A = '"Tableau"', AX = "[axis=n]";

// ───────────────────────────── création ─────────────────────────────
const G1 = "Création";
add(G1, "array", ["tableau-num", "creer-tableau"], `${R} "Texte"`, "Lit un tableau (« 1, 2; 3, 4 » ou « [[1, 2], [3, 4]] ») et le réécrit proprement (true/false deviennent 1/0). Style crochets si le texte en contient.", 2, 2, (k) => k.out(k.arr(0)));
const shapeText = (k: Call, i: number): number[] => E.parseShape(k.text(i));
add(G1, "zeros", ["zeros-tableau"], `${R} "forme"`, "Tableau de zéros ; forme « 3 » ou « 2, 3 » (numpy.zeros).", 2, 2, (k) => k.out(E.filled(shapeText(k, 0), 0)));
add(G1, "ones", ["uns-tableau"], `${R} "forme"`, "Tableau de uns (numpy.ones).", 2, 2, (k) => k.out(E.filled(shapeText(k, 0), 1)));
add(G1, "full", ["tableau-rempli"], `${R} "forme" valeur`, "Tableau rempli d'une valeur (numpy.full).", 3, 3, (k) => k.out(E.filled(shapeText(k, 0), k.num(1))));
add(G1, "eye", ["identity", "identite", "matrice-unite"], `${R} n [m] [k=d]`, "Matrice identité n×m avec la diagonale décalée de k (numpy.eye ; identity n = eye n).", 2, 3, (k) => { const n = k.int(0, "n"); k.out(E.eye(n, k.has(1) ? k.int(1, "m") : n, k.optInt("offset", 0))); }, ["offset"]);
add(G1, "arange", ["suite", "plage"], `${R} [début] fin [pas]`, "Suite régulière : arange 5 → 0..4 ; arange 2 10 3 → 2, 5, 8 (fin exclue, numpy.arange).", 2, 4, (k) => {
  const n = k.pos.length - 1; // nombre de valeurs
  k.out(n === 1 ? E.arange(0, k.num(0), 1) : E.arange(k.num(0), k.num(1), n === 3 ? k.num(2) : 1));
});
add(G1, "linspace", ["suite-lineaire"], `${R} début fin [nombre] [endpoint=false]`, "Nombre de points régulièrement espacés (50 par défaut), fin incluse sauf endpoint=false (numpy.linspace).", 3, 4, (k) => k.out(E.linspace(k.num(0), k.num(1), k.has(2) ? k.int(2, "Le nombre de points") : 50, k.optBool("endpoint", true))), ["endpoint"]);
add(G1, "logspace", ["suite-log"], `${R} début fin [nombre] [base=b]`, "Points espacés en échelle logarithmique : base^début … base^fin (numpy.logspace).", 3, 4, (k) => { const b = k.optNum("base", 10); k.out(E.mapArray(E.linspace(k.num(0), k.num(1), k.has(2) ? k.int(2, "Le nombre de points") : 50, true), (x) => b ** x)); }, ["base"]);
add(G1, "diag", ["diagonale"], `${R} ${A} [k=d]`, "Vecteur → matrice diagonale ; matrice → sa diagonale d (numpy.diag).", 2, 2, (k) => k.out(E.diag(k.arr(0), k.optInt("offset", 0))), ["offset"]);
add(G1, "tril", ["triangle-inferieur"], `${R} ${A} [k=d]`, "Garde le triangle inférieur (zéro au-dessus de la diagonale d) (numpy.tril).", 2, 2, (k) => k.out(E.tri(k.arr(0), k.optInt("offset", 0), true)), ["offset"]);
add(G1, "triu", ["triangle-superieur"], `${R} ${A} [k=d]`, "Garde le triangle supérieur (zéro sous la diagonale d) (numpy.triu).", 2, 2, (k) => k.out(E.tri(k.arr(0), k.optInt("offset", 0), false)), ["offset"]);
add(G1, "zeros_like", ["zeros-comme"], `${R} ${A}`, "Zéros de la même forme que le tableau (numpy.zeros_like).", 2, 2, (k) => k.out(E.filled(k.arr(0).shape, 0)));
add(G1, "ones_like", ["uns-comme"], `${R} ${A}`, "Uns de la même forme que le tableau (numpy.ones_like).", 2, 2, (k) => k.out(E.filled(k.arr(0).shape, 1)));
const randomShape = (k: Call, i: number): number[] => (k.has(i) ? E.parseShape(k.text(i)) : []);
add(G1, "rand", ["aleatoire-uniforme"], `${R} ["forme"]`, "Réels uniformes dans [0, 1) ; même générateur à graine que Randomy (graine-aleatoire / seed), mais pas les mêmes tirages que NumPy.", 1, 2, (k) => { const s = randomShape(k, 0); k.out(E.make(s, Array.from({ length: E.sizeOf(s) }, () => globalRandom.random()))); });
add(G1, "randn", ["aleatoire-normal"], `${R} ["forme"]`, "Réels de loi normale centrée réduite (générateur à graine de Randomy).", 1, 2, (k) => { const s = randomShape(k, 0); k.out(E.make(s, Array.from({ length: E.sizeOf(s) }, () => globalRandom.gauss(0, 1)))); });
add(G1, "random_randint", ["entiers-aleatoires"], `${R} bas [haut] ["forme"]`, "Entiers aléatoires dans [bas, haut) ; avec une seule borne : [0, bas) (numpy.random.randint).", 2, 4, (k) => {
  const two = k.has(1) && /^[+-]?\d+$/.test(k.text(1).trim()), lo = two ? k.int(0, "bas") : 0, hi = two ? k.int(1, "haut") : k.int(0, "haut");
  if (hi <= lo) k.c.fail("random_randint : haut doit être supérieur à bas.");
  const s = k.has(two ? 2 : 1) ? E.parseShape(k.text(two ? 2 : 1)) : [];
  k.out(E.make(s, Array.from({ length: E.sizeOf(s) }, () => globalRandom.randrange(lo, hi))));
});
add(G1, "random_choice", ["choix-aleatoire-np"], `${R} ${A} [taille] [replace=false]`, "Tire des éléments du vecteur (ou de 0..n-1 si un entier est donné), avec remise par défaut (numpy.random.choice).", 2, 3, (k) => {
  const src = k.arr(0), pool = src.shape.length === 0 ? E.arange(0, src.data[0], 1) : src;
  if (pool.shape.length !== 1 || !pool.data.length) k.c.fail("random_choice : donnez un vecteur non vide ou un entier positif.");
  const s = k.has(1) ? E.parseShape(k.text(1)) : [], n = E.sizeOf(s), replace = k.optBool("replace", true);
  if (!replace && n > pool.data.length) k.c.fail("random_choice : sans remise, la taille demandée dépasse le nombre d'éléments.");
  const idx = replace ? Array.from({ length: n }, () => globalRandom.randrange(pool.data.length)) : globalRandom.sampleIndices(pool.data.length, n);
  k.out(E.make(s, idx.map((i) => pool.data[i])));
}, ["replace"]);
add(G1, "permutation", ["permuter-aleatoire"], `${R} ${A}`, "Mélange aléatoire : un entier n donne une permutation de 0..n-1 ; un tableau est mélangé le long de son premier axe (numpy.random.permutation).", 2, 2, (k) => {
  const a = k.arr(0), src = a.shape.length === 0 ? E.arange(0, a.data[0], 1) : a, order = globalRandom.shuffle(Array.from({ length: src.shape[0] }, (_, i) => i));
  k.out(E.takeAxis(src, order, 0));
});

// ───────────────────────────── forme ─────────────────────────────
const G2 = "Forme";
add(G2, "shape", ["forme"], `${R} ${A}`, "Dimensions du tableau (« 2, 3 »).", 2, 2, (k) => k.out(E.vector(k.arr(0).shape)));
add(G2, "ndim", ["dimensions"], `${R} ${A}`, "Nombre de dimensions (0 pour un scalaire, 1 vecteur, 2 matrice).", 2, 2, (k) => k.outNum(k.arr(0).shape.length));
add(G2, "size", ["taille"], `${R} ${A}`, "Nombre total de valeurs.", 2, 2, (k) => k.outNum(k.arr(0).data.length));
add(G2, "reshape", ["remodeler"], `${R} ${A} "forme"`, "Change la forme sans changer les valeurs ; un -1 est calculé (« -1, 2 »).", 3, 3, (k) => k.out(E.reshape(k.arr(0), E.parseShape(k.text(1), true))));
add(G2, "ravel", ["flatten", "aplatir"], `${R} ${A}`, "Aplatit en vecteur, ligne après ligne (numpy.ravel / flatten).", 2, 2, (k) => k.out(E.flat(k.arr(0))));
add(G2, "transpose", ["transposer"], `${R} ${A} ["axes"]`, "Transposée ; en 3D et plus, ordre des axes optionnel (« 1, 0, 2 »).", 2, 3, (k) => k.out(E.transpose(k.arr(0), k.has(1) ? E.parseShape(k.text(1)) : undefined)));
add(G2, "swapaxes", ["echanger-axes"], `${R} ${A} axe1 axe2`, "Échange deux axes (numpy.swapaxes).", 4, 4, (k) => k.out(E.swapaxes(k.arr(0), k.int(1, "axe1"), k.int(2, "axe2"))));
add(G2, "expand_dims", ["ajouter-axe"], `${R} ${A} axe`, "Insère un axe de taille 1 (numpy.expand_dims).", 3, 3, (k) => k.out(E.expandDims(k.arr(0), k.int(1, "axe"))));
add(G2, "squeeze", ["retirer-axes"], `${R} ${A} ${AX}`, "Supprime les axes de taille 1 (tous, ou celui indiqué).", 2, 2, (k) => k.out(E.squeeze(k.arr(0), k.axis(null))), ["axis"]);
const arrays = (k: Call): NDArray[] => Array.from({ length: k.pos.length - 1 }, (_, i) => k.arr(i));
add(G2, "concatenate", ["concat", "concatener"], `${R} "A" "B" … [axis=n]`, "Assemble des tableaux le long d'un axe existant (0 par défaut ; axis=none aplatit) — jusqu'à 7 tableaux.", 3, 9, (k) => k.out(E.concatenate(arrays(k), k.axis(0))), ["axis"]);
add(G2, "stack", ["empiler"], `${R} "A" "B" … [axis=n]`, "Empile des tableaux de même forme sur un NOUVEL axe (0 par défaut).", 3, 9, (k) => k.out(E.stack(arrays(k), k.axis(0) ?? 0)), ["axis"]);
add(G2, "vstack", ["empiler-lignes"], `${R} "A" "B" …`, "Empile verticalement (les vecteurs deviennent des lignes).", 3, 9, (k) => k.out(E.vstack(arrays(k))));
add(G2, "hstack", ["empiler-colonnes"], `${R} "A" "B" …`, "Empile horizontalement (colle les colonnes ; vecteurs bout à bout).", 3, 9, (k) => k.out(E.hstack(arrays(k))));
add(G2, "flip", ["inverser-ordre"], `${R} ${A} ${AX}`, "Inverse l'ordre des éléments le long d'un axe (tous les axes par défaut).", 2, 2, (k) => k.out(E.flip(k.arr(0), k.axis(null))), ["axis"]);
add(G2, "roll", ["decaler"], `${R} ${A} décalage ${AX}`, "Décalage circulaire ; sans axe, le tableau est aplati puis remis en forme.", 3, 3, (k) => k.out(E.roll(k.arr(0), k.int(1, "Le décalage"), k.axis(null))), ["axis"]);
add(G2, "repeat", ["repeter-elements"], `${R} ${A} fois ${AX}`, "Répète chaque élément (fois : un entier, ou un vecteur — un nombre par élément).", 3, 3, (k) => { const t = k.arr(1, "fois"); k.out(E.repeat(k.arr(0), t.shape.length === 0 ? t.data[0] : t.data, k.axis(null))); }, ["axis"]);
add(G2, "tile", ["paver"], `${R} ${A} "fois"`, "Répète le tableau entier (fois : « 3 » ou « 2, 3 ») (numpy.tile).", 3, 3, (k) => k.out(E.tile(k.arr(0), E.parseShape(k.text(1)))));
add(G2, "delete", ["supprimer-elements"], `${R} ${A} "indices" ${AX}`, "Supprime des éléments (ou lignes/colonnes avec axis) par indice (numpy.delete).", 3, 3, (k) => {
  const a = k.arr(0), ax = k.axis(null), src = ax === null ? E.flat(a) : a, kk = ax === null ? 0 : E.normAxis(ax, a.shape.length), n = src.shape[kk];
  const gone = new Set(k.arr(1, "indices").data.map((i) => { if (!Number.isInteger(i) || i < -n || i >= n) k.c.fail(`delete : l'indice ${i} est hors limites (taille ${n}).`); return i < 0 ? i + n : i; }));
  k.out(E.takeAxis(src, Array.from({ length: n }, (_, i) => i).filter((i) => !gone.has(i)), kk));
}, ["axis"]);

// ───────────────────────────── indexation ─────────────────────────────
const G3 = "Indexation";
add(G3, "item", ["element-np"], `${R} ${A} i [j …]`, "Valeur à la position donnée (un indice par dimension, à partir de 0 ; -1 = dernier).", 3, 9, (k) => k.outNum(E.item(k.arr(0), Array.from({ length: k.pos.length - 2 }, (_, i) => k.int(1 + i, "L'indice")))));
add(G3, "slice", ["tranche"], `${R} ${A} "indexation"`, "Extrait comme a[...] en Python : « 1:3, ::2 », « -1 », « ..., 0 » ; un entier retire sa dimension.", 3, 3, (k) => k.out(E.sliceArray(k.arr(0), k.text(1))));
add(G3, "setitem", ["modifier-element"], `"Tableau" "indexation" valeur`, "Équivalent de a[...] = valeur : remplace la zone désignée (« 0, 1:3 ») par un nombre ou un tableau diffusable ; modifie le tableau cible.", 3, 3, (k) => {
  const t = k.c.target(0), parsed = E.parseArray(k.c.host.get(t), "Le tableau cible"); k.style = parsed.style;
  k.c.write(0, E.formatArray(E.assignSlice(parsed.arr, k.text(1), k.arr(2, "La valeur")), parsed.style));
}, [], 0);
add(G3, "take", ["prendre"], `${R} ${A} "indices" ${AX}`, "Éléments aux indices donnés, sur un axe ou dans le tableau aplati (numpy.take).", 3, 3, (k) => k.out(E.take(k.arr(0), k.arr(1, "indices"), k.axis(null))), ["axis"]);
add(G3, "mask", ["filtrer-masque"], `${R} ${A} "masque"`, "a[masque] : garde les éléments où le masque (0/1, true/false) est vrai ; résultat à une dimension.", 3, 3, (k) => k.out(E.maskSelect(k.arr(0), k.arr(1, "Le masque"))));
add(G3, "where", ["selectionner"], `${R} "condition" "si-vrai" "si-faux"`, "Choisit terme à terme : valeur de si-vrai là où la condition est non nulle, sinon de si-faux (numpy.where).", 4, 4, (k) => k.out(E.ternary(k.arr(0, "La condition"), k.arr(1), k.arr(2), (c, x, y) => (c !== 0 ? x : y))));
add(G3, "argwhere", ["positions-non-nulles"], `${R} ${A}`, "Positions (une ligne par élément) des valeurs non nulles (numpy.argwhere).", 2, 2, (k) => k.out(E.argwhere(k.arr(0))));

// ───────────────────────────── fonctions terme à terme ─────────────────────────────
const G4 = "Fonctions terme à terme";
const UNARY_FR: Record<string, [string[], string]> = {
  abs: [["valeur-absolue"], "Valeur absolue."], sqrt: [["racine-carree"], "Racine carrée (nan pour un négatif)."], cbrt: [["racine-cubique"], "Racine cubique."], square: [["carre"], "Carré."],
  exp: [["exponentielle"], "Exponentielle e^x."], expm1: [["exponentielle-moins-un"], "e^x − 1 (précis près de 0)."], log: [["logarithme-neperien"], "Logarithme népérien."], log2: [["logarithme-base2"], "Logarithme base 2."],
  log10: [["logarithme-decimal"], "Logarithme décimal."], log1p: [["logarithme-un-plus"], "ln(1 + x) (précis près de 0)."], sin: [["sinus"], "Sinus (radians)."], cos: [["cosinus"], "Cosinus (radians)."],
  tan: [["tangente"], "Tangente (radians)."], arcsin: [["arc-sinus"], "Arc sinus (radians)."], arccos: [["arc-cosinus"], "Arc cosinus (radians)."], arctan: [["arc-tangente"], "Arc tangente (radians)."],
  sinh: [["sinus-hyperbolique"], "Sinus hyperbolique."], cosh: [["cosinus-hyperbolique"], "Cosinus hyperbolique."], tanh: [["tangente-hyperbolique"], "Tangente hyperbolique."],
  floor: [["plancher"], "Plus grand entier ≤ x."], ceil: [["plafond"], "Plus petit entier ≥ x."], trunc: [["tronquer"], "Partie entière (vers zéro)."], sign: [["signe"], "Signe : -1, 0 ou 1."],
  negative: [["oppose"], "Opposé −x."], reciprocal: [["inverse-terme"], "Inverse 1/x."], radians: [["en-radians"], "Degrés → radians."], degrees: [["en-degres"], "Radians → degrés."],
  isnan: [["est-nan"], "1 si la valeur est nan, sinon 0."], isinf: [["est-inf"], "1 si la valeur est infinie, sinon 0."], isfinite: [["est-fini"], "1 si la valeur est finie, sinon 0."], logical_not: [["non-logique"], "1 si la valeur est nulle, sinon 0."],
};
for (const [name, [fr, summary]] of Object.entries(UNARY_FR)) add(G4, name, fr, `${R} ${A}`, `${summary} Appliquée à chaque valeur (numpy.${name}).`, 2, 2, (k) => k.out(E.mapArray(k.arr(0), E.UNARY[name])));
add(G4, "round", ["around", "arrondi-tableau"], `${R} ${A} [decimals=n]`, "Arrondit à n décimales (0 par défaut ; n négatif = dizaines…) ; demi-valeurs vers le pair, comme NumPy.", 2, 3, (k) => { const d = k.has(1) ? k.int(1, "Le nombre de décimales") : k.optInt("decimals", 0); k.out(E.mapArray(k.arr(0), (x) => E.roundDecimals(x, d))); }, ["decimals"]);
add(G4, "clip", ["borner"], `${R} ${A} min max`, "Borne les valeurs entre min et max (« none » pour une borne absente).", 4, 4, (k) => {
  const lo = /^none$/i.test(k.text(1).trim()) ? null : k.arr(1, "min"), hi = /^none$/i.test(k.text(2).trim()) ? null : k.arr(2, "max");
  let r = k.arr(0); if (lo) r = E.binary(r, lo, (x, m) => (x < m ? m : x)); if (hi) r = E.binary(r, hi, (x, m) => (x > m ? m : x)); k.out(r);
});
add(G4, "nan_to_num", ["nan-en-nombre"], `${R} ${A} [nan] [posinf=x] [neginf=x]`, "Remplace nan (0 par défaut) et les infinis par des nombres finis (numpy.nan_to_num).", 2, 3, (k) => {
  const nan = k.has(1) ? k.num(1, "nan") : 0, pos = k.optNum("posinf", Number.MAX_VALUE), neg = k.optNum("neginf", -Number.MAX_VALUE);
  k.out(E.mapArray(k.arr(0), (x) => (Number.isNaN(x) ? nan : x === Infinity ? pos : x === -Infinity ? neg : x)));
}, ["posinf", "neginf"]);
const BIN_FR: Record<string, [string[], string]> = {
  add: [["additionner"], "Somme terme à terme"], subtract: [["soustraire"], "Différence A − B"], multiply: [["multiplier"], "Produit terme à terme"], divide: [["diviser"], "Quotient A / B (inf ou nan si B vaut 0)"],
  floor_divide: [["division-entiere"], "Quotient entier (arrondi par défaut)"], mod: [["remainder", "reste"], "Reste de la division (du signe de B, comme Python)"], power: [["puissance"], "A puissance B"],
  maximum: [["maximum-terme"], "Plus grande des deux valeurs"], minimum: [["minimum-terme"], "Plus petite des deux valeurs"], arctan2: [["arc-tangente2"], "Angle de (B, A) en radians"], hypot: [["hypotenuse"], "√(A² + B²)"],
  gcd: [["pgcd"], "Plus grand commun diviseur (entiers)"], lcm: [["ppcm"], "Plus petit commun multiple (entiers)"],
  equal: [["egal"], "1 si A = B"], not_equal: [["different"], "1 si A ≠ B"], greater: [["superieur"], "1 si A > B"], greater_equal: [["superieur-ou-egal"], "1 si A ≥ B"], less: [["inferieur"], "1 si A < B"], less_equal: [["inferieur-ou-egal"], "1 si A ≤ B"],
  logical_and: [["et-logique"], "1 si A et B sont non nuls"], logical_or: [["ou-logique"], "1 si A ou B est non nul"], logical_xor: [["ou-exclusif"], "1 si exactement l'un des deux est non nul"],
};
for (const [name, [fr, summary]] of Object.entries(BIN_FR)) add(G4, name, name === "mod" ? ["remainder", "reste"] : fr, `${R} "A" "B"`, `${summary}, avec diffusion des dimensions (numpy.${name}).`, 3, 3, (k) => k.out(E.binary(k.arr(0, "A"), k.arr(1, "B"), E.BINARY[name])));
add(G4, "isclose", ["proche"], `${R} "A" "B" [rtol=x] [atol=x]`, "1 là où |A − B| ≤ atol + rtol·|B| (rtol 1e-5, atol 1e-8) (numpy.isclose).", 3, 3, (k) => k.out(E.isclose(k.arr(0, "A"), k.arr(1, "B"), k.optNum("rtol", 1e-5), k.optNum("atol", 1e-8))), ["rtol", "atol"]);
add(G4, "allclose", ["tous-proches"], `${R} "A" "B" [rtol=x] [atol=x]`, "true si tous les éléments sont proches (numpy.allclose).", 3, 3, (k) => k.outText(E.isclose(k.arr(0, "A"), k.arr(1, "B"), k.optNum("rtol", 1e-5), k.optNum("atol", 1e-8)).data.every((x) => x === 1) ? "true" : "false"), ["rtol", "atol"]);
add(G4, "array_equal", ["tableaux-egaux"], `${R} "A" "B"`, "true si les deux tableaux ont la même forme et les mêmes valeurs.", 3, 3, (k) => { const a = k.arr(0, "A"), b = k.arr(1, "B"); k.outText(a.shape.length === b.shape.length && a.shape.every((n, i) => n === b.shape[i]) && a.data.every((x, i) => x === b.data[i]) ? "true" : "false"); });

// ───────────────────────────── réductions et statistiques ─────────────────────────────
const G5 = "Réductions et statistiques";
const reducer = (name: string, fr: string[], summary: string, f: (v: number[], k: Call) => number, extra: string[] = [], tail = AX): void =>
  add(G5, name, fr, `${R} ${A} ${tail}`, `${summary} Sur tout le tableau, ou le long d'un axe (numpy.${name}).`, 2, 2, (k) => k.out(E.reduce(k.arr(0), k.axis(null), (v) => f(v, k))), ["axis", ...extra]);
reducer("sum", ["somme"], "Somme.", E.stat.sum);
reducer("prod", ["produit"], "Produit.", E.stat.prod);
reducer("mean", ["moyenne"], "Moyenne.", E.stat.mean);
reducer("median", ["mediane"], "Médiane.", E.stat.median);
reducer("std", ["ecart-type"], "Écart type (ddof=1 pour l'échantillon).", (v, k) => E.stat.std(v, k.optInt("ddof", 0)), ["ddof"], "[axis=n] [ddof=d]");
reducer("var", ["variance"], "Variance (ddof=1 pour l'échantillon).", (v, k) => E.stat.variance(v, k.optInt("ddof", 0)), ["ddof"], "[axis=n] [ddof=d]");
reducer("min", ["amin", "plus-petit"], "Plus petite valeur (nan si une valeur est nan).", E.stat.min);
reducer("max", ["amax", "plus-grand"], "Plus grande valeur (nan si une valeur est nan).", E.stat.max);
reducer("ptp", ["etendue"], "Étendue : max − min.", E.stat.ptp);
reducer("argmin", ["indice-min"], "Indice de la plus petite valeur (dans le tableau aplati sans axe).", E.stat.argmin);
reducer("argmax", ["indice-max"], "Indice de la plus grande valeur (dans le tableau aplati sans axe).", E.stat.argmax);
reducer("count_nonzero", ["compter-non-nuls"], "Nombre de valeurs non nulles.", E.stat.count);
reducer("nansum", ["somme-sans-nan"], "Somme en ignorant les nan.", (v) => E.stat.sum(E.dropNaN(v)));
reducer("nanmean", ["moyenne-sans-nan"], "Moyenne en ignorant les nan.", (v) => E.stat.mean(E.dropNaN(v)));
reducer("nanmin", ["min-sans-nan"], "Plus petite valeur en ignorant les nan.", (v) => E.stat.min(E.dropNaN(v)));
reducer("nanmax", ["max-sans-nan"], "Plus grande valeur en ignorant les nan.", (v) => E.stat.max(E.dropNaN(v)));
for (const [name, fr, summary, f] of [["any", ["au-moins-un"], "true si au moins une valeur est non nulle", E.stat.any], ["all", ["tous"], "true si toutes les valeurs sont non nulles", E.stat.all]] as const) {
  add(G5, name, [...fr], `${R} ${A} ${AX}`, `${summary} ; avec un axe, un tableau de 1/0 (numpy.${name}).`, 2, 2, (k) => {
    const ax = k.axis(null), r = E.reduce(k.arr(0), ax, f);
    if (ax === null) k.outText(r.data[0] === 1 ? "true" : "false"); else k.out(r);
  }, ["axis"]);
}
add(G5, "percentile", ["centile"], `${R} ${A} q ${AX}`, "Percentile q (de 0 à 100), interpolation linéaire (numpy.percentile).", 3, 3, (k) => { const q = k.num(1, "q"); k.out(E.reduce(k.arr(0), k.axis(null), (v) => E.stat.quantile(v, q / 100))); }, ["axis"]);
add(G5, "quantile", ["quantile-valeur"], `${R} ${A} q ${AX}`, "Quantile q (de 0 à 1), interpolation linéaire (numpy.quantile).", 3, 3, (k) => { const q = k.num(1, "q"); k.out(E.reduce(k.arr(0), k.axis(null), (v) => E.stat.quantile(v, q))); }, ["axis"]);
add(G5, "average", ["moyenne-ponderee"], `${R} ${A} ["poids"] ${AX}`, "Moyenne pondérée : poids de même forme que le tableau, ou un vecteur le long de l'axe (numpy.average).", 2, 3, (k) => {
  const a = k.arr(0), ax = k.axis(null);
  if (!k.has(1)) { k.out(E.reduce(a, ax, E.stat.mean)); return; }
  const w = k.arr(1, "Les poids"), sameShape = w.shape.length === a.shape.length && w.shape.every((n, i) => n === a.shape[i]);
  if (ax === null) {
    if (!sameShape) k.c.fail("average : sans axe, les poids doivent avoir la même forme que le tableau.");
    const sw = E.stat.sum(w.data); if (sw === 0) k.c.fail("average : la somme des poids vaut zéro."); k.outNum(E.stat.sum(a.data.map((x, i) => x * w.data[i])) / sw); return;
  }
  const kk = E.normAxis(ax, a.shape.length);
  if (sameShape) { k.out(E.binary(E.reduce(E.binary(a, w, (x, y) => x * y), kk, E.stat.sum), E.reduce(w, kk, E.stat.sum), (x, y) => x / y)); return; }
  if (w.shape.length !== 1 || w.data.length !== a.shape[kk]) k.c.fail("average : les poids doivent avoir la même forme que le tableau ou la longueur de l'axe.");
  const sw = E.stat.sum(w.data); if (sw === 0) k.c.fail("average : la somme des poids vaut zéro.");
  k.out(E.reduce(a, kk, (v) => E.stat.sum(v.map((x, i) => x * w.data[i])) / sw));
}, ["axis"]);
const cum = (name: string, fr: string[], summary: string, f: (acc: number, x: number) => number): void => add(G5, name, fr, `${R} ${A} ${AX}`, `${summary} (numpy.${name} ; sans axe, le tableau est aplati).`, 2, 2, (k) => k.out(E.alongOrFlat(k.arr(0), k.axis(null), (v) => E.cumulate(v, f))), ["axis"]);
cum("cumsum", ["somme-cumulee"], "Sommes cumulées", (a, x) => a + x);
cum("cumprod", ["produit-cumule"], "Produits cumulés", (a, x) => a * x);
add(G5, "diff", ["differences"], `${R} ${A} [n] [axis=n]`, "Différences entre éléments consécutifs (n fois), le long du dernier axe par défaut (numpy.diff).", 2, 3, (k) => k.out(E.diff(k.arr(0), k.has(1) ? k.int(1, "n") : 1, k.axis(-1) ?? -1)), ["axis"]);
add(G5, "cov", ["covariance"], `${R} ${A} ["y"] [ddof=d]`, "Matrice de covariance (une variable par ligne, ddof=1) (numpy.cov).", 2, 3, (k) => k.out(L.cov(k.arr(0), k.has(1) ? k.arr(1, "y") : undefined, k.optInt("ddof", 1))), ["ddof"]);
add(G5, "corrcoef", ["correlation"], `${R} ${A} ["y"]`, "Coefficients de corrélation de Pearson (une variable par ligne) (numpy.corrcoef).", 2, 3, (k) => k.out(L.corrcoef(k.arr(0), k.has(1) ? k.arr(1, "y") : undefined)));

// ───────────────────────────── tri, ensembles, comptage ─────────────────────────────
const G6 = "Tri, ensembles et comptage";
add(G6, "sort", ["trier"], `${R} ${A} ${AX}`, "Trie par ordre croissant le long du dernier axe (axis=none : tableau aplati) ; nan à la fin (numpy.sort).", 2, 2, (k) => k.out(E.sortArray(k.arr(0), k.axis(-1))), ["axis"]);
add(G6, "argsort", ["indices-tri"], `${R} ${A} ${AX}`, "Indices qui trient le tableau (tri stable) (numpy.argsort).", 2, 2, (k) => k.out(E.argsortArray(k.arr(0), k.axis(-1))), ["axis"]);
add(G6, "unique", ["valeurs-uniques"], `${R} ${A}`, "Valeurs distinctes, triées (numpy.unique).", 2, 2, (k) => k.out(E.uniqueValues(k.arr(0))));
add(G6, "unique_counts", ["compter-uniques"], `"Valeurs" "Effectifs" ${A}`, "Valeurs distinctes triées et nombre d'occurrences de chacune (numpy.unique(return_counts=True)).", 3, 3, (k) => { const r = E.uniqueCounts(k.arr(0)); k.out(r.values, 0); k.out(r.counts, 1); }, [], 2);
add(G6, "searchsorted", ["chercher-trie"], `${R} "Trié" "valeurs" [side=left]`, "Position où insérer chaque valeur pour garder le vecteur trié ; side=right place après les égaux.", 3, 3, (k) => { const side = (k.opt("side") ?? "left").toLowerCase(); if (!/^(left|right|gauche|droite)$/.test(side)) k.c.fail("side doit valoir left ou right."); k.out(E.searchsorted(k.arr(0, "Le tableau trié"), k.arr(1, "Les valeurs"), /^(right|droite)$/.test(side))); }, ["side"]);
add(G6, "isin", ["est-dans"], `${R} ${A} "ensemble"`, "1 pour chaque élément présent dans l'ensemble (numpy.isin).", 3, 3, (k) => k.out(E.isin(k.arr(0), k.arr(1, "L'ensemble"))));
add(G6, "union1d", ["union-tableaux"], `${R} "A" "B"`, "Union triée sans doublon.", 3, 3, (k) => k.out(E.union1d(k.arr(0, "A"), k.arr(1, "B"))));
add(G6, "intersect1d", ["intersection-tableaux"], `${R} "A" "B"`, "Valeurs communes, triées sans doublon.", 3, 3, (k) => k.out(E.intersect1d(k.arr(0, "A"), k.arr(1, "B"))));
add(G6, "setdiff1d", ["difference-tableaux"], `${R} "A" "B"`, "Valeurs de A absentes de B, triées sans doublon.", 3, 3, (k) => k.out(E.setdiff1d(k.arr(0, "A"), k.arr(1, "B"))));
add(G6, "bincount", ["compter-entiers"], `${R} ${A} [minlength=n]`, "Nombre d'occurrences de chaque entier 0, 1, 2… (numpy.bincount).", 2, 2, (k) => k.out(E.bincount(k.arr(0), k.optInt("minlength", 0))), ["minlength"]);
add(G6, "histogram", ["histogramme"], `"Effectifs" "Bornes" ${A} classes [min max]`, "Histogramme : effectifs par classe et bornes des classes ; plage = min..max des données par défaut (numpy.histogram).", 4, 6, (k) => {
  const h = E.histogram(k.arr(0), k.int(1, "Le nombre de classes"), k.has(2) ? k.num(2, "min") : undefined, k.has(3) ? k.num(3, "max") : undefined); k.out(h.counts, 0); k.out(h.edges, 1);
}, [], 2);

// ───────────────────────────── algèbre linéaire ─────────────────────────────
const G7 = "Algèbre linéaire";
add(G7, "dot", ["produit-point"], `${R} "A" "B"`, "Produit scalaire (vecteurs) ou matriciel (matrices) (numpy.dot).", 3, 3, (k) => k.out(L.dot(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "matmul", ["produit-matriciel"], `${R} "A" "B"`, "Produit matriciel A @ B, avec diffusion des dimensions de tête (numpy.matmul).", 3, 3, (k) => k.out(L.matmul(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "inner", ["produit-interne"], `${R} "A" "B"`, "Produit interne sur le dernier axe (numpy.inner).", 3, 3, (k) => k.out(L.inner(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "outer", ["produit-externe"], `${R} "A" "B"`, "Produit externe de deux vecteurs : matrice des A[i]·B[j] (numpy.outer).", 3, 3, (k) => k.out(L.outer(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "cross", ["produit-croise"], `${R} "A" "B"`, "Produit vectoriel de vecteurs à 3 composantes (numpy.cross).", 3, 3, (k) => k.out(L.cross(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "kron", ["produit-kronecker"], `${R} "A" "B"`, "Produit de Kronecker (vecteurs et matrices) (numpy.kron).", 3, 3, (k) => k.out(L.kron(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "trace", ["trace-matrice"], `${R} ${A} [k=d]`, "Somme de la diagonale d (numpy.trace).", 2, 2, (k) => k.out(L.trace(k.arr(0), k.optInt("offset", 0))), ["offset"]);
add(G7, "det", ["determinant"], `${R} ${A}`, "Déterminant d'une matrice carrée (numpy.linalg.det).", 2, 2, (k) => k.out(L.det(k.arr(0))));
add(G7, "inv", ["inverse"], `${R} ${A}`, "Inverse d'une matrice carrée ; erreur si elle est singulière (numpy.linalg.inv).", 2, 2, (k) => k.out(L.inv(k.arr(0))));
add(G7, "solve", ["resoudre-systeme"], `${R} "A" "B"`, "Résout A·x = B (B vecteur ou matrice) (numpy.linalg.solve).", 3, 3, (k) => k.out(L.solve(k.arr(0, "A"), k.arr(1, "B"))));
add(G7, "matrix_power", ["puissance-matrice"], `${R} ${A} n`, "Puissance entière d'une matrice carrée ; n négatif utilise l'inverse (-1024 à 1024).", 3, 3, (k) => k.out(L.matrixPower(k.arr(0), k.int(1, "n"))));
add(G7, "matrix_rank", ["rang-matrice"], `${R} ${A}`, "Rang d'une matrice (par valeurs singulières, comme NumPy).", 2, 2, (k) => k.outNum(L.matrixRank(k.arr(0))));
add(G7, "norm", ["norme"], `${R} ${A} [ord=x] [axis=n]`, "Norme : euclidienne/Frobenius par défaut ; ord = 1, 2, inf, -inf, 0, p, fro, nuc ; avec axis, norme de chaque vecteur (numpy.linalg.norm).", 2, 2, (k) => {
  const raw = k.opt("ord"), ord = raw === undefined ? null : /^(fro|nuc)$/i.test(raw) ? (raw.toLowerCase() as "fro" | "nuc") : /^(inf|infini|\+inf)$/i.test(raw) ? Infinity : /^(-inf|-infini)$/i.test(raw) ? -Infinity : Number(raw);
  if (typeof ord === "number" && !Number.isFinite(ord) && Math.abs(ord) !== Infinity) k.c.fail("norm : ord doit être un nombre, inf, -inf, fro ou nuc.");
  k.out(L.norm(k.arr(0), ord, k.axis(null)));
}, ["ord", "axis"]);
add(G7, "cholesky", ["decomposition-cholesky"], `${R} ${A}`, "Facteur triangulaire inférieur L tel que A = L·Lᵀ (matrice symétrique définie positive).", 2, 2, (k) => k.out(L.cholesky(k.arr(0))));
add(G7, "qr", ["decomposition-qr"], `"Q" "R" ${A}`, "Décomposition A = Q·R (mode réduit : Q m×k, R k×n ; mêmes signes que LAPACK).", 3, 3, (k) => { const d = L.qr(k.arr(0)); k.out(d.q, 0); k.out(d.r, 1); }, [], 2);
add(G7, "eigh", ["valeurs-propres"], `"Valeurs" "Vecteurs" ${A}`, "Valeurs propres (croissantes) et vecteurs propres (en colonnes) d'une matrice symétrique ; le signe des vecteurs est arbitraire.", 3, 3, (k) => { const d = L.eigh(k.arr(0)); k.out(d.values, 0); k.out(d.vectors, 1); }, [], 2);
add(G7, "svd", ["valeurs-singulieres"], `"U" "S" "Vt" ${A}`, "Décomposition en valeurs singulières réduite : A = U·diag(S)·Vt, S décroissantes (numpy.linalg.svd, full_matrices=False).", 4, 4, (k) => { const d = L.svd(k.arr(0)); k.out(d.u, 0); k.out(d.s, 1); k.out(d.vt, 2); }, [], 3);
add(G7, "pinv", ["pseudo-inverse"], `${R} ${A}`, "Pseudo-inverse de Moore-Penrose (numpy.linalg.pinv).", 2, 2, (k) => k.out(L.pinv(k.arr(0))));
add(G7, "lstsq", ["moindres-carres"], `${R} "A" "B"`, "Solution x de A·x ≈ B au sens des moindres carrés (numpy.linalg.lstsq, solution seule).", 3, 3, (k) => k.out(L.lstsq(k.arr(0, "A"), k.arr(1, "B"))));

// ───────────────────────────── polynômes et analyse numérique ─────────────────────────────
const G8 = "Polynômes et analyse numérique";
add(G8, "polyfit", ["ajuster-polynome"], `${R} "x" "y" degré`, "Coefficients du polynôme de degré donné qui approche (x, y) au sens des moindres carrés, puissance la plus haute en premier.", 4, 4, (k) => k.out(L.polyfit(k.arr(0, "x"), k.arr(1, "y"), k.int(2, "Le degré"))));
add(G8, "polyval", ["evaluer-polynome"], `${R} "coefficients" "x"`, "Valeur du polynôme (coefficients, puissance la plus haute en premier) en chaque x.", 3, 3, (k) => k.out(E.polyval(k.arr(0, "Les coefficients"), k.arr(1, "x"))));
add(G8, "interp", ["interpoler"], `${R} "x" "xp" "fp"`, "Interpolation linéaire de la courbe (xp croissant, fp) aux abscisses x ; constante hors de xp (numpy.interp).", 4, 4, (k) => k.out(E.interp(k.arr(0, "x"), k.arr(1, "xp"), k.arr(2, "fp"))));
add(G8, "trapezoid", ["trapz", "integrer-trapezes"], `${R} "y" ["x"] [dx=h]`, "Intégrale par la méthode des trapèzes (pas dx = 1 par défaut, ou abscisses x).", 2, 3, (k) => k.out(E.trapezoid(k.arr(0, "y"), k.has(1) ? k.arr(1, "x") : undefined, k.optNum("dx", 1))), ["dx"]);
add(G8, "gradient", ["derivee-numerique"], `${R} "f" [pas]`, "Dérivée numérique d'un vecteur (différences centrées, bords d'ordre 1) (numpy.gradient).", 2, 3, (k) => k.out(E.gradient(k.arr(0, "f"), k.has(1) ? k.num(1, "Le pas") : 1)));
add(G8, "convolve", ["convoluer"], `${R} "a" "v" [mode=full]`, "Convolution discrète de deux vecteurs ; mode = full, same ou valid (numpy.convolve).", 3, 3, (k) => k.out(E.convolve(k.arr(0, "a"), k.arr(1, "v"), (k.opt("mode") ?? "full").toLowerCase())), ["mode"]);

// ───────────────────────────── branchement sur le catalogue intégré ─────────────────────────────
export const NUMLIB_COMMANDS: CommandDef[] = NUMLIB_ENTRIES.map((e) => ({
  id: e.id, names: [e.id, `numlib-${e.py.replaceAll("_", "-")}`], category: NUMLIB_CATEGORY, usage: e.usage, summary: e.summary,
  run(c: CommandContext): void {
    try { e.run(new Call(c, e)); } catch (error) { if (error instanceof E.NumDomainError) c.fail(error.message); throw error; }
  },
}));
