import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject, serializeProject, type DataModelField } from "../src/model/project.ts";
import { isKeyField } from "../src/model/relations.ts";
import {
  FIELD_TYPES, applyFieldType, moveField, parseDefaultValue, togglePrimaryKey, uniqueFieldName, validateDesignerFields,
} from "../src/model-designer.ts";

const f = (name: string, type: DataModelField["type"] = "TEXT", extra: Partial<DataModelField> = {}): DataModelField => ({ name, type, ...extra });

test("les 18 types métier et les 4 anciens types sont proposés", () => {
  assert.equal(FIELD_TYPES.length, 22);
  assert.equal(new Set(FIELD_TYPES.map((t) => t[0])).size, 22);
});

test("clé primaire : une seule à la fois, rend le champ obligatoire, se retire au second clic", () => {
  const fields = [f("id", "AUTONUMBER"), f("code")];
  assert.equal(togglePrimaryKey(fields, 1), true);
  assert.equal(fields[1].primaryKey, true);
  assert.equal(fields[1].required, true);
  assert.equal(togglePrimaryKey(fields, 0), true);
  assert.equal(fields[1].primaryKey, undefined, "l'ancienne clé est retirée");
  assert.equal(togglePrimaryKey(fields, 0), false);
  assert.equal(fields[0].primaryKey, undefined);
});

test("une clé primaire déclarée devient une clé pour les relations, même sans type NuméroAuto", () => {
  assert.equal(isKeyField(f("code")), false);
  assert.equal(isKeyField(f("code", "TEXT", { primaryKey: true })), true);
});

test("changer le type retire les propriétés devenues sans objet", () => {
  const field = f("prix", "CURRENCY", { currency: "USD", displayFormat: "currency", formula: "a*b", options: ["x"], defaultValue: 3 });
  applyFieldType(field, "TEXT");
  assert.deepEqual(field, { name: "prix", type: "TEXT", defaultValue: 3, options: ["x"] }); // une liste de valeurs vaut aussi pour un texte (CHECK … IN)
  applyFieldType(field, "AUTONUMBER");
  assert.equal(field.required, true);
  assert.equal("defaultValue" in field, false, "NuméroAuto n'a pas de valeur par défaut");
});

test("monter / descendre ne sort pas des bornes", () => {
  const fields = [f("a"), f("b"), f("c")];
  assert.equal(moveField(fields, 2, -1), 1);
  assert.deepEqual(fields.map((x) => x.name), ["a", "c", "b"]);
  assert.equal(moveField(fields, 0, -1), 0);
  assert.equal(moveField(fields, 2, 1), 2);
});

test("noms uniques générés et validation (invalide, doublon, liste sans option, formule vide)", () => {
  assert.equal(uniqueFieldName([f("nouveau_champ"), f("Nouveau_Champ_2")]), "nouveau_champ_3");
  assert.equal(validateDesignerFields([f("ok"), f("autre")]), null);
  assert.match(validateDesignerFields([f("a b")])?.message ?? "", /Nom de champ invalide ou en doublon/);
  assert.equal(validateDesignerFields([f("a"), f("A")])?.index, 1);
  assert.match(validateDesignerFields([f("statut", "DROPDOWN")])?.message ?? "", /liste de choix/);
  assert.match(validateDesignerFields([f("calc", "FORMULA")])?.message ?? "", /formule/);
  assert.equal(validateDesignerFields([f("statut", "DROPDOWN", { options: ["A"] })]), null);
});

test("valeur par défaut typée selon le champ", () => {
  assert.equal(parseDefaultValue("INTEGER", "12"), 12);
  assert.equal(parseDefaultValue("DECIMAL", "1,5"), 1.5);
  assert.equal(parseDefaultValue("BOOLEAN", "true"), true);
  assert.equal(parseDefaultValue("TEXT", "  salut "), "salut");
  assert.equal(parseDefaultValue("TEXT", "  "), undefined);
  assert.deepEqual(parseDefaultValue("INTEGER", "abc"), { error: "nombre" });
});

test("description et clé primaire survivent à la sauvegarde / réouverture du projet", () => {
  const p = createEmptyProject("autonomous");
  p.dataModels = [{ id: "m", name: "M", persistence: "sqlite", fields: [f("code", "TEXT", { primaryKey: true, required: true, description: "  Code unique  " }), f("lib")] }];
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (!back.ok) return;
  const [code, lib] = back.project.dataModels[0].fields;
  assert.equal(code.primaryKey, true);
  assert.equal(code.description, "Code unique");
  assert.equal("primaryKey" in lib, false);
  assert.equal("description" in lib, false);
});
