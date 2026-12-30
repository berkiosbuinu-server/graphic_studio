// Entrées / Sorties (v0.7.292) : chaque commande du catalogue existe dans l'interpréteur Dart (alias, syntaxe, case).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const { EXTRA_COMMANDS } = await import(pathToFileURL(path.join(root, "studio/src/model/component-script-commands.ts")).href);
const q = (x) => "'" + String(x).replace(/'/g, "\\'").replace(/\$/g, "\\$") + "'";

test("les 12 commandes Entrées / Sorties sont portées dans l'interpréteur Dart", () => {
  const io = EXTRA_COMMANDS.filter((c) => c.category === "Entrées / Sorties");
  assert.equal(io.length, 12);
  const executable = dart.slice(dart.indexOf("Future<void> _extra(String id, _Call c)"));
  for (const cmd of io) {
    assert.ok(executable.includes(`case '${cmd.id}':`), `case Dart absent : ${cmd.id}`);
    assert.ok(dart.includes(`${q(cmd.id)}: ${q(cmd.usage)},`), `syntaxe absente ou différente : ${cmd.id}`);
    for (const name of cmd.names) assert.ok(dart.includes(`${q(name)}: ${q(cmd.id)},`), `alias absent : ${name}`);
  }
  for (const needle of ["Future<String?> _askTyped(", "host.confirmDialog(c.text(0))", "RegExp(r'%(%|\\d+)')"]) assert.ok(dart.includes(needle), needle);
});
