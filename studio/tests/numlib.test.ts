// numLib : moteur de tableaux N-D (équivalent de NumPy) — comparé aux résultats de NumPy (fixtures/numlib-reference.json,
// régénérées par `python3 scripts/gen-numlib-reference.py`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { NUMLIB_ENTRIES } from "../src/model/numlib-commands.ts";
import { formatArray, parseArray } from "../src/model/numlib-engine.ts";

const reference = JSON.parse(readFileSync(new URL("./fixtures/numlib-reference.json", import.meta.url), "utf8")) as { numpy: string; cases: { cmd: string; args: string[]; outs: number; expected: unknown }[] };

export function runLines(lines: string[], initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial)), errors: string[] = [];
  const host = {
    has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); },
    visibility: () => {}, open: () => {}, notify: (m: string, kind?: string) => { if (kind === "error") errors.push(m); },
  } as unknown as ScriptHost;
  const result = runComponentScriptSource(`quand clic\n${lines.map((l) => `  ${l}`).join("\n")}`, "click", host);
  return { values, errors, ok: result.ok };
}
const quoteArg = (a: string): string => (/^[A-Za-z_]+=/.test(a) ? a : `"${a}"`);

const decode = (x: unknown): unknown => (x === "nan" ? NaN : x === "inf" ? Infinity : x === "-inf" ? -Infinity : Array.isArray(x) ? x.map(decode) : x);
function sameNumber(actual: number, expected: number): boolean {
  if (Number.isNaN(expected)) return Number.isNaN(actual);
  if (!Number.isFinite(expected)) return actual === expected;
  return Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected));
}
function compare(actualText: string, expected: unknown, where: string): void {
  if (expected === "true" || expected === "false") { assert.equal(actualText, expected, where); return; }
  const parsed = parseArray(actualText).arr, flatExpected: number[] = [], shape: number[] = [];
  let probe: unknown = expected; while (Array.isArray(probe)) { shape.push(probe.length); probe = probe[0]; }
  const walk = (v: unknown): void => { if (Array.isArray(v)) v.forEach(walk); else flatExpected.push(v as number); };
  walk(expected);
  assert.deepEqual(parsed.shape, shape, `${where} : forme ${JSON.stringify(parsed.shape)} au lieu de ${JSON.stringify(shape)} (résultat « ${actualText} »)`);
  flatExpected.forEach((e, i) => assert.ok(sameNumber(parsed.data[i], e), `${where} : valeur ${i} = ${parsed.data[i]}, NumPy ${reference.numpy} donne ${e}`));
}

test(`numLib : ${reference.cases.length} résultats identiques à NumPy ${reference.numpy}`, () => {
  assert.ok(reference.cases.length > 300);
  for (const c of reference.cases) {
    const targets = Array.from({ length: c.outs }, (_, i) => `"$r${i}"`).join(" "), line = `np-${c.cmd.replaceAll("_", "-")} ${targets} ${c.args.map(quoteArg).join(" ")}`;
    const { values, errors } = runLines([line]);
    assert.deepEqual(errors, [], line);
    const expected = decode(c.expected);
    if (c.outs === 1) compare(values.get("$r0") ?? "", expected, line);
    else (expected as unknown[]).forEach((e, i) => compare(values.get(`$r${i}`) ?? "", e, `${line} (sortie ${i + 1})`));
  }
});

test("chaque commande numLib est couverte par au moins un cas NumPy ou un test dédié", () => {
  const covered = new Set(reference.cases.map((c) => c.cmd));
  const dedicated = new Set(["array", "setitem", "rand", "randn", "random_randint", "random_choice", "permutation", "eigh", "svd", "unique_counts", "trapz"]);
  for (const e of NUMLIB_ENTRIES) assert.ok(covered.has(e.py) || dedicated.has(e.py), `${e.py} sans test`);
});

