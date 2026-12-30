// POO du code des composants, v0.7.303 / v0.7.304 : le runtime Dart reprend interfaces, propriétés, est / nomclasse, récursion,
// méthodes par défaut, propriétés statiques et d'interface. Le SDK Dart n'est pas disponible dans la chaîne de test :
// on vérifie donc (1) la présence des éléments clés, (2) que les expressions régulières Dart, extraites du fichier et
// exécutées en JavaScript, reconnaissent les mêmes lignes que le Studio, (3) les messages de diagnostic communs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const ts = readFileSync(path.join(root, "studio/src/model/component-script.ts"), "utf8");

/** Évalue « final RegExp nom = RegExp(<concaténation de chaînes Dart>, caseSensitive: false, unicode: true) » en une RegExp JavaScript. */
function dartRegex(name) {
  const start = dart.indexOf(`final RegExp ${name} = RegExp(`);
  assert.ok(start >= 0, `regex Dart absente : ${name}`);
  let i = dart.indexOf("RegExp(", start) + "RegExp(".length;
  const constants = {};
  for (const m of dart.matchAll(/^const String (_\w+) = (.*);$/gm)) constants[m[1]] = m[2];
  const evalTerms = (expr) => {
    let out = ""; let k = 0;
    while (k < expr.length) {
      const c = expr[k];
      if (c === "r" && (expr[k + 1] === "'" || expr[k + 1] === '"')) {
        const q = expr[k + 1]; const end = expr.indexOf(q, k + 2); out += expr.slice(k + 2, end); k = end + 1;
      } else if (c === "'" || c === '"') {
        let end = k + 1; let text = "";
        while (expr[end] !== c) { if (expr[end] === "\\") end++; text += expr[end]; end++; }
        out += text; k = end + 1;
      } else if (/[A-Za-z_]/.test(c)) {
        const m = /^_\w+/.exec(expr.slice(k)); assert.ok(m, `identifiant inattendu : ${expr.slice(k, k + 20)}`);
        out += evalTerms(constants[m[0]]); k += m[0].length;
      } else k++; // « + », espaces, virgules
    }
    return out;
  };
  // Arguments de RegExp( : jusqu'à « , caseSensitive » (hors chaînes).
  const stop = dart.indexOf(", caseSensitive", i);
  return new RegExp(evalTerms(dart.slice(i, stop)), "iu");
}

test("Dart : éléments POO v0.7.303 / v0.7.304 présents", () => {
  for (const needle of [
    "class ScriptProperty", "Set<String> _interfaceClosure(", "final RegExp _interfaceRe", "final RegExp _propertyRe", "final RegExp _accessorRe",
    "const Set<String> _builtinMethods", "bool _builtinMethod(ScriptStatement st)", "Future<String> _runGetter(", "Future<void> _flushPropertyWrites()",
    "Future<void> _prefetchProperties(ScriptStatement st)", "Future<void> _executeCore(ScriptStatement st)", "bool _isInstanceOfName(", "ScriptProperty? _findProperty(",
    "const int _maxCallDepth = 100;", "const int _maxCalls = 20000;", "bool hasProperties", "int calls",
  ]) assert.ok(dart.includes(needle), `Dart : ${needle}`);
  assert.ok(!dart.includes("la récursion n\\'est pas prise en charge"), "l'interdiction de récursion doit avoir disparu du Dart");
  assert.ok(!ts.includes("la récursion n'est pas prise en charge"), "… et du Studio");
});

