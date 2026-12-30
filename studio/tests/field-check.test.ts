import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fieldResolver, translateCheckExpression, validateFieldCheck, identOf } from "../src/model/field-check.ts";
import { applyFieldType } from "../src/model-designer.ts";
import type { DataModelField } from "../src/model/project.ts";

const require = createRequire(import.meta.url);
const core = require("../../data-core/src/checks.cjs");
const ident = require("../../data-core/src/identifiers.cjs");

const fields: DataModelField[] = [{ name: "Code", type: "TEXT" }, { name: "Prénom du client", type: "TEXT" }, { name: "Prix", type: "DECIMAL" }, { name: "Remise", type: "PERCENTAGE" }];
const dcResolver = core.makeResolver(fields.map((f) => ({ field: f, name: ident.identOf(f.name, "champ") })));

test("la traduction CHECK du Studio est identique à celle de data-core", () => {
  const cases = [
    "length(Code) = 4", "Prix >= 0 AND (Remise IS NULL OR Remise <= Prix)", "prénom_du_client LIKE 'A%'", "Code IN ('a', 'b''c')",
    "Prix BETWEEN 1 AND 10", "NOT (Prix = 0)", "Prix != 3", "Prix >= 0 ET Remise <= 100", "abs(Prix) < 1.5", "lower(Code) = 'x'",
    "a; DROP", "Code = 'ouvert", "(Prix = 1", "Prix = 1)", "inconnu = 1", "Prix = 1 -- fin", "", "x".repeat(301),
  ];
  for (const c of cases) {
    let a: string, b: string;
    try { a = translateCheckExpression(c, fieldResolver(fields)); } catch (e) { a = "ERR:" + (e as Error).message; }
    try { b = core.translateCheckExpression(c, dcResolver); } catch (e) { b = "ERR:" + (e as Error).message; }
    assert.equal(a, b, c);
  }
  assert.equal(identOf("Prénom du client"), ident.identOf("Prénom du client"));
});

test("validateFieldCheck : bornes, liste numérique, expression", () => {
  assert.equal(validateFieldCheck({ name: "Prix", type: "DECIMAL", minValue: 0, maxValue: 10, check: "Prix > 1" }, fields), null);
  assert.match(validateFieldCheck({ name: "Prix", type: "DECIMAL", minValue: 5, maxValue: 1 }, fields)!, /dépasse/);
  assert.match(validateFieldCheck({ name: "Prix", type: "DECIMAL", options: ["1", "deux"] }, fields)!, /nombres/);
  assert.match(validateFieldCheck({ name: "Code", type: "TEXT", check: "Code = 1; DROP" }, fields)!, /refusé/);
  assert.equal(validateFieldCheck({ name: "Actif", type: "BOOLEAN", check: "n'importe quoi" }, fields), null);
});

test("changer le type nettoie les contraintes devenues sans objet", () => {
  const f: DataModelField = { name: "n", type: "DECIMAL", options: ["1"], minValue: 0, maxValue: 5, check: "n > 0" };
  applyFieldType(f, "TEXT");
  assert.deepEqual([f.minValue, f.maxValue, f.options, f.check], [undefined, undefined, ["1"], "n > 0"]);
  applyFieldType(f, "BOOLEAN");
  assert.deepEqual([f.options, f.check], [undefined, undefined]);
});