test("lecture et écriture : texte, crochets, scalaires, nan/inf, une ligne, vide", () => {
  const rt = (t: string) => { const p = parseArray(t); return formatArray(p.arr, p.style); };
  assert.equal(rt("1, 2; 3, 4"), "1, 2; 3, 4");
  assert.equal(rt("1 2 3"), "1, 2, 3");
  assert.equal(rt("[[1,2],[3,4]]"), "[[1, 2], [3, 4]]");
  assert.equal(rt("1, 2, 3;"), "1, 2, 3;");            // une seule ligne : 2 dimensions conservées
  assert.deepEqual(parseArray("1, 2, 3;").arr.shape, [1, 3]);
  assert.deepEqual(parseArray("1; 2; 3").arr.shape, [3, 1]);
  assert.deepEqual(parseArray("5").arr.shape, []);
  assert.equal(rt("[]"), "[]");
  assert.equal(rt("[1, nan, inf, -inf, true]"), "[1, nan, inf, -inf, 1]");
  assert.equal(formatArray(parseArray("[[[1,2],[3,4]]]").arr), "[[[1, 2], [3, 4]]]");   // 3 dimensions : toujours des crochets
  assert.equal(rt("0.1"), "0.1");
  assert.equal(formatArray(parseArray("[0.30000000000000004]").arr), "0.3");
  for (const bad of ["", "1, a", "[1, 2", "[[1,2],[3]]", "1,2;3", "[1,2]]"]) assert.throws(() => parseArray(bad), `« ${bad} » doit être refusé`);
});

test("le style du premier tableau est conservé dans le résultat", () => {
  assert.equal(runLines(['np-add "$r" "[1,2]" "[10,20]"']).values.get("$r"), "[11, 22]");
  assert.equal(runLines(['np-add "$r" "1, 2" "10, 20"']).values.get("$r"), "11, 22");
  assert.equal(runLines(['np-transpose "$r" "[[1,2],[3,4]]"']).values.get("$r"), "[[1, 3], [2, 4]]");
  assert.equal(runLines(['np-reshape "$r" "1,2,3,4" "1,4"']).values.get("$r"), "1, 2, 3, 4;");
});

test("variables, composants et options en français", () => {
  const { values } = runLines(['set "$a" "1, 2; 3, 4"', 'np-sum "$s" "$a" axe=0', 'np-sum "$t" "$a"', 'set "$n" "1"', 'np-sum "$u" "$a" axis=$n', 'np-round "$v" "3.14159, 2.71828" decimales=2']);
  assert.equal(values.get("$s"), "4, 6"); assert.equal(values.get("$t"), "10"); assert.equal(values.get("$u"), "3, 7"); assert.equal(values.get("$v"), "3.14, 2.72");
});

test("setitem modifie la zone désignée (nombre ou tableau diffusé) en gardant le style", () => {
  assert.equal(runLines(['set "$a" "1, 2, 3; 4, 5, 6"', 'np-setitem "$a" "0, 1:3" "[9, 8]"']).values.get("$a"), "1, 9, 8; 4, 5, 6");
  assert.equal(runLines(['set "$a" "[[1,2],[3,4]]"', 'np-setitem "$a" ":, 0" 0']).values.get("$a"), "[[0, 2], [0, 4]]");
  assert.equal(runLines(['set "$a" "1, 2, 3, 4"', 'np-setitem "$a" "::2" "[10, 30]"']).values.get("$a"), "10, 2, 30, 4");
  assert.equal(runLines(['set "$a" "1, 2, 3"', 'np-setitem "$a" "5" 0']).ok, false);
});

test("décompositions : reconstruction de A (SVD, valeurs propres) et orthogonalité", () => {
  const A = "[[3,2,2],[2,3,-2]]";
  const { values } = runLines([`np-svd "$U" "$S" "$Vt" "${A}"`, 'np-diag "$D" "$S"', 'np-matmul "$UD" "$U" "$D"', 'np-matmul "$B" "$UD" "$Vt"', 'np-allclose "$ok" "$B" "[[3,2,2],[2,3,-2]]"']);
  assert.equal(values.get("$S"), "[5, 3]"); assert.equal(values.get("$ok"), "true");
  const eig = runLines(['np-eigh "$w" "$v" "[[2,1,0],[1,2,1],[0,1,2]]"', 'np-diag "$D" "$w"', 'np-matmul "$VD" "$v" "$D"', 'np-transpose "$Vt" "$v"', 'np-matmul "$B" "$VD" "$Vt"', 'np-allclose "$ok" "$B" "[[2,1,0],[1,2,1],[0,1,2]]"', 'np-matmul "$I" "$Vt" "$v"', 'np-allclose "$ok2" "$I" "[[1,0,0],[0,1,0],[0,0,1]]" atol=1e-9']);
  assert.equal(eig.values.get("$ok"), "true"); assert.equal(eig.values.get("$ok2"), "true");
  const w = parseArray(eig.values.get("$w")!).arr.data, ref = [2 - Math.SQRT2, 2, 2 + Math.SQRT2];
  w.forEach((x, i) => assert.ok(Math.abs(x - ref[i]) < 1e-9));
  const rank = runLines(['np-svd "$U" "$S" "$Vt" "[[1,2],[2,4],[3,6]]"', 'np-matmul "$G" "$U" "[[1,0],[0,0]]"']);
  assert.equal(rank.errors.length, 0);
});

