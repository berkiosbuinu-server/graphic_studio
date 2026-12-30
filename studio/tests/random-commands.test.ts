// v0.7.288 — moteur aléatoire « Randomy » et 50 commandes « Génération aléatoire ».
// Les valeurs de référence viennent de CPython 3.13 (random.seed(n) puis les mêmes appels) : mêmes graines, mêmes tirages.
import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { PyRandom, RandomDomainError, sha512 } from "../src/model/random-engine.ts";

const CATEGORY = "Génération aléatoire";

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
const val = (lines: string | string[], name = "$r", initial: Record<string, string> = {}) => run(lines, initial).values.get(name);
function fails(lines: string | string[], pattern: RegExp, initial: Record<string, string> = {}) {
  const r = run(lines, initial);
  assert.equal(r.result.ok, false, "la commande aurait dû échouer");
  assert.match(r.result.error ?? "", pattern);
}
const seeded = (seed: number | string, line: string, name = "$r") => val([`graine-aleatoire ${typeof seed === "string" ? `"${seed}"` : seed}`, line], name);

// ───────────────────────── moteur : parité avec CPython ─────────────────────────
test("le moteur reproduit random.seed(n) de CPython (entier, grand entier, négatif, texte)", () => {
  let r = new PyRandom(42);
  assert.deepEqual([r.random(), r.random()], [0.6394267984578837, 0.025010755222666936]);
  r = new PyRandom("bonjour");
  assert.equal(r.random(), 0.24208264031790416);
  assert.equal(new PyRandom(-42).random(), new PyRandom(42).random(), "random.seed(-n) = random.seed(n)");
  assert.equal(new PyRandom(2n ** 70n + 12345n).random(), 0.9602803546023011);
});

test("randint, shuffle, sample, choices, getrandbits, randbytes : mêmes suites que Python", () => {
  let r = new PyRandom(5);
  assert.deepEqual(Array.from({ length: 10 }, () => r.randint(1, 6)), [5, 3, 6, 3, 6, 6, 6, 5, 1, 4]);
  r = new PyRandom(9); const l = [...Array(10).keys()]; r.shuffle(l);
  assert.deepEqual(l, [9, 8, 3, 2, 0, 6, 1, 4, 5, 7]);
  r = new PyRandom(9);
  assert.deepEqual(r.sample(Array.from({ length: 49 }, (_, i) => i + 1), 6), [30, 40, 24, 18, 9, 12]);
  r = new PyRandom(11);
  assert.deepEqual(r.choices([..."abcde"], 8, [1, 2, 3, 0, 5]), ["c", "e", "e", "c", "c", "e", "b", "c"]);
  r = new PyRandom(1);
  assert.equal(r.getrandbits(8), 34n); assert.equal(r.getrandbits(100), 1014299936676848455987150411850n);
  assert.equal(Buffer.from(new PyRandom(1).randbytes(4)).toString("hex"), "f5b16522");
});

test("lois de probabilité : gauss, binomialvariate et SHA-512 (graine texte)", () => {
  const r = new PyRandom(3);
  assert.ok(Math.abs(r.gauss(0, 1) - 0.09470803828730423) < 1e-12);
  assert.ok(Math.abs(r.gauss(0, 1) - 1.2500243810835503) < 1e-12);
  const b = new PyRandom(3);
  assert.deepEqual([b.binomialvariate(10, 0.3), b.binomialvariate(1000, 0.4)], [3, 406]);
  assert.equal(Buffer.from(sha512(new TextEncoder().encode("abc"))).toString("hex").slice(0, 32), "ddaf35a193617abacc417349ae204131");
});

test("getState / setState rejouent exactement la suite, y compris la valeur gaussienne en attente", () => {
  const r = new PyRandom(77); r.gauss();
  const state = r.getState();
  const a = [r.random(), r.gauss(), r.randint(1, 1000)];
  r.setState(state);
  assert.deepEqual([r.random(), r.gauss(), r.randint(1, 1000)], a);
  assert.throws(() => r.setState("n'importe quoi"), RandomDomainError);
});

