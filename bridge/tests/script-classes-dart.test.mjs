// Classes dans le code des composants (v0.7.295) : le runtime Dart reprend l'analyse et l'exécution du Studio.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const ts = readFileSync(path.join(root, "studio/src/model/component-script.ts"), "utf8");
const { SCRIPT_COMMAND_ALIASES } = await import(pathToFileURL(path.join(root, "studio/src/model/component-script.ts")).href);

test("la commande « nouveau / new / instancier » existe dans le Studio et dans Dart", () => {
  for (const name of ["new", "nouveau", "instancier"]) {
    assert.equal(SCRIPT_COMMAND_ALIASES[name], "new");
    assert.ok(dart.includes(`  '${name}': 'new',`), `alias Dart absent : ${name}`);
  }
  assert.ok(dart.includes("case 'new':"));
});

test("Dart porte les classes : analyse, champs, méthodes, visibilité, statique, abstrait, parent", () => {
  for (const needle of [
    "class ScriptClass", "class ScriptField", "final RegExp _classRe", "final RegExp _fieldRe", "final RegExp _methodRe", "final RegExp _ctorRe", "final RegExp _methodRef",
    "String? _objectKey(String ref)", "void _checkVisibility(", "void _ensureStatics(", "_resolveMethodCall(", "Future<void> _invokeFunction(", "Future<void> _newObject(",
    "doit implémenter la méthode abstraite", "exige une classe abstraite", "est abstraite : on ne peut pas l\\'instancier", "« parent » s\\'utilise seulement dans une méthode",
  ]) assert.ok(dart.includes(needle), `Dart : ${needle}`);
  for (const needle of ["doit implémenter la méthode abstraite", "exige une classe abstraite", "est abstraite : on ne peut pas l'instancier"]) assert.ok(ts.includes(needle), `TS : ${needle}`);
});

test("mots-clés de classe identiques entre Studio et Dart", () => {
  for (const word of ["classe|class", "champ|field|attribut|attribute", "methode|méthode|method", "constructeur|constructor", "herite|hérite|etend|étend|extends|inherits", "prive|privé|private|protege|protégé|protected|public|statique|static|abstraite|abstract"]) {
    assert.ok(ts.includes(word), `TS : ${word}`);
    assert.ok(dart.includes(word), `Dart : ${word}`);
  }
});
