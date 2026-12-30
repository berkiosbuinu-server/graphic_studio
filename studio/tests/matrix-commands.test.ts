// v0.7.297 — catégorie « Matrices & vecteurs » : moteur et 31 commandes.
import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import * as mx from "../src/model/matrix-engine.ts";

const CATEGORY = "Matrices & vecteurs";

function run(lines: string | string[], initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
  };
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values };
}
const val = (line: string | string[], name = "$r", initial: Record<string, string> = {}) => run(line, initial).values.get(name);
function fails(line: string | string[], pattern: RegExp, initial: Record<string, string> = {}) {
  const r = run(line, initial);
  assert.equal(r.result.ok, false, "la commande aurait dû échouer");
  assert.match(r.result.error ?? "", pattern);
}

// ───────────────────────── moteur ─────────────────────────
test("lecture et écriture : matrices, vecteurs, erreurs de format", () => {
  assert.deepEqual(mx.parseMatrix("1, 2; 3, 4"), [[1, 2], [3, 4]]);
  assert.deepEqual(mx.parseMatrix("1 2\n3 4"), [[1, 2], [3, 4]]);
  assert.deepEqual(mx.parseVector("1; 2; 3"), [1, 2, 3]);
  assert.deepEqual(mx.parseVector("1.5, -2e1"), [1.5, -20]);
  assert.equal(mx.formatMatrix([[1, 2.5], [-0, 0.1 + 0.2]]), "1, 2.5; 0, 0.3");
  assert.throws(() => mx.parseMatrix("1, 2; 3"), /irrégulière/);
  assert.throws(() => mx.parseMatrix("1, a"), /pas un nombre/);
  assert.throws(() => mx.parseMatrix("1,5; 2"), /irrégulière/, "la virgule sépare les valeurs, elle n'est pas décimale");
  assert.throws(() => mx.parseMatrix("   "), /vide/);
  assert.throws(() => mx.parseVector("1, 2; 3, 4"), /seule ligne/);
  assert.throws(() => mx.filled(201, 1), /Dimensions/);
});

test("déterminant, inverse, rang, résolution : valeurs connues", () => {
  assert.equal(mx.formatNumber(mx.determinant([[1, 2], [3, 4]])), "-2");
  assert.equal(mx.formatNumber(mx.determinant([[2, 0, 1], [1, 3, 2], [1, 1, 1]])), "0");
  assert.equal(mx.formatNumber(mx.determinant([[0, 1], [1, 0]])), "-1", "échange de lignes : signe");
  assert.equal(mx.formatMatrix(mx.inverse([[4, 7], [2, 6]])), "0.6, -0.7; -0.2, 0.4");
  assert.throws(() => mx.inverse([[1, 2], [2, 4]]), /non inversible/);
  assert.equal(mx.rank([[1, 2, 3], [2, 4, 6], [1, 0, 1]]), 2);
  assert.equal(mx.rank([[0, 0], [0, 0]]), 0);
  assert.equal(mx.formatMatrix(mx.rref([[1, 2, 3], [4, 5, 6]]).matrix), "1, 0, -1; 0, 1, 2");
  assert.equal(mx.formatVector(mx.solve([[2, 1], [1, 3]], [3, 5])), "0.8, 1.4");
  assert.throws(() => mx.solve([[1, 1], [2, 2]], [1, 2]), /solution unique/);
});

test("produit, puissance, trace : cohérence algébrique", () => {
  const a = [[1, 2], [3, 4]], b = [[0, 1], [1, 0]];
  assert.equal(mx.formatMatrix(mx.multiply(a, b)), "2, 1; 4, 3");
  assert.equal(mx.formatMatrix(mx.multiply(a, mx.inverse(a))), "1, 0; 0, 1");
  assert.equal(mx.formatMatrix(mx.power([[1, 1], [1, 0]], 10)), "89, 55; 55, 34", "Fibonacci");
  assert.equal(mx.formatMatrix(mx.power(a, 0)), "1, 0; 0, 1");
  assert.equal(mx.formatMatrix(mx.power([[2, 0], [0, 4]], -1)), "0.5, 0; 0, 0.25");
  assert.equal(mx.trace(a), 5);
  assert.throws(() => mx.multiply([[1, 2, 3]], [[1, 2]]), /Produit impossible/);
  assert.throws(() => mx.trace([[1, 2, 3]]), /carrée/);
  assert.throws(() => mx.add([[1]], [[1, 2]]), /incompatibles/);
});

