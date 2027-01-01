// Boucle « cartes » et composants par code (v0.7.307) : le runtime Dart doit reproduire le module du Studio
// (studio/src/model/component-builder.ts + component-ui-commands.ts). Les tests lisent les deux sources et vérifient leur concordance.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => readFileSync(path.join(root, f), "utf8");
const builderDart = read("bridge/runtime/berkios_builder.dart");
const scriptDart = read("bridge/runtime/berkios_script.dart");
const generatorSource = read("bridge/generator.mjs");
const builderTs = read("studio/src/model/component-builder.ts");
const uiTs = read("studio/src/model/component-ui-commands.ts");
const model = (f) => import(pathToFileURL(path.join(root, "studio/src/model", f)).href);

const UI_IDS = ["cards", "cards-clear", "ui-component", "ui-panel", "ui-label", "ui-button", "ui-field", "ui-checkbox", "ui-switch", "ui-dropdown", "ui-slider", "ui-remove"];

test("le runtime Dart sait exécuter les 12 commandes « Composants par code » et ses tables sont à jour", async () => {
  const { UI_COMMANDS } = await model("component-ui-commands.ts");
  assert.deepEqual(UI_COMMANDS.map((c) => c.id), UI_IDS);
  const extra = scriptDart.slice(scriptDart.indexOf("Future<void> _extra(String id, _Call c) async {"));
  for (const id of UI_IDS) assert.ok(extra.includes(`case '${id}':`), `commande « ${id} » absente du aiguillage _extra`);
  for (const cmd of UI_COMMANDS) {
    for (const name of cmd.names) assert.ok(scriptDart.includes(`'${name}': '${cmd.id}'`), `alias « ${name} » absent de la table Dart`);
    assert.ok(scriptDart.includes(`'${cmd.id}': '`), `syntaxe de « ${cmd.id} » absente de la table Dart`);
  }
  for (const id of ["ui-panel", "ui-label", "ui-button", "ui-field", "ui-checkbox", "ui-switch", "ui-dropdown", "ui-slider"]) {
    assert.match(scriptDart, new RegExp(`case '${id}':\\n\\s+_runComponent\\(c, '(panel|label|button|input|checkbox|switch|dropdown|slider)', 0\\);`));
  }
});

test("le type, l'alias, les limites et les styles par défaut des composants sont identiques en Dart et en TypeScript", async () => {
  const b = await model("component-builder.ts");
  assert.ok(builderDart.includes(`const List<String> builderTypes = <String>[${b.BUILDABLE_TYPES.map((t) => `'${t}'`).join(", ")}];`));
  for (const [alias, type] of Object.entries(b.TYPE_ALIASES)) assert.ok(builderDart.includes(`'${alias}': '${type}'`), `alias de type « ${alias} »`);
  assert.ok(builderDart.includes(`const int maxBuiltWidgets = ${b.MAX_BUILT_WIDGETS};`));
  assert.ok(builderDart.includes(`const int maxCards = ${b.MAX_CARDS};`));
  assert.ok(builderDart.includes(`const int defaultMaxCards = ${b.DEFAULT_MAX_CARDS};`));
  assert.ok(builderDart.includes(`const double maxCoord = ${b.MAX_COORD};`));
  // Style par défaut : chaque propriété propre à un type figure dans le « case » Dart du même type.
  const base = b.defaultBuiltStyle("unknown");
  for (const type of ["label", "button", "input", "dropdown", "kpi", "panel"]) {
    const style = b.defaultBuiltStyle(type);
    const start = builderDart.indexOf(`case '${type}':`, builderDart.indexOf("defaultBuiltStyle"));
    const block = builderDart.slice(start, builderDart.indexOf("return", start) + builderDart.slice(builderDart.indexOf("return", start)).indexOf(";\n"));
    for (const [key, value] of Object.entries(style)) {
      if (base[key] === value) continue;
      assert.ok(block.includes(`'${key}': ${typeof value === "string" ? `'${value}'` : value}`), `style ${type}.${key}`);
    }
  }
  const baseLine = `{'color': '${base.color}', 'background': '${base.background}', 'fontSize': ${base.fontSize}, 'fontWeight': '${base.fontWeight}', 'align': '${base.align}', 'radius': ${base.radius}, 'borderColor': '${base.borderColor}', 'borderWidth': ${base.borderWidth}}`;
  assert.ok(builderDart.includes(baseLine), "style de base");
});

