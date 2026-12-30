import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { generateInterfaces } from "../src/excel-interfaces.mjs";
import { createEmptyProject, parseProject, serializeProject } from "../src/model/project.ts";

const root = resolve(import.meta.dirname, "..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

test("le générateur du Studio est identique à celui du moteur Excel (une seule logique)", () => {
  assert.equal(read("src/excel-interfaces.mjs"), read("../excel_engine/src/interface-generator.mjs"));
});

test("l'import navigateur crée une interface par feuille via le générateur", () => {
  const source = read("src/excel-import-browser.ts");
  assert.match(source, /generateInterfaces\(\{ sheets, userForms, navigation, layouts \}\)/);
  assert.match(source, /project\.interfaces = generated\.interfaces/);
  assert.match(source, /project\.dataModels = generated\.dataModels/);
});

test("le projet généré depuis le classeur Épargne est accepté tel quel par parseProject", () => {
  const { sheets } = JSON.parse(read("../excel_engine/tests/fixtures/modele-epargne.sheets.json"));
  const generated = generateInterfaces({ sheets });
  const project = createEmptyProject("standalone");
  const main = generated.interfaces.find((i) => i.id === generated.mainInterfaceId)!;
  Object.assign(project, { dataModels: generated.dataModels, dataRelations: generated.dataRelations, interfaces: generated.interfaces, activeInterfaceId: main.id, mainInterfaceId: main.id, canvas: main.canvas, widgets: main.widgets });
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.error);
  if (!parsed.ok) return;
  assert.equal(parsed.project.interfaces.length, 5);
  const count = (list: { widgets: unknown[] }[]) => list.reduce((n, i) => n + i.widgets.length, 0);
  assert.equal(count(parsed.project.interfaces), count(generated.interfaces), "aucun composant perdu à la normalisation");
  assert.equal(parsed.project.dataModels.length, 2);
  assert.equal(parsed.project.dataRelations?.length, 1);
});
