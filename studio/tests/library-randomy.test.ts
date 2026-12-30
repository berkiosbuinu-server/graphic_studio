// Bibliothèque « randomy » (libraries-repo/libraries/randomy.bkl) : clone du module random de Python.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const raw = JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/randomy.bkl", import.meta.url), "utf8"));
const check = validateLibrary(raw);
const randomy = check.library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string | string[], initial: Record<string, string> = {}) {
  const notes = setActiveLibraries([randomy], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    return { result: runComponentScriptSource(`quand clic\n${body}`, "click", host), values, notes };
  } finally { clearActiveLibraries(); }
}
const val = (lines: string | string[], name = "$r", initial: Record<string, string> = {}) => run(lines, initial).values.get(name);

test("randomy est valide : 30 commandes, aucune permission, noms en 4 langues", () => {
  assert.equal(check.ok, true, check.errors.join("\n"));
  assert.equal(randomy.id, "randomy"); assert.equal(randomy.commands.length, 30);
  assert.deepEqual(randomy.permissions, []);
  assert.deepEqual(inferPermissions(randomy.commands.flatMap((c) => c.body)), []);
  for (const c of randomy.commands) { assert.equal(c.names.length, 4, `${c.id} : fr/en/es/sw attendus`); assert.ok(c.names[0].length > 1); }
});

test("couvre toute l'API publique de random (Python 3.12) sous son nom Python", () => {
  const python = ["seed", "getstate", "setstate", "random", "getrandbits", "randbytes", "randrange", "randint", "choice", "choices", "shuffle", "sample", "uniform", "triangular", "binomialvariate", "betavariate", "expovariate", "gammavariate", "gauss", "lognormvariate", "normalvariate", "vonmisesvariate", "paretovariate", "weibullvariate"];
  const names = new Set(randomy.commands.flatMap((c) => c.names));
  for (const n of python) assert.ok(names.has(n), `random.${n} manque`);
});

test("le seul nom en conflit avec BERKIOS CODE est « random » (accessible par randomy.random ou hasard)", () => {
  const notes = run("seed 1").notes;
  assert.equal(notes.length, 1, notes.join("\n"));
  assert.match(notes[0], /random/);
  assert.equal(val(["randomy.seed 42", 'randomy.random "$r"']), "0.6394267984578837");
  assert.equal(val(["graine 42", 'hasard "$r"']), "0.6394267984578837");
});

test("mêmes tirages que Python avec les noms Python", () => {
  assert.equal(val(["seed 5", 'randint "$r" 1 6']), "5");
  assert.equal(val(["seed 9", 'shuffle "$l"'], "$l", { $l: "0, 1, 2, 3, 4, 5, 6, 7, 8, 9" }), "9, 8, 3, 2, 0, 6, 1, 4, 5, 7");
  assert.equal(val(["seed 11", 'choices "$r" "a, b, c, d, e" 8 "1, 2, 3, 0, 5"']), "c, e, e, c, c, e, b, c");
  assert.equal(val(["seed 7", 'choice "$r" "pomme, poire, kiwi"']), "poire");
  assert.equal(val(["seed 1", 'getrandbits "$r" 8']), "34");
  assert.equal(val(["seed 1", 'randbytes "$r" 4']), "f5b16522");
  assert.equal(val(["seed 3", 'binomialvariate "$r" 10 0.3']), "3");
  assert.equal(val(["seed 9", 'sample "$r" "1, 2, 3, 4, 5, 6, 7, 8, 9, 10" 3']), "8, 6, 5");
});

test("noms français, espagnols et swahilis : mêmes résultats que le nom Python", () => {
  const ref = val(["seed 5", 'randint "$r" 1 20']);
  assert.equal(val(["graine 5", 'entier-hasard "$r" 1 20']), ref);
  assert.equal(val(["semilla 5", 'entero-aleatorio "$r" 1 20']), ref);
  assert.equal(val(["mbegu 5", 'kamili-nasibu "$r" 1 20']), ref);
  assert.equal(val(["graine 8", 'choix "$r" "x, y, z"']), val(["seed 8", 'choice "$r" "x, y, z"']));
});

test("getstate / setstate, randrange à 1, 2 et 3 arguments, arguments facultatifs", () => {
  const r = run(["seed 123", 'getstate "$e"', 'random "$a"', 'setstate "$e"', 'randomy.random "$b"']);
  assert.ok(Number(r.values.get("$a")) >= 1 && Number(r.values.get("$a")) <= 100, "« random » nu reste la commande intégrée (entier 1 à 100)");
  assert.equal(val(["seed 7", 'randrange "$r" 10']), val(["seed 7", 'entier-sous "$r" 10']));
  assert.equal(val(["seed 7", 'randrange "$r" 5 50 5']) !== undefined, true);
  assert.match(val(["seed", 'randint "$r" 1 3']) ?? "", /^[123]$/);
  assert.match(val('token_hex "$r" 8')!, /^[0-9a-f]{16}$/);
  assert.equal(val(["seed 5", 'roll "$r" "2d6+3"']), "11");
  assert.ok(Number(val('permutation "$r" 5')!.split(", ").length) === 5);
});

test("erreurs : nombre d'arguments et domaine, comme les ValueError de Python", () => {
  const few = run('randint "$r" 1');
  assert.equal(few.result.ok, false); assert.match(few.result.error ?? "", /randint|argument/i);
  const empty = run('randint "$r" 9 1');
  assert.equal(empty.result.ok, false); assert.match(empty.result.error ?? "", /vide/);
  const big = run('sample "$r" "a, b" 5');
  assert.equal(big.result.ok, false); assert.match(big.result.error ?? "", /plus grand/);
});
