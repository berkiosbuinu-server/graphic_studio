// Bibliothèque « numlib » (libraries-repo/libraries/numlib.bkl) : équivalent de NumPy.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";
import { NUMLIB_ENTRIES } from "../src/model/numlib-commands.ts";

const dir = new URL("../../libraries-repo/libraries/", import.meta.url);
const load = (f: string) => validateLibrary(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const check = load("numlib.bkl"), numlib = check.library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string[]) {
  const notes = setActiveLibraries([numlib], isBuiltin), values = new Map<string, string>(), errors: string[] = [];
  const host = { has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility: () => {}, open: () => {}, notify: (m: string, k?: string) => { if (k === "error") errors.push(m); } } as unknown as ScriptHost;
  try { const r = runComponentScriptSource(`quand clic\n${lines.map((l) => `  ${l}`).join("\n")}`, "click", host); return { values, errors, notes, ok: r.ok }; } finally { clearActiveLibraries(); }
}
const val = (line: string) => { const r = run([line]); assert.deepEqual(r.errors, [], line); return r.values.get("$r"); };

test("numlib est valide : une commande par entrée de la table, aucune permission", () => {
  assert.equal(check.ok, true, check.errors.join("\n"));
  assert.equal(numlib.id, "numlib"); assert.equal(numlib.commands.length, NUMLIB_ENTRIES.length);
  assert.deepEqual(numlib.permissions, []); assert.deepEqual(inferPermissions(numlib.commands.flatMap((c) => c.body)), []);
});

test("chaque commande a un nom utilisable sans qualification (aucune ambiguïté avec le noyau ni les autres bibliothèques)", () => {
  const others = new Set<string>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".bkl") && x !== "numlib.bkl")) for (const c of load(f).library!.commands) for (const n of c.names) others.add(n);
  const names = new Set<string>();
  for (const c of numlib.commands) {
    assert.ok(c.names.some((n) => !isBuiltin(n) && !others.has(n)), `${c.id} : aucun nom libre`);
    for (const n of c.names) { assert.ok(!names.has(n), `nom en double : ${n}`); names.add(n); }
  }
});

test("couvre l'API courante de NumPy sous son nom Python", () => {
  const numpy = ["array", "zeros", "ones", "full", "eye", "identity", "arange", "linspace", "logspace", "diag", "tril", "triu", "reshape", "ravel", "flatten", "transpose", "swapaxes", "expand_dims", "squeeze", "concatenate", "stack", "vstack", "hstack", "flip", "roll", "repeat", "tile", "delete",
    "take", "where", "argwhere", "abs", "sqrt", "exp", "log", "log10", "sin", "cos", "tan", "arcsin", "arccos", "arctan", "tanh", "floor", "ceil", "round", "around", "sign", "clip", "add", "subtract", "multiply", "divide", "floor_divide", "mod", "power", "maximum", "minimum", "equal", "greater", "less",
    "logical_and", "logical_or", "logical_not", "isnan", "isclose", "allclose", "array_equal", "sum", "prod", "mean", "median", "std", "var", "min", "max", "amin", "amax", "ptp", "argmin", "argmax", "cumsum", "cumprod", "diff", "percentile", "quantile", "average", "any", "all", "count_nonzero",
    "nansum", "nanmean", "sort", "argsort", "unique", "searchsorted", "isin", "union1d", "intersect1d", "setdiff1d", "bincount", "histogram", "dot", "matmul", "inner", "outer", "cross", "kron", "trace", "det", "inv", "solve", "matrix_power", "matrix_rank", "norm", "cholesky", "qr", "eigh", "svd", "pinv", "lstsq",
    "polyfit", "polyval", "interp", "trapz", "gradient", "convolve", "cov", "corrcoef", "shape", "ndim", "size", "rand", "randn", "permutation"];
  const names = new Set(numlib.commands.flatMap((c) => c.names));
  for (const n of numpy) assert.ok(names.has(n), `${n} manque`);
});

test("les noms NumPy, français et alias np_ donnent le même résultat que la commande intégrée np-*", () => {
  assert.equal(val('np_sum "$r" "1, 2; 3, 4" axis=0'), "4, 6");
  assert.equal(val('numlib.sum "$r" "1, 2; 3, 4" axis=0'), "4, 6");
  assert.equal(val('somme-np "$r" "1, 2; 3, 4" axe=1'), "3, 7");
  assert.equal(val('reshape "$r" "1,2,3,4,5,6" "2,-1"'), "1, 2, 3; 4, 5, 6");
  assert.equal(val('remodeler "$r" "[1,2,3,4]" "2,2"'), "[[1, 2], [3, 4]]");
  assert.equal(val('linspace "$r" 0 1 5'), "0, 0.25, 0.5, 0.75, 1");
  assert.equal(val('arange "$r" 2 10 3'), "2, 5, 8");
  assert.equal(val('slice "$r" "[[1,2,3],[4,5,6]]" "::-1, 0:2"'), "[[4, 5], [1, 2]]");
  assert.equal(val('det "$r" "4,7;2,6"'), "10");
  assert.equal(val('inv "$r" "4,7;2,6"'), "0.6, -0.7; -0.2, 0.4");
  assert.equal(val('solve "$r" "2,1;1,3" "3,5"'), "0.8, 1.4");
  assert.equal(val('dot "$r" "1,2,3" "4,5,6"'), "32");
  assert.equal(val('matmul "$r" "1,2;3,4" "5,6;7,8"'), "19, 22; 43, 50");
  assert.equal(val('mean "$r" "2, 4, 9"'), "5");   // `mean` n'est pas une commande intégrée
  assert.equal(val('np-mean "$r" "2, 4, 9"'), "5");
  assert.equal(val('moyenne-ponderee-np "$r" "1, 2, 3" "3, 2, 1"'), "1.66666666667");
});

test("les options comptent dans maxArgs ; une erreur d'usage affiche la syntaxe NumPy", () => {
  assert.equal(val('std "$r" "1,2,3,4" ddof=1'), "1.29099444874");
  const bad = run(['std "$r" "1,2,3,4" ddof=1 axis=0 extra=1 plus']);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(" "), /Syntaxe : std/);
});

test("plusieurs sorties et mise en place par la bibliothèque", () => {
  const r = run(['qr "$Q" "$R" "[[1,2],[3,4],[5,6]]"', 'unique_counts "$v" "$n" "3,1,3,2,3"', 'set "$a" "1, 2, 3"', 'setitem "$a" "0" 7']);
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.get("$n"), "1, 1, 3"); assert.equal(r.values.get("$v"), "1, 2, 3"); assert.equal(r.values.get("$a"), "7, 2, 3");
});