test("générateur aléatoire : reproductible avec la graine de Randomy, formes et bornes", () => {
  const one = () => runLines(['graine-aleatoire 42', 'np-rand "$a" "2,3"', 'np-random-randint "$b" 5 10 "6"', 'np-permutation "$c" 5', 'np-random-choice "$d" "10,20,30" 4 replace=false']);  // la dernière ligne échoue volontairement
  const a = one(), b = one();
  assert.equal(a.errors.length, 1);
  assert.match(a.errors[0], /sans remise/);
  for (const k of ["$a", "$b", "$c"]) assert.equal(a.values.get(k), b.values.get(k), `${k} reproductible`);
  assert.deepEqual(parseArray(a.values.get("$a")!).arr.shape, [2, 3]);
  assert.ok(parseArray(a.values.get("$b")!).arr.data.every((x) => x >= 5 && x < 10));
  assert.deepEqual([...parseArray(a.values.get("$c")!).arr.data].sort(), [0, 1, 2, 3, 4]);
  assert.equal(a.ok, false, "4 tirages sans remise parmi 3 éléments : erreur");
  assert.equal(runLines(['np-random-choice "$d" "10,20,30" 3 replace=false']).ok, true);
  assert.deepEqual(parseArray(runLines(['np-randn "$z" "100"']).values.get("$z")!).arr.shape, [100]);
});

test("erreurs claires : dimensions, axes, singularité, options, syntaxe", () => {
  const fails = (line: string, re: RegExp) => { const r = runLines([line]); assert.equal(r.ok, false, line); assert.match(r.errors.join(" "), re, line); };
  fails('np-add "$r" "[1,2,3]" "[1,2]"', /incompatibles/);
  fails('np-sum "$r" "[[1,2]]" axis=2', /hors limites/);
  fails('np-inv "$r" "[[1,2],[2,4]]"', /singulière/);
  fails('np-matmul "$r" "[[1,2]]" "[[1,2]]"', /incompatibles/);
  fails('np-reshape "$r" "[1,2,3]" "2,2"', /remodeler/);
  fails('np-sum "$r" "[1,2]" couleur=1', /Option « couleur= » inconnue/);
  fails('np-sum "$r"', /Syntaxe/);
  fails('np-sum "$r" "[1,2]" "3" "4"', /Syntaxe/);
  fails('np-slice "$r" "[1,2,3]" "0:1:0"', /pas/);
  fails('np-slice "$r" "[1,2,3]" "5"', /hors limites/);
  fails('np-sum "$r" "1, x"', /n'est pas un nombre/);
  fails('np-cholesky "$r" "[[1,2],[2,1]]"', /définie positive/);
  fails('np-solve "$r" "[[1,2,3],[4,5,6]]" "[1,2]"', /carrée/);
  fails('np-min "$r" "[]"', /vide/);
  fails('np-zeros "$r" "1000,1000"', /trop grand/);
});

test("scénario complet : régression linéaire et statistiques d'une série", () => {
  const { values, ok } = runLines([
    'set "$x" "1, 2, 3, 4, 5"', 'set "$y" "2.2, 4.1, 6.2, 7.9, 10.1"',
    'np-polyfit "$p" "$x" "$y" 1', 'np-polyval "$fit" "$p" "$x"', 'np-subtract "$res" "$y" "$fit"', 'np-norm "$err" "$res"',
    'np-corrcoef "$r" "$x" "$y"', 'np-mean "$m" "$y"', 'np-percentile "$q" "$y" 50',
  ]);
  assert.equal(ok, true);
  const p = parseArray(values.get("$p")!).arr.data; assert.ok(Math.abs(p[0] - 1.96) < 1e-9 && Math.abs(p[1] - 0.22) < 1e-9, values.get("$p"));
  assert.equal(values.get("$m"), "6.1"); assert.equal(values.get("$q"), "6.2");
  assert.ok(parseArray(values.get("$r")!).arr.data[1] > 0.999);
});