test("vecteurs : produit scalaire et vectoriel, normes, angle, projection", () => {
  assert.equal(mx.dot([1, 2, 3], [4, -5, 6]), 12);
  assert.deepEqual(mx.cross([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.deepEqual(mx.cross([2, 3, 4], [5, 6, 7]), [-3, 6, -3]);
  assert.equal(mx.norm([3, 4]), 5);
  assert.equal(mx.norm([1, -2, 3], 1), 6);
  assert.equal(mx.norm([1, -7, 3], Infinity), 7);
  assert.equal(mx.formatNumber(mx.norm([1e200, 1e200])), "1.41421356237e+200", "pas de dépassement intermédiaire");
  assert.equal(mx.formatNumber((mx.angle([1, 0], [1, 1]) * 180) / Math.PI), "45");
  assert.deepEqual(mx.project([3, 4], [1, 0]), [3, 0]);
  assert.equal(mx.distance([0, 0], [3, 4]), 5);
  assert.throws(() => mx.normalize([0, 0]), /nul/);
  assert.throws(() => mx.angle([0, 0], [1, 0]), /nul/);
  assert.throws(() => mx.dot([1, 2], [1]), /même taille/);
  assert.throws(() => mx.cross([1, 2], [3, 4]), /3 composantes/);
});

test("propriétés : symétrique, orthogonale, inversible…", () => {
  assert.ok(mx.hasProperty([[1, 2], [2, 1]], "symmetric"));
  assert.ok(!mx.hasProperty([[1, 2], [3, 1]], "symmetric"));
  assert.ok(mx.hasProperty([[0, -1], [1, 0]], "orthogonal"));
  assert.ok(mx.hasProperty([[2, 0], [0, 3]], "diagonal"));
  assert.ok(!mx.hasProperty([[1, 2], [2, 4]], "invertible"));
  assert.ok(!mx.hasProperty([[1, 2, 3]], "square"));
});

// ───────────────────────── commandes ─────────────────────────
test("commandes : résultats attendus en français et en anglais", () => {
  assert.equal(val('matrice-identite "$r" 3'), "1, 0, 0; 0, 1, 0; 0, 0, 1");
  assert.equal(val('matrix-zeros "$r" 2 2 7'), "7, 7; 7, 7");
  assert.equal(val('matrice-diagonale "$r" "1, 2, 3"'), "1, 0, 0; 0, 2, 0; 0, 0, 3");
  assert.equal(val('matrice-dimensions "$r" "1,2,3; 4,5,6"'), "2x3");
  assert.equal(val('matrice-transposee "$r" "1,2,3; 4,5,6"'), "1, 4; 2, 5; 3, 6");
  assert.equal(val('matrice-somme "$r" "1,2; 3,4" "10,20; 30,40"'), "11, 22; 33, 44");
  assert.equal(val('matrix-subtract "$r" "5,5" "1,2"'), "4, 3");
  assert.equal(val('matrice-produit "$r" "1,2; 3,4" "5; 6"'), "17; 39");
  assert.equal(val('matrice-echelle "$r" "1,2; 3,4" 0.5'), "0.5, 1; 1.5, 2");
  assert.equal(val('matrice-puissance "$r" "1,1; 1,0" 10'), "89, 55; 55, 34");
  assert.equal(val('matrice-determinant "$r" "1,2; 3,4"'), "-2");
  assert.equal(val('matrice-inverse "$r" "4,7; 2,6"'), "0.6, -0.7; -0.2, 0.4");
  assert.equal(val('matrice-trace "$r" "1,2; 3,4"'), "5");
  assert.equal(val('matrice-rang "$r" "1,2; 2,4"'), "1");
  assert.equal(val('matrice-echelonnee "$r" "1,2,3; 4,5,6"'), "1, 0, -1; 0, 1, 2");
  assert.equal(val('matrice-resoudre "$r" "2,1; 1,3" "3, 5"'), "0.8, 1.4");
  assert.equal(val('matrice-ligne "$r" "1,2; 3,4" 2'), "3, 4");
  assert.equal(val('matrix-column "$r" "1,2; 3,4" 2'), "2, 4");
  assert.equal(val('matrice-element "$r" "1,2; 3,4" 2 1'), "3");
  assert.equal(val('matrice-est "$r" "1,2; 2,1" symetrique'), "true");
  assert.equal(val('matrix-is "$r" "1,2; 3,1" symmetric'), "false");
});

test("commandes vectorielles", () => {
  assert.equal(val('vecteur-somme "$r" "1,2,3" "4,5,6"'), "5, 7, 9");
  assert.equal(val('vecteur-difference "$r" "4,5,6" "1,2,3"'), "3, 3, 3");
  assert.equal(val('vecteur-echelle "$r" "1,2,3" -2'), "-2, -4, -6");
  assert.equal(val('vecteur-produit-scalaire "$r" "1,2,3" "4,-5,6"'), "12");
  assert.equal(val('vecteur-produit-vectoriel "$r" "2,3,4" "5,6,7"'), "-3, 6, -3");
  assert.equal(val('vecteur-norme "$r" "3,4"'), "5");
  assert.equal(val('vecteur-norme "$r" "1,-7,3" inf'), "7");
  assert.equal(val('vecteur-normaliser "$r" "3,4"'), "0.6, 0.8");
  assert.equal(val('vecteur-angle "$r" "1,0" "0,1"'), "90");
  assert.equal(val('vector-angle "$r" "1,0" "0,1" radians'), "1.57079632679");
  assert.equal(val('vecteur-projection "$r" "3,4" "1,0"'), "3, 0");
  assert.equal(val('vecteur-distance "$r" "0,0" "3,4"'), "5");
});

test("les valeurs peuvent venir de composants ou de variables, et matrice-definir-element modifie en place", () => {
  assert.equal(val('matrice-produit "$r" "$a" "$b"', "$r", { $a: "1,2; 3,4", $b: "0,1; 1,0" }), "2, 1; 4, 3");
  assert.equal(val('matrice-definir-element "$m" 2 2 9', "$m", { $m: "1,2; 3,4" }), "1, 2; 3, 9");
  assert.equal(val(['set "$k" "3"', 'matrice-echelle "$r" "1,1" $k']), "3, 3");
});

test("erreurs : message clair, ligne du script, pas de plantage", () => {
  fails('matrice-inverse "$r" "1,2; 2,4"', /non inversible/);
  fails('matrice-determinant "$r" "1,2,3"', /carrée/);
  fails('matrice-produit "$r" "1,2,3" "1,2"', /Produit impossible/);
  fails('matrice-ligne "$r" "1,2; 3,4" 3', /entre 1 et 2/);
  fails('matrice-element "$r" "1,2; 3,4" 1 0', /entre 1 et 2/);
  fails('matrice-est "$r" "1,2; 3,4" bizarre', /Propriété inconnue/);
  fails('vecteur-angle "$r" "1,0" "0,1" gradians', /Unité d'angle/);
  fails('vecteur-normaliser "$r" "0,0"', /nul/);
  fails('matrice-identite "$r" 0', /taille/);
  fails('matrice-identite "$r" 2.5', /entier/);
  fails('matrice-puissance "$r" "1,2; 3,4" 5000', /exposant/);
  fails('matrice-determinant "$r" "1,2; x,4"', /pas un nombre/);
});

test("chacune des 31 commandes s'exécute avec des arguments valides (FR et EN)", () => {
  const A = '"1,2; 3,4"', B = '"0,1; 1,0"', U = '"1,2,3"', V = '"4,5,6"';
  const SAMPLE: Record<string, string[]> = {
    "mx-identity": ['"$r"', "3"], "mx-zeros": ['"$r"', "2", "3"], "mx-diag": ['"$r"', U], "mx-size": ['"$r"', A], "mx-transpose": ['"$r"', A], "mx-add": ['"$r"', A, B], "mx-sub": ['"$r"', A, B],
    "mx-mul": ['"$r"', A, B], "mx-scale": ['"$r"', A, "2"], "mx-pow": ['"$r"', A, "2"], "mx-det": ['"$r"', A], "mx-inv": ['"$r"', A], "mx-trace": ['"$r"', A], "mx-rank": ['"$r"', A], "mx-rref": ['"$r"', A],
    "mx-solve": ['"$r"', A, '"1, 2"'], "mx-row": ['"$r"', A, "1"], "mx-col": ['"$r"', A, "1"], "mx-get": ['"$r"', A, "1", "1"], "mx-set": ['"$m"', "1", "1", "5"], "mx-is": ['"$r"', A, "carree"],
    "vec-add": ['"$r"', U, V], "vec-sub": ['"$r"', U, V], "vec-scale": ['"$r"', U, "2"], "vec-dot": ['"$r"', U, V], "vec-cross": ['"$r"', U, V], "vec-norm": ['"$r"', U, "1"], "vec-normalize": ['"$r"', U],
    "vec-angle": ['"$r"', U, V, "radians"], "vec-project": ['"$r"', U, V], "vec-distance": ['"$r"', U, V],
  };
  const list = EXTRA_COMMANDS.filter((c) => c.category === CATEGORY);
  assert.deepEqual(list.map((c) => c.id).sort(), Object.keys(SAMPLE).sort());
  for (const cmd of list) for (const name of cmd.names) {
    const r = run(`${name} ${SAMPLE[cmd.id].join(" ")}`, { $m: "1,2; 3,4" });
    assert.ok(!r.result.error, `${name} : ${r.result.error}`);
  }
});