test("erreurs de domaine : intervalle vide, échantillon trop grand, poids invalides", () => {
  const r = new PyRandom(1);
  assert.throws(() => r.randint(5, 1), /vide/);
  assert.throws(() => r.randrange(0, 10, 0), /nul/);
  assert.throws(() => r.sample([1, 2], 3), /plus grand/);
  assert.throws(() => r.choice([]), /vide/);
  assert.throws(() => r.choices(["a"], 1, [0]), /poids/);
  assert.throws(() => r.gammavariate(0, 1), /gammavariate/);
});

// ───────────────────────── catalogue ─────────────────────────
test("la catégorie « Génération aléatoire » compte exactement 50 commandes, avec alias français et anglais", () => {
  const list = EXTRA_COMMANDS.filter((c) => c.category === CATEGORY);
  assert.equal(list.length, 50);
  for (const c of list) { assert.equal(c.names.length, 2, c.id); assert.match(c.id, /^rnd-/); }
});

// ───────────────────────── commandes : reproductibilité et sémantique Python ─────────────────────────
test("graine-aleatoire 42 : flottant-aleatoire donne les valeurs de random.seed(42)", () => {
  const r = run(["graine-aleatoire 42", 'flottant-aleatoire "$a"', 'random-float "$b"']);
  assert.equal(r.values.get("$a"), "0.6394267984578837");
  assert.equal(r.values.get("$b"), "0.025010755222666936");
});

test("même graine, mêmes tirages ; graine texte différente de la graine entière", () => {
  const a = ["graine-aleatoire 7", 'entier-aleatoire "$r" 1 1000000'], b = ["random-seed 7", 'random-int "$r" 1 1000000'];
  assert.equal(val(a), val(b));
  assert.notEqual(seeded(7, 'flottant-aleatoire "$r"'), seeded("abc", 'flottant-aleatoire "$r"'));
  assert.equal(seeded("bonjour", 'flottant-aleatoire "$r"'), "0.24208264031790416");
});

test("entiers : randint, randrange (une, deux, trois formes), randbelow", () => {
  assert.equal(seeded(5, 'lancer-des "$r" "2d6+3"'), "11");
  assert.equal(val(["graine-aleatoire 7", 'choix-aleatoire "$c" "pomme, poire, kiwi"', 'intervalle-aleatoire "$p" 5 50 5', 'intervalle-aleatoire "$q" 10'], "$c"), "poire");
  assert.equal(val(["graine-aleatoire 7", 'choix-aleatoire "$c" "pomme, poire, kiwi"', 'intervalle-aleatoire "$p" 5 50 5', 'intervalle-aleatoire "$q" 10'], "$p"), "15");
  assert.equal(val(["graine-aleatoire 7", 'choix-aleatoire "$c" "pomme, poire, kiwi"', 'intervalle-aleatoire "$p" 5 50 5', 'intervalle-aleatoire "$q" 10'], "$q"), "6");
  fails('entier-aleatoire "$r" 5 1', /vide/);
  fails('entier-sous "$r" 0', /borne/i);
  fails('entier-aleatoire "$r" 1,5 3', /entier/);
});

test("listes : melanger-aleatoire, echantillon-aleatoire, choix-multiples-aleatoires (poids), loto, permutation, tirage sans remise", () => {
  assert.equal(val(["graine-aleatoire 9", 'melanger-aleatoire "$l"'], "$l", { $l: "0, 1, 2, 3, 4, 5, 6, 7, 8, 9" }), "9, 8, 3, 2, 0, 6, 1, 4, 5, 7");
  assert.equal(seeded(9, 'echantillon-intervalle "$r" 1 49 6'), "30, 40, 24, 18, 9, 12");
  assert.equal(val(["graine-aleatoire 11", 'choix-multiples-aleatoires "$r" "a, b, c, d, e" 8 "1, 2, 3, 0, 5"']), "c, e, e, c, c, e, b, c");
  assert.equal(seeded(2026, 'tirage-loto "$r" 6 49'), "7, 8, 21, 33, 42, 47");
  const perm = val('permutation-aleatoire "$r" 12')!.split(", ").map(Number).sort((a, b) => a - b);
  assert.deepEqual(perm, Array.from({ length: 12 }, (_, i) => i + 1));
  const r = run(["graine-aleatoire 3", 'tirer-element "$l" "$t"'], { $l: "a, b, c, d" });
  const rest = r.values.get("$l")!.split(", "), taken = r.values.get("$t")!;
  assert.equal(rest.length, 3); assert.ok(!rest.includes(taken)); assert.deepEqual([...rest, taken].sort(), ["a", "b", "c", "d"]);
  fails('tirer-element "$l" "$t"', /vide/, { $l: "" });
  fails('echantillon-aleatoire "$r" "a, b" 3', /plus grand/);
});

