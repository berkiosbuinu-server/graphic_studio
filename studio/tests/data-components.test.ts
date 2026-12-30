import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coerceCellValue, gridColumns, gridRecords, parseGridRows } from "../src/model/data-grid.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("les cinq composants de données sont prêts", () => {
  for (const id of ["data.datagrid", "data.cellules.modifiables", "layout.carte.donnees.unique", "layout.tooltip", "layout.linearprogress"]) {
    const start = catalog.indexOf(`"id": "${id}"`);
    assert.ok(start >= 0, id);
    assert.match(catalog.slice(catalog.lastIndexOf("{", start), catalog.indexOf("}", start)), /"status": "ready"/, id);
  }
});

test("DataGrid : lignes saisies à la main", () => {
  assert.deepEqual(parseGridRows("a; b\n\n c ;d\te"), [["a", "b"], ["c", "d", "e"]]);
  assert.deepEqual(gridColumns(["Réf", " Nom "], []), ["Réf", "Nom"]);
  assert.deepEqual(gridColumns([], [["a"], ["b", "c"]]), ["Colonne 1", "Colonne 2"]);
  const records = gridRecords(["Réf", "Nom"], "A1; Clavier\nA2");
  assert.deepEqual(records, [{ "Réf": "A1", Nom: "Clavier", __recordId: "row-0" }, { "Réf": "A2", Nom: "", __recordId: "row-1" }]);
});

test("cellules modifiables : conversion selon le type du champ", () => {
  assert.equal(coerceCellValue("12,5", "DECIMAL"), 12.5);
  assert.equal(coerceCellValue("1 200", "INTEGER"), 1200);
  assert.equal(coerceCellValue("abc", "INTEGER"), "abc");
  assert.equal(coerceCellValue("", "CURRENCY"), "");
  assert.equal(coerceCellValue("Oui", "BOOLEAN"), true);
  assert.equal(coerceCellValue("non", "BOOLEAN"), false);
  assert.equal(coerceCellValue(" texte ", "TEXT"), " texte ");
});

test("l’aperçu branche l’édition de cellules, les infobulles et la progression", () => {
  assert.match(main, /input\[data-cell-edit\]/);
  assert.match(main, /updateModelRecord\(modelId, recordId, \{ \[key\]: coerceCellValue/);
  assert.match(main, /role="tooltip"/);
  assert.match(main, /showFloatingTooltip/);
  assert.match(readFileSync(new URL("../src/model/progress-styles.ts", import.meta.url), "utf8"), /is-indeterminate/, "le mode indéterminé est rendu par le moteur des styles de progression");
  assert.match(css, /\.table-cell-input/);
  assert.match(css, /\.w-tooltip-bubble/);
  assert.match(css, /@keyframes w-progress-slide/);
});
