import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUTTON_ACTION_TYPES } from "../src/model/project.ts";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("déclare les actions de persistance locale des formulaires", () => {
  assert.ok(BUTTON_ACTION_TYPES.includes("save-form-local"));
  assert.ok(BUTTON_ACTION_TYPES.includes("restore-form-local"));
});

test("l’inspecteur expose les deux actions de persistance", () => {
  assert.match(source, /Enregistrer les données localement/);
  assert.match(source, /Restaurer les données enregistrées/);
});

test("la persistance est isolée par projet et interface et gère les erreurs de stockage", () => {
  assert.match(source, /berkios\.form-data\.v1:/);
  assert.match(source, /localStorage\.setItem\(storageKey/);
  assert.match(source, /localStorage\.getItem\(storageKey\)/);
  assert.match(source, /Enregistrement local impossible/);
  assert.match(source, /Restauration impossible/);
});