test("lois : gauss, binomiale, uniforme ont les valeurs de CPython", () => {
  assert.ok(Math.abs(Number(seeded(3, 'gauss-aleatoire "$r"')) - 0.09470803828730423) < 1e-12);
  assert.equal(seeded(3, 'binomiale-aleatoire "$r" 10 0,3'), "3");
  assert.equal(seeded(3, 'random-binomial "$r" 1000 0.4'), "387");
  const u = Number(seeded(3, 'reel-aleatoire "$r" 2 5')); assert.ok(u >= 2 && u < 5);
  fails('gamma-aleatoire "$r" 0 1', /gammavariate/);
});

test("graine : etat-aleatoire / restaurer-etat-aleatoire rejouent la suite", () => {
  const r = run(["graine-aleatoire 123", 'etat-aleatoire "$e"', 'flottant-aleatoire "$a"', 'restaurer-etat-aleatoire "$e"', 'flottant-aleatoire "$b"']);
  assert.equal(r.values.get("$a"), r.values.get("$b"));
  fails('restaurer-etat-aleatoire "pas un état"', /État invalide/);
});

test("texte, identifiants, dates : formats attendus et reproductibilité", () => {
  assert.equal(seeded(4, 'uuid-reproductible "$r"'), "b8a1abcd-1a69-46c7-8da4-f9fc3c6da5d7");
  assert.equal(seeded(1, 'octets-aleatoires "$r" 4'), "f5b16522");
  assert.equal(seeded(1, 'bits-aleatoires "$r" 8'), "34");
  assert.equal(seeded(0, 'date-aleatoire "$r" "2026-01-01" "2026-12-31"'), "2026-07-17");
  assert.match(val('couleur-aleatoire "$r"')!, /^#[0-9a-f]{6}$/);
  assert.match(val('ip-aleatoire "$r"')!, /^(?!10\.|127\.|192\.168\.)\d{1,3}(\.\d{1,3}){3}$/);
  assert.match(val('heure-aleatoire "$r" "09:00" "09:05"')!, /^09:0[0-5]$/);
  assert.match(val('tirer-carte "$r"')!, /^(As|[2-9]|10|Valet|Dame|Roi) de (pique|cœur|carreau|trèfle)$/);
  assert.match(val('lettres-aleatoires "$r" 12 majuscules')!, /^[A-Z]{12}$/);
  assert.match(val('chiffres-aleatoires "$r" 6')!, /^\d{6}$/);
  assert.match(val('chaine-aleatoire "$r" 9 "ab"')!, /^[ab]{9}$/);
  assert.match(val('hexa-aleatoire "$r" 10')!, /^[0-9a-f]{10}$/);
  assert.match(val('nom-aleatoire "$r"')!, /^\S+ \S+$/);
  assert.equal(val('melanger-texte "$t"', "$t", { $t: "bonjour" })!.split("").sort().join(""), "bjnooru");
  fails('date-aleatoire "$r" "2026-02-30" "2026-12-31"', /Dates attendues/);
  fails('lancer-des "$r" "deux dés"', /Notation/);
});

test("commandes sécurisées : indépendantes de la graine, plages respectées", () => {
  const a = ["graine-aleatoire 1", 'jeton-aleatoire "$r" 16'], b = ["graine-aleatoire 1", 'secure-token "$r" 16'];
  assert.notEqual(val(a), val(b), "deux jetons ne doivent jamais se répéter malgré la même graine");
  assert.match(val(a)!, /^[0-9a-f]{32}$/);
  const n = Number(val('entier-securise "$r" 10 12')); assert.ok(n >= 10 && n <= 12);
  const pw = val('mot-de-passe-aleatoire "$r" 20')!;
  assert.equal(pw.length, 20); assert.match(pw, /[a-z]/); assert.match(pw, /[A-Z]/); assert.match(pw, /\d/); assert.match(pw, /[!@#$%&*+\-=?]/);
  fails('mot-de-passe-aleatoire "$r" 4', /entre 8 et 128/);
});

test("chacune des 50 commandes s'exécute avec des arguments valides (FR et EN)", () => {
  const SAMPLE: Record<string, string[]> = {
    "rnd-seed": ["12"], "rnd-getstate": ['"$r"'], "rnd-setstate": ['"$e"'], "rnd-float": ['"$r"'], "rnd-bits": ['"$r"', "16"], "rnd-bytes": ['"$r"', "4"], "rnd-coin": ['"$r"'],
    "rnd-int": ['"$r"', "1", "6"], "rnd-range": ['"$r"', "0", "10", "2"], "rnd-below": ['"$r"', "5"], "rnd-binomial": ['"$r"', "20", "0.5"], "rnd-bool": ['"$r"', "0.3"],
    "rnd-uniform": ['"$r"', "1", "2"], "rnd-triangular": ['"$r"', "0", "10", "5"], "rnd-gauss": ['"$r"', "0", "1"], "rnd-normal": ['"$r"', "0", "1"], "rnd-lognormal": ['"$r"', "0", "1"],
    "rnd-expo": ['"$r"', "2"], "rnd-gamma": ['"$r"', "2", "2"], "rnd-beta": ['"$r"', "2", "3"], "rnd-pareto": ['"$r"', "3"], "rnd-weibull": ['"$r"', "1", "2"], "rnd-vonmises": ['"$r"', "0", "2"],
    "rnd-choice": ['"$r"', '"a, b, c"'], "rnd-choices": ['"$r"', '"a, b, c"', "4"], "rnd-sample": ['"$r"', '"a, b, c"', "2"], "rnd-shuffle": ['"$l"'], "rnd-sample-range": ['"$r"', "1", "20", "5"],
    "rnd-permutation": ['"$r"', "6"], "rnd-draw": ['"$l"', '"$r"'], "rnd-shuffle-text": ['"$l"'], "rnd-int-list": ['"$r"', "5", "1", "9"], "rnd-die": ['"$r"', "20"], "rnd-dice": ['"$r"', '"3d8-1"'],
    "rnd-card": ['"$r"'], "rnd-lottery": ['"$r"', "5", "50"], "rnd-weighted": ['"$r"', '"a, b"', '"1, 3"'], "rnd-letters": ['"$r"', "5"], "rnd-digits": ['"$r"', "5"], "rnd-string": ['"$r"', "5"],
    "rnd-hex": ['"$r"', "8"], "rnd-name": ['"$r"'], "rnd-uuid": ['"$r"'], "rnd-color": ['"$r"'], "rnd-ip": ['"$r"'], "rnd-date": ['"$r"', '"2026-01-01"', '"2026-01-31"'],
    "rnd-time": ['"$r"'], "rnd-secure-int": ['"$r"', "1", "9"], "rnd-token": ['"$r"'], "rnd-password": ['"$r"'],
  };
  const list = EXTRA_COMMANDS.filter((c) => c.category === CATEGORY);
  assert.deepEqual(list.map((c) => c.id).sort(), Object.keys(SAMPLE).sort());
  const state = run(["graine-aleatoire 1", 'etat-aleatoire "$e"']).values.get("$e")!;
  for (const cmd of list) for (const name of cmd.names) {
    const r = run(`${name} ${SAMPLE[cmd.id].join(" ")}`, { $l: "p, q, r, s", $e: state });
    assert.ok(!r.result.error, `${name} : ${r.result.error}`);
  }
});