test("Dart et Studio : mêmes messages de diagnostic et d'exécution", () => {
  const messages = [
    "doit implémenter la méthode « ", "est une classe : ", "est une interface : écrivez « classe ", "Cycle d", "Une interface ne déclare que des signatures « methode nom paramètres » (pas de champ).",
    "Une interface ne contient que des méthodes d", "est en écriture seule (aucun accesseur « lire »).", "est en lecture seule (aucun accesseur « ecrire »).",
    "Classe ou interface inconnue : « ", "on ne peut pas l", "doit avoir un champ ou une propriété « ", "doit avoir un accesseur « lire » (interface « ", "doit avoir un accesseur « ecrire » (interface « ",
    "une récursion ne se termine pas ?", "Trop d", "a déjà un accesseur « ", "n", "Une propriété ne peut pas être abstraite",
  ].filter((m) => m.length > 2);
  for (const m of messages) { assert.ok(dart.includes(m), `Dart : ${m}`); assert.ok(ts.includes(m), `TS : ${m}`); }
});

const re = {
  classe: dartRegex("_classRe"), iface: dartRegex("_interfaceRe"), prop: dartRegex("_propertyRe"), accessor: dartRegex("_accessorRe"),
};

test("regex Dart _classRe : herite + implemente (groupes 3, 4, 5)", () => {
  let m = re.classe.exec("classe Epargne herite Compte implemente Imprimable, Taxable");
  assert.deepEqual([m[3], m[4], m[5]], ["Epargne", "Compte", "Imprimable, Taxable"]);
  m = re.classe.exec("abstraite classe Base implements Forme");
  assert.deepEqual([m[1], m[3], m[4], m[5]], ["abstraite", "Base", undefined, "Forme"]);
  assert.equal(re.classe.exec("classe A implemente"), null);
  assert.equal(re.classe.exec("classe A implemente herite B"), null);
});

test("regex Dart _interfaceRe : nom et interfaces étendues", () => {
  let m = re.iface.exec("interface Dessinable herite Forme, Autre");
  assert.deepEqual([m[1], m[2]], ["Dessinable", "Forme, Autre"]);
  assert.deepEqual([re.iface.exec("interface Forme")[1], re.iface.exec("kiolesura Forme:")[1]], ["Forme", "Forme"]);
  assert.equal(re.iface.exec("interface"), null);
  assert.equal(re.iface.exec("classe A"), null);
});

test("regex Dart _propertyRe : modificateurs, statique, mots lire / ecrire (interface)", () => {
  let m = re.prop.exec("prive propriete age");
  assert.deepEqual([m[1].trim(), m[2], m[3]], ["prive", "age", ""]);
  m = re.prop.exec("statique propriete total");
  assert.deepEqual([m[1].trim(), m[2]], ["statique", "total"]);
  m = re.prop.exec("propriete code lire ecrire");
  assert.deepEqual([m[2], m[3].trim()], ["code", "lire ecrire"]);
  assert.equal(re.prop.exec("propriete"), null);
  assert.equal(re.prop.exec("champ x 1"), null);
});

test("regex Dart _accessorRe : lire seul, ecrire avec ou sans paramètre, rien d'autre", () => {
  assert.deepEqual([re.accessor.exec("lire")[1], re.accessor.exec("lire")[2]], ["lire", undefined]);
  assert.deepEqual([re.accessor.exec("ecrire v")[1], re.accessor.exec("ecrire v")[2]], ["ecrire", "v"]);
  assert.equal(re.accessor.exec("ecrire $valeur")[2], "valeur");
  assert.equal(re.accessor.exec("lire un fichier"), null);
  assert.equal(re.accessor.exec("set x"), null);
});

test("Dart : les mots-clés POO sont les mêmes que dans le Studio", () => {
  for (const word of ["implemente|implémente|implements", "interface|interfaz|kiolesura", "propriete|propriété|property", "lire|read|ecrire|écrire|write"]) {
    assert.ok(ts.includes(word), `TS : ${word}`);
    assert.ok(dart.includes(word), `Dart : ${word}`);
  }
  assert.ok(ts.includes('new Set(["est", "instanceof", "nomclasse", "classname"])'));
  assert.ok(dart.includes("<String>{'est', 'instanceof', 'nomclasse', 'classname'}"));
});
