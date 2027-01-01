import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runtimeDart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const loadExample = (file) => JSON.parse(readFileSync(path.join(root, "examples", file), "utf8"));

async function generate(project) {
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-script-"));
  try {
    const result = await generateFlutterProject(project, dir);
    return { dir, result, main: await readFile(path.join(dir, "lib/main.dart"), "utf8"), script: await readFile(path.join(dir, "lib/berkios_script.dart"), "utf8"), pubspec: await readFile(path.join(dir, "pubspec.yaml"), "utf8") };
  } catch (error) { await rm(dir, { recursive: true, force: true }); throw error; }
}

test("le projet Flutter embarque l'interpréteur BERKIOS CODE et ses dépendances", async () => {
  const g = await generate(loadExample("berkios-code/1.3/brique-qui-avance.berkios.json"));
  try {
    assert.equal(g.script, runtimeDart, "lib/berkios_script.dart est la copie exacte du runtime");
    assert.ok(g.result.sourceFiles.includes("lib/berkios_script.dart"));
    assert.match(g.main, /import 'berkios_script\.dart';/);
    assert.match(g.main, /import 'package:flutter\/services\.dart';/);
    assert.match(g.pubspec, /\n  crypto: \^3\.0\.3\n/);
    for (const [name, source] of [["main.dart", g.main], ["berkios_script.dart", g.script]]) assert.deepEqual(checkDartStructure(source), { ok: true }, name);
    // Les scripts du projet sont bien transmis au runtime.
    assert.match(g.main, /quand touche droite/);
    assert.match(g.main, /avancer/);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("l'application ne montre plus le nom de l'interface et grandit avec la fenêtre", async () => {
  const g = await generate(loadExample("berkios-code/1.3/brique-qui-avance.berkios.json"));
  try {
    assert.doesNotMatch(g.main, /appBar:\s*AppBar/, "aucune barre de titre avec le nom de l'interface");
    assert.doesNotMatch(g.main, /Text\(current\['name'\]/);
    assert.match(g.main, /FittedBox\(fit: BoxFit\.contain, child: SizedBox\(width: width, height: height/, "mise à l'échelle sans ancrages");
    assert.match(g.main, /final anchored = widgets\.any\(\(w\) => w\['anchors'\] is Map\)/, "les projets responsives (ancrages) gardent leur comportement");
    assert.match(g.main, /tooltip: 'Retour'/, "bouton retour discret pour les interfaces secondaires");
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("main.dart branche les événements, touches, minuteries et chargement sur les scripts", async () => {
  const g = await generate(loadExample("berkios-code/1.3/brique-qui-avance.berkios.json"));
  try {
    assert.match(g.main, /await _runScript\(iface, widget, eventName\);\n    final events =/, "click/change/submit/focus/blur/load passent par _runScript");
    assert.match(g.main, /HardwareKeyboard\.instance\.addHandler\(_onScriptKey\)/);
    assert.match(g.main, /HardwareKeyboard\.instance\.removeHandler\(_onScriptKey\)/);
    assert.match(g.main, /Timer\.periodic\(Duration\(milliseconds: block\.ms\)/);
    assert.match(g.main, /_runEvents\(context, iface, w, 'load'\)/);
    assert.match(g.main, /positionOverrides\[_key\(currentInterfaceId, w\['id'\]\.toString\(\)\)\]/, "placer/avancer déplacent vraiment le composant");
    assert.match(g.main, /focusNode: _focusNodeFor\(iface, w, key\)/);
    assert.match(g.main, /return _scriptWrap\(context, iface, w, key, Container\(/);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("l'application hôte implémente toute l'interface BerkiosScriptHost", async () => {
  const g = await generate(loadExample("berkios-code/1.3/brique-qui-avance.berkios.json"));
  try {
    const abstract = runtimeDart.slice(runtimeDart.indexOf("abstract class BerkiosScriptHost"), runtimeDart.indexOf("/// Erreur levée par l'application hôte"));
    const methods = [...abstract.matchAll(/^\s+(?:[\w<>?]+)\s+(\w+)\(/gm)].map((m) => m[1]);
    assert.ok(methods.length >= 26, `méthodes abstraites trouvées : ${methods.length}`);
    for (const name of methods) assert.match(g.main, new RegExp(`@override [\\w<>?]+ ${name}\\(`), `méthode d'hôte manquante : ${name}`);
    assert.match(g.main, /class _BerkiosRuntimeHomeState extends State<BerkiosRuntimeHome> implements BerkiosScriptHost/);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("le code généré n'utilise pas de syntaxe dangereuse pour le gabarit (pas d'interpolation JS résiduelle)", async () => {
  const g = await generate(loadExample("berkios-code/1.3/code-composants/11-carnet-depenses-100-commandes.berkios.json"));
  try {
    assert.doesNotMatch(g.main, /undefined|\[object Object\]/);
    assert.match(g.main, /berkios_store_[a-z0-9_]+\.json/);
    assert.deepEqual(checkDartStructure(g.main), { ok: true });
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("les tables de commandes Dart correspondent au catalogue du Studio", async () => {
  const model = (f) => import(pathToFileURL(path.join(root, "studio/src/model", f)).href);
  const { SCRIPT_COMMAND_ALIASES } = await model("component-script.ts");
  const { EXTRA_COMMANDS } = await model("component-script-commands.ts");
  const ids = new Set([...Object.values(SCRIPT_COMMAND_ALIASES), ...EXTRA_COMMANDS.map((c) => c.id)]);
  assert.ok(ids.size >= 311, `catalogue de commandes incomplet : ${ids.size} identifiants`);
  // Les tables générées doivent exposer toutes les syntaxes et leurs aides, même lorsque
  // certaines commandes spécialisées sont traitées par un dispatcher/helper plutôt qu'un case direct.
  for (const cmd of EXTRA_COMMANDS) {
    assert.ok(runtimeDart.includes(`'${cmd.id}':`), `commande « ${cmd.id} » absente des tables Dart`);
    for (const name of cmd.names) assert.ok(runtimeDart.includes(`'${name.replace(/'/g, "\\'")}': '${cmd.id}'`), `alias « ${name} » absent de la table Dart`);
  }
});

test("les tables d'alias Dart sont synchronisées avec le catalogue du Studio", () => {
  const out = execFileSync(process.execPath, ["--experimental-strip-types", path.join(root, "scripts/generate-dart-script-tables.mjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /à jour/);
});

test("l'interpréteur Dart gère les fonctions déclarées dans le code des composants (fonction / appeler / renvoyer)", () => {
  for (const needle of [
    "class ScriptFunctionTable", "final RegExp _functionRe", "Future<void> _callFunction(ScriptStatement st)",
    "case 'call':", "case 'give':", "class _ScriptReported", "'appeler': 'call'", "'renvoyer': 'give'",
    "Fonction inconnue : « ", "Appels de fonctions trop imbriqués (",
  ]) assert.ok(runtimeDart.includes(needle), `élément Dart manquant : ${needle}`);
});

test("l'interpréteur Dart gère les messages typés (message.info / modal / confirmer / demander) comme le Studio", async () => {
  for (const needle of [
    "class MessageDialogOptions", "class MessageDialogResult", "Future<MessageDialogResult> messageDialog(MessageDialogOptions options)",
    "const Map<String, _MessageTypeDef> _messageTypes", "_MessageSpec _parseMessageArgs(", "Future<void> _runTypedMessage(ScriptStatement st)",
    "String _normalizeMessageParentheses(String line)", "bool? _booleanWord(String text)", "r'$reponse'", "'Type de message inconnu « '",
  ]) assert.ok(runtimeDart.includes(needle), `élément Dart manquant : ${needle}`);
  // Mêmes types et mêmes alias que le Studio (studio/src/model/message-command.ts).
  const { MESSAGE_TYPES, MESSAGE_TYPE_LIST } = await import(pathToFileURL(path.join(root, "studio/src/model/message-command.ts")).href);
  for (const [id, def] of Object.entries(MESSAGE_TYPES)) {
    const entry = new RegExp(`'${id}': _MessageTypeDef\\('${def.kind}', ${def.modal ? "true" : "false"}, <String>\\[([^\\]]*)\\], '([^']*)'\\)`).exec(runtimeDart);
    assert.ok(entry, `type de message « ${id} » absent ou différent dans le Dart`);
    assert.deepEqual([...entry[1].matchAll(/'([^']*)'/g)].map((m) => m[1]), def.names, `alias de « ${id} » différents`);
    assert.equal(entry[2], def.title);
  }
  assert.ok(runtimeDart.includes(`const String _messageTypeList = '${MESSAGE_TYPE_LIST}';`));
});

test("l'application générée ouvre une vraie fenêtre pour message.modal / confirmer / demander", async () => {
  const g = await generate(loadExample("berkios-code/1.3/code-composants/14-messages-types.berkios.json"));
  try {
    assert.match(g.main, /message\.confirmer/);
    assert.match(g.main, /message\.modal/);
    assert.match(g.main, /@override Future<MessageDialogResult> messageDialog\(MessageDialogOptions options\)/);
    assert.match(g.main, /barrierDismissible: options\.cancelLabel == null/);
    assert.match(g.main, /kind == 'warning' \? const Color/);
    assert.deepEqual(checkDartStructure(g.main), { ok: true });
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("l'interpréteur Dart gère les variables locales, l'affectation et le code d'interface", () => {
  for (const needle of [
    "case 'local':", "'local': 'local'", "_assignmentStatements(", "final saved = <String>[for (final name in fn.locals) _get(name)];",
    "Future<void> runInterface(String interfaceSource)", "interfaceScope: true", "Code de l\\'interface, ligne ",
    "accepte seulement « quand chargement »",
  ]) assert.ok(runtimeDart.includes(needle), `élément Dart manquant : ${needle}`);
});

test("l'application générée exécute le code d'interface avant les « quand chargement » et le transmet aux composants", async () => {
  const project = loadExample("berkios-code/1.3/brique-qui-avance.berkios.json");
  const source = '$total = 0\nfonction ttc montant\n  renvoyer "{$montant}"';
  project.interfaces = (project.interfaces || []).map((it, i) => (i === 0 ? { ...it, script: { language: "fr", source } } : it));
  const g = await generate(project);
  try {
    assert.match(g.main, /fonction ttc montant/);
    assert.match(g.main, /Future<void> _loadInterface\(Map<String, dynamic> iface\) async/);
    assert.match(g.main, /scriptEngine\.runInterface\(ifaceSource\)/);
    assert.match(g.main, /scriptEngine\.runKey\(_scriptSource\(w\), name, _interfaceSource\(iface\)\)/);
    assert.match(g.main, /scriptEngine\.keysUp\(source\)\.contains\(name\)/);
    assert.doesNotMatch(g.main, /scriptEngine\.keysUp\(source, _interfaceSource\(iface\)\)/);
    for (const [name, text] of [["main.dart", g.main], ["berkios_script.dart", g.script]]) assert.deepEqual(checkDartStructure(text), { ok: true }, name);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("le Flutter généré exécute les messages typés du langage .bk (fenêtre, confirmation, saisie, branches oui / non)", async () => {
  const { compile } = await import(pathToFileURL(path.join(root, "compiler/src/index.mjs")).href);
  const compiled = compile(readFileSync(path.join(root, "compiler/examples/messages.fr.bk"), "utf8"), { now: "2026-01-01T00:00:00.000Z" });
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  const g = await generate(compiled.project);
  try {
    for (const needle of ["case 'message': {", "action['messageKind']", "action['messageDisplay']?.toString() != 'modal'", "action['onYes']", "action['onNo']", "await messageDialog(MessageDialogOptions(", "action['responseTargetWidgetId']"])
      assert.ok(g.main.includes(needle), `élément Dart manquant : ${needle}`);
    assert.deepEqual(checkDartStructure(g.main), { ok: true });
    assert.doesNotMatch(g.main, /undefined|\[object Object\]/);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});

test("l'application générée gère le thème clair / sombre (commandes theme et bouton de bascule)", async () => {
  for (const needle of ["case 'theme':", "case 'theme-actuel':", "case 'theme-config':", "String setTheme(String request)", "String getTheme()", "Thème inconnu « "]) {
    assert.ok(runtimeDart.includes(needle), `élément Dart manquant : ${needle}`);
  }
  const g = await generate(loadExample("berkios-code/1.3/brique-qui-avance.berkios.json"));
  try {
    assert.match(g.main, /final ValueNotifier<ThemeMode> _berkiosThemeModeNotifier/);
    assert.match(g.main, /ValueListenableBuilder<ThemeMode>/);
    assert.match(g.main, /themeMode: themeMode,/);
    assert.match(g.main, /@override String setTheme\(String request\)/);
    assert.match(g.main, /navigationComponent == 'layout\.clair\.sombre'\) \{ setTheme\('toggle'\); return; \}/);
  } finally { await rm(g.dir, { recursive: true, force: true }); }
});
