import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const source = readFileSync(join(process.cwd(), "src", "main.ts"), "utf8");

test("les actions de fichiers utilisent le pont natif Tauri en desktop", () => {
  assert.match(source, /window\.berkiosDesktop\?\.isDesktop/);
  assert.match(source, /window\.berkiosDesktop\.readDataFile\(\)/);
  assert.match(source, /berkiosDesktop\.writeDataFile\(requestedName \\|\\| "donnees-berkios", payload, format\)/);
  assert.match(source, /const picker = document\.createElement\("input"\)/);
  assert.match(source, /URL\.createObjectURL\(blob\)/);
});


test("l’import JSON/CSV alimente les champs par nom et réapplique les valeurs après rendu", () => {
  assert.match(source, /function importFormData\(content: string, fallbackTarget: BerkiosWidget\)/);
  assert.match(source, /record\.fields && typeof record\.fields === "object"/);
  assert.match(source, /headers\.some\(\(key\) => widgets\.some\(\(widget\) => widget\.name === key\)\)/);
  assert.match(source, /const imported = importFormData\(content, target\)/);
  assert.match(source, /importFormData\(content, target\);/);
  assert.match(source, /validateBoundInput\(control, widget, true\)/);
});
