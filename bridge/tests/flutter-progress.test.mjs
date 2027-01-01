// Styles de barre de progression dans l'application Flutter générée — contrôles structurels (Flutter/Dart ne sont pas
// disponibles dans la CI de l'archive : ces tests ne remplacent pas `flutter analyze` ni un essai sur appareil).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure, checkPrivateCallScope } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const progressDart = readFileSync(path.join(root, "bridge/runtime/berkios_progress.dart"), "utf8");
const example = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/progression/atelier-progression.berkios.json"), "utf8"));
const STYLES = ["linear", "striped", "playstore", "segments", "dots", "steps", "battery", "circular", "snake", "clock", "gauge", "wave"];

test("le moteur Dart des styles est structurellement valide et porte les 12 styles du Studio", () => {
  assert.deepEqual(checkDartStructure(progressDart), { ok: true });
  assert.deepEqual(checkPrivateCallScope(progressDart), { ok: true });
  const ts = readFileSync(path.join(root, "studio/src/model/progress-styles.ts"), "utf8");
  const tsIds = [...ts.slice(ts.indexOf("export const PROGRESS_STYLES"), ts.indexOf("const BY_ID")).matchAll(/\{ id: "([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tsIds, STYLES);
  for (const id of STYLES) assert.ok(progressDart.includes(`'${id}'`), `style « ${id} » absent de berkios_progress.dart`);
  for (const id of STYLES.filter((s) => s !== "linear")) assert.match(progressDart, new RegExp(`case '${id}':`), `case « ${id} »`);
});

test("l'application d'exemple génère des widgets de progression natifs pour chaque style", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-progress-"));
  try {
    await generateFlutterProject(example, dir);
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    assert.match(main, /import 'berkios_progress\.dart';/);
    assert.match(main, /BerkiosProgress\(style: pStyle,/);
    assert.deepEqual(checkDartStructure(main), { ok: true });
    assert.deepEqual(checkPrivateCallScope(main), { ok: true });
    await access(path.join(dir, "lib/berkios_progress.dart"));
    assert.equal(await readFile(path.join(dir, "lib/berkios_progress.dart"), "utf8"), progressDart);
    const embedded = main.match(/"progressStyle\\?":\\?"([a-z]+)\\?"/g) ?? [];
    const used = new Set(embedded.map((m) => m.match(/([a-z]+)\\?"$/)[1]));
    for (const id of STYLES) assert.ok(used.has(id), `style « ${id} » absent des données de l'application générée`);
    assert.match(main, /"progressColor\\?":\\?"#f59e0b/);
    assert.match(main, /"progressCount\\?":\\?20/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
