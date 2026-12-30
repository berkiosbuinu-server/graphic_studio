import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "../src/main.ts"), "utf8");

test("les confirmations sensibles utilisent la boîte de dialogue intégrée", () => {
  assert.match(source, /askConfirm\(\"Supprimer définitivement cet enregistrement/);
  assert.match(source, /askConfirm\(`Supprimer le champ/);
  assert.match(source, /askConfirm\(`Supprimer le modèle/);
  assert.doesNotMatch(source, /window\.confirm\s*\(/);
});

test("les saisies interactives n'utilisent pas window.prompt", () => {
  assert.match(source, /async function askValue\(/);
  assert.match(source, /await askValue\(\"Authentification de la source/);
  assert.match(source, /await askValue\(\"Corps de la requête/);
  assert.match(source, /async function ensureBridgeToken\(\): Promise<boolean>/);
  assert.doesNotMatch(source, /window\.prompt\s*\(/);
});
