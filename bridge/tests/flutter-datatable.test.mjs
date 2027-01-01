// DataTable dans l'application Flutter générée — contrôles structurels (Flutter/Dart ne sont pas disponibles dans la CI de l'archive :
// ces tests ne remplacent pas `flutter analyze` ni un essai sur appareil).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure, checkPrivateCallScope } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runtimeDart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const tableDart = readFileSync(path.join(root, "bridge/runtime/berkios_datatable.dart"), "utf8");
const example = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json"), "utf8"));
const project = example.project ?? example;

test("le moteur Dart du tableau est structurellement valide et porte les mêmes opérations que le Studio", async () => {
  assert.deepEqual(checkDartStructure(tableDart), { ok: true });
  assert.doesNotMatch(tableDart, /package:flutter/, "aucune dépendance Flutter : logique pure");
  const ts = readFileSync(path.join(root, "studio/src/model/datatable.ts"), "utf8");
  const tsOps = [...ts.slice(ts.indexOf("export function runDataTableOp"), ts.indexOf("// ───────────────────────────── rendu HTML")).matchAll(/^    case "([a-z-]+)":/gm)].map((m) => m[1]);
  assert.ok(tsOps.length >= 30, `opérations TypeScript : ${tsOps.length}`);
  for (const op of tsOps) assert.ok(tableDart.includes(`case '${op}':`), `opération « ${op} » absente du moteur Dart`);
});

test("chaque commande dt-* du Studio est dans l'interpréteur Dart avec sa spécification", async () => {
  const { EXTRA_COMMANDS } = await import(pathToFileURL(path.join(root, "studio/src/model/component-script-commands.ts")).href);
  const dt = EXTRA_COMMANDS.filter((c) => c.id.startsWith("dt-"));
  assert.equal(dt.length, 32);
  for (const c of dt) {
    assert.match(runtimeDart, new RegExp(`case '${c.id}':`), `case « ${c.id} »`);
    assert.match(runtimeDart, new RegExp(`'${c.id}': _DtSpec\\(`), `spécification « ${c.id} »`);
    for (const name of c.names) assert.ok(runtimeDart.includes(`'${name}': '${c.id}'`), `alias « ${name} »`);
  }
  assert.match(runtimeDart, /Future<String> dataTableCommand\(String target, String op, List<String> args\);/);
  assert.match(runtimeDart, /Future<void> _dataTableCommand\(String id, _Call c\)/);
});

test("l'application générée affiche le DataTable nativement, sans avertissement « rendu comme texte »", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-dt-"));
  try {
    const result = await generateFlutterProject(project, dir);
    const warnings = JSON.stringify(result?.warnings ?? result?.analysis?.warnings ?? []);
    assert.doesNotMatch(warnings, /datatable/i, "le type datatable est reconnu par le générateur");
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    assert.match(main, /import 'berkios_datatable\.dart';/);
    assert.match(main, /case 'datatable':/);
    assert.match(main, /Widget _buildBerkiosDataTable\(/);
    assert.match(main, /@override Future<String> dataTableCommand\(String target, String op, List<String> args\)/);
    assert.match(main, /runDataTableOp\(t, op, args\)/);
    for (const feature of ["onDoubleTap", "toggleBoolean", "onHorizontalDragUpdate", "SystemMouseCursors.resizeColumn", "commitEdit", "setSort", "goToPage"]) assert.ok(main.includes(feature), `fonction « ${feature} » absente du widget`);
    assert.deepEqual(checkDartStructure(main), { ok: true });
    assert.deepEqual(checkPrivateCallScope(main), { ok: true });
    await access(path.join(dir, "lib/berkios_datatable.dart"));
    assert.equal(await readFile(path.join(dir, "lib/berkios_datatable.dart"), "utf8"), tableDart);
    assert.equal(checkDartStructure(await readFile(path.join(dir, "lib/berkios_script.dart"), "utf8")).ok, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