test("les mots d'option et d'en-tête de la boucle sont les mêmes en Dart et en TypeScript", () => {
  const section = (source, name) => { const at = source.indexOf(name); return source.slice(source.indexOf("{", source.indexOf("=", at)), source.indexOf("};", at)); };
  const pairs = (text) => [...text.matchAll(/["']?([A-Za-z-]+)["']?: ["']([A-Za-z]+)["']/g)].map((m) => `${m[1]}=${m[2]}`).sort();
  assert.deepEqual(pairs(section(builderDart, "_optionWords")), pairs(section(builderTs, "const OPTION_WORDS")));
  assert.deepEqual(pairs(section(builderDart, "_cardOptionWords")), pairs(section(builderTs, "const CARD_OPTION_WORDS")));
  for (const words of [["FOR_WORDS", "_forWords"], ["FROM_WORDS", "_fromWords"], ["TO_WORDS", "_toWords"], ["IN_WORDS", "_inWords"]]) {
    const ts = [...builderTs.match(new RegExp(`const ${words[0]} = new Set\\(\\[([^\\]]*)\\]`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    const dart = [...builderDart.match(new RegExp(`const Set<String> ${words[1]} = <String>\\{([^}]*)\\}`))[1].matchAll(/'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'")).sort();
    assert.deepEqual(dart, ts, words[0]);
  }
});

test("les messages d'erreur et de diagnostic du Studio se retrouvent à l'identique dans le runtime Dart", () => {
  const phrases = [
    "Ajoutez le corps de la carte : des commandes en retrait sous « cartes … » (panneau, label, bouton…).",
    "Une boucle « cartes » ne peut pas contenir une autre boucle « cartes ».",
    "La boucle « cartes » est vide : ajoutez le corps de la carte (panneau, label, bouton…) en retrait sous l'en-tête.",
    "Trop de cartes : ",
    "(option « max », limite absolue ",
    "Nom de boucle invalide « ",
    "Nom de composant invalide « ",
    " : lettres, chiffres, _ et - (64 caractères au plus).",
    "Option inconnue « ",
    "(fond, couleur, bord, epaisseur, rayon, taille, gras, alignement, options, visible, clic, changement).",
    "L'option « ",
    "attend une valeur.",
    "est donnée deux fois.",
    "alignement : « gauche », « centre » ou « droite » attendu (reçu « ",
    "visible : « oui » ou « non » attendu (reçu « ",
    " : couleur invalide « ",
    "(ex. #3b5bdb, red, transparent ou rgba(0,0,0,0.5)).",
    "Commande inconnue après « ",
    "Écrivez une commande ou le nom d'une fonction.",
    "Aucun composant créé par code ne s'appelle « ",
    "(seuls les composants créés par code peuvent être supprimés).",
    "existe déjà dans le projet : choisissez un autre nom.",
    "Trop de composants créés par code (",
    "« indice » ne sert que pour une boucle « dans » une liste (avec « de … a … », la variable de boucle est déjà le numéro).",
    "est attendue (reçu ",
  ];
  const tsSource = builderTs + uiTs + read("studio/src/main.ts") + read("studio/src/model/component-script.ts");
  const dartSource = builderDart + scriptDart + generatorSource;
  // Dans le Dart, les apostrophes sont échappées (\') et le $ aussi (\$) ; on compare sans ces échappements.
  const flat = (text) => text.replace(/\\'/g, "'").replace(/\\\$/g, "$");
  for (const phrase of phrases) {
    assert.ok(tsSource.includes(phrase), `phrase absente côté Studio : ${phrase}`);
    assert.ok(flat(dartSource).includes(phrase), `phrase absente côté Dart : ${phrase}`);
  }
});

test("l'analyseur Dart construit les blocs « cartes » comme celui du Studio", () => {
  assert.match(scriptDart, /const Set<String> _controlCommands = <String>\{'if', 'unless', 'repeat', 'cards', 'transaction', 'end-transaction'\};/);
  assert.match(scriptDart, /List<ScriptStatement>\? body;/);
  assert.match(scriptDart, /while \(blocks\.isNotEmpty && lineIndent <= blocks\.last\.\$2\)/);
  assert.match(scriptDart, /if \(command == 'cards'\) \{\n\s+final header = parseCardsHeader/);
  assert.match(scriptDart, /for \(final st in withBodies\(list\)\) \{\n\s+st\.functions = table;/);
  assert.match(scriptDart, /_ScriptReturn \{\n\s+return;\n\s+\}\n\s+\}\n\n\s+Future<void> _runCards/);
  // Le corps de la boucle est analysé comme du code ordinaire : les appels de fonctions y sont vérifiés.
  assert.match(scriptDart, /for \(final st in withBodies\(list\)\)\n\s+for \(final target in _calledFunctionNames/);
});

test("l'hôte Flutter généré implémente spawnWidget / despawnWidgets / spawnCommit et nettoie les cartes à chaque arrivée", async () => {
  assert.match(scriptDart, /void spawnWidget\(Map<String, dynamic> widget\);/);
  assert.match(scriptDart, /int despawnWidgets\(String\? group, String\? name\);/);
  assert.match(scriptDart, /void spawnCommit\(\);/);
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-cards-"));
  try {
    const project = JSON.parse(read("examples/berkios-code/1.3/brique-qui-avance.berkios.json"));
    const result = await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    const copied = await readFile(path.join(dir, "lib/berkios_builder.dart"), "utf8");
    assert.equal(copied, builderDart, "lib/berkios_builder.dart est la copie exacte du runtime");
    assert.ok(result.sourceFiles.includes("lib/berkios_builder.dart"));
    assert.match(main, /import 'berkios_builder\.dart' show maxBuiltWidgets;/);
    for (const name of ["spawnWidget", "despawnWidgets", "spawnCommit"]) assert.match(main, new RegExp(`@override [\\w<>?]+ ${name}\\(`), name);
    // Un composant du projet ne peut pas être remplacé ; un composant créé par code l'est ; le plafond est celui du Studio.
    assert.match(main, /existe déjà dans le projet : choisissez un autre nom\./);
    assert.match(main, /raw\.containsKey\('dynamicGroup'\)/);
    assert.match(main, /total >= maxBuiltWidgets/);
    // Les cartes d'une visite précédente sont retirées avant « quand chargement », comme dans l'aperçu du Studio.
    assert.match(main, /stoppedTimers\.clear\(\);\n\s+_purgeBuiltWidgets\(iface\);\n\s+_startScriptTimers\(\);/);
    assert.doesNotMatch(main, /undefined|\[object Object\]/);
    for (const [name, source] of [["main.dart", main], ["berkios_builder.dart", copied]]) assert.deepEqual(checkDartStructure(source), { ok: true }, name);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("le code Dart de l'hôte n'utilise ni interpolation JS ni antislash dans le gabarit du générateur", () => {
  const start = generatorSource.indexOf("// ── Composants créés par code");
  const end = generatorSource.indexOf("@override Future<String> dataTableCommand", start);
  const chunk = generatorSource.slice(start, end);
  assert.ok(chunk.length > 500);
  assert.doesNotMatch(chunk, /[\\`]|\$\{/);
});

test("l'exemple « Utilisateurs par cartes » génère une application Flutter qui transmet la boucle cartes au runtime", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-cards-ex-"));
  try {
    const project = JSON.parse(read("examples/berkios-code/1.3/utilisateurs-cartes-par-code.berkios.json"));
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    assert.match(main, /cartes \\*"usr\\*" pour/);
    assert.doesNotMatch(main, /c1_fond|undefined|\[object Object\]/);
    assert.deepEqual(checkDartStructure(main), { ok: true });
  } finally { await rm(dir, { recursive: true, force: true }); }
});
