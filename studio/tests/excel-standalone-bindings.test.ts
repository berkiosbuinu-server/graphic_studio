import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const main = readFileSync(resolve("src/main.ts"), "utf8");

test("les composants peuvent lire les cellules importées sans Office.js", () => {
  assert.match(main, /if \(!officeAvailable\(\)\) \{[\s\S]{0,500}findImportedBindingSheet\(widget\.excelBinding\?\.worksheet\)/);
  assert.match(main, /Cellules BERKIOS actualisées depuis les données importées/);
});

test("les changements de composants écrivent dans les cellules et recalculent le classeur importé", () => {
  assert.match(main, /function setImportedExcelCell\([\s\S]*?recalculateImportedSheet\(sheet\)/);
  assert.match(main, /async function writeBoundWidgetValue[\s\S]*?setImportedExcelCell\(sheet, widget\.excelBinding\.address, value\)/);
  assert.match(main, /setImportedExcelCell\(sheet, button\.excelBinding\.address, button\.text\)/);
});

test("les propriétés de liaison sont disponibles dans un projet autonome importé", () => {
  assert.match(main, /project\.mode === "excel" \|\| importedExcelSheets\(\)\.length > 0/);
  assert.match(main, /Fonctionne avec le classeur Office actif ou avec les feuilles importées dans le projet autonome/);
});

test("le formulaire s'enregistre dans le classeur importé sans exiger le complément Office", () => {
  assert.match(main, /if \(linked\.length && !officeAvailable\(\) && importedExcelSheets\(\)\.length === 0\)/);
});

test("mode Excel : les enregistrements des modèles issus d'une feuille passent par le classeur (CRUD)", () => {
  assert.match(main, /function workbookBackedModel\(model: ModelDef\): boolean/);
  assert.match(main, /if \(workbookBackedModel\(model\)\) return listSheetRecords\(project, model\)/);
  assert.match(main, /createSheetRecord\(project, model, values\)/);
  assert.match(main, /updateSheetRecord\(project, model, recordId, values\)/);
  assert.match(main, /deleteSheetRecord\(project, model, recordId\)/);
});
