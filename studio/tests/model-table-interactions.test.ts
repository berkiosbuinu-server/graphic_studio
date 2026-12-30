import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("les tableaux affichent une recherche instantanée et le nombre de résultats", () => {
  assert.match(source, /data-table-search=/);
  assert.match(source, /state\.query = tableSearch\.value/);
  assert.match(source, /résultat\(s\)/);
});

test("les colonnes peuvent être triées dans les deux sens", () => {
  assert.match(source, /data-table-sort=/);
  assert.match(source, /state\.sortDirection === "asc" \? "desc" : "asc"/);
  assert.match(source, /localeCompare\(String\(bv \?\? ""\), "fr", \{ numeric: true, sensitivity: "base" \}\)/);
});

test("les tableaux proposent une pagination et conservent les actions métier", () => {
  assert.match(source, /const pageSize = 8/);
  assert.match(source, /data-table-page="prev"/);
  assert.match(source, /data-table-page="next"/);
  assert.match(source, /data-model-record-action="edit"/);
  assert.match(source, /data-model-record-action="delete"/);
});

test("les commandes du tableau ont des styles adaptables", () => {
  assert.match(css, /model-table-toolbar/);
  assert.match(css, /model-table-pagination/);
});

test("les tableaux liés chargent les enregistrements au démarrage de l’aperçu", () => {
  assert.match(source, /runtimeModelTablesLoaded\.has\(modelId\)/);
  assert.match(source, /refreshModelTableWidgets\(modelId\)\.catch/);
  assert.match(source, /runtimeModelTablesLoaded\.clear\(\)/);
});

test("les tableaux peuvent ajouter une ligne avec Tab depuis la dernière cellule", () => {
  assert.match(source, /tableAddRowOnTab/);
  assert.match(source, /Dernière cellule de la dernière ligne : Tab ajoute une ligne/);
  assert.match(source, /rows\.push\(\{ \.\.\.Object\.fromEntries\(columns\.map/);
});

test("la casse des cellules est configurable et la taille du texte ne pilote plus la largeur mesurée", () => {
  assert.match(source, /tableTextTransform/);
  assert.match(source, /toLocaleUpperCase\("fr"\)/);
  assert.match(source, /toLocaleLowerCase\("fr"\)/);
  assert.match(source, /const measureFont = `\$\{fontWeight\} 14px/);
});

test("la police Arial Black est proposée et les bordures utilisent les côtés de la grille", () => {
  assert.match(source, /"Arial Black"/);
  assert.match(css, /\.fake-table\.dt th, \.fake-table\.dt td \{/);
  assert.match(css, /border-right:calc\(var\(--table-border-width/);
  assert.match(css, /border-bottom:calc\(var\(--table-border-width/);
});

test("v0.7.270 : le tableau est un vrai DataTable (<table>, thead, tbody) dans un conteneur défilant", () => {
  assert.match(source, /<table class="\$\{tableClasses\}"/);
  assert.match(source, /<thead><tr>\$\{orderedHeaders\}<\/tr><\/thead><tbody>/);
  assert.match(source, /class="dt-scroll"/);
  assert.doesNotMatch(source, /grid-template-columns:\$\{gridColumns/);
  assert.match(css, /\.dt-scroll \{[^}]*overflow:auto/);
  assert.match(css, /\.fake-table\.dt thead th \{ position:sticky/);
});

test("v0.7.270 : responsive — défilement horizontal par défaut et mode cartes sous 520 px", () => {
  assert.match(css, /container-type:inline-size/);
  assert.match(css, /@container \(max-width: 520px\)/);
  assert.match(css, /content:attr\(data-label\)/);
  assert.match(source, /tableResponsiveMode/);
});

test("v0.7.270 : aucun cadre autour du composant et bordure extérieure désactivée par défaut", () => {
  assert.match(source, /TABLE_FRAMELESS = ";border:0;border-radius:0;padding:0;box-shadow:none;"/);
  assert.match(source, /--table-border-outer:\$\{w\.tableBorderOuter === true \? "1" : "0"\}/);
  assert.match(css, /\.w-table \{ flex-direction: column; align-items: stretch; justify-content: flex-start !important; padding: 0;/);
});

test("v0.7.270 : une seule taille de texte pilotée par --table-font-size pour en-têtes, cellules et saisies", () => {
  assert.match(css, /font-size:var\(--table-font-size,14px\)/);
  assert.match(css, /\.fake-table\.dt th, \.fake-table\.dt td \{[^}]*font:inherit; font-size:inherit/);
  assert.match(css, /\.table-cell-input \{[^}]*font-size:inherit/);
  assert.doesNotMatch(css, /\.fake-table \{ display: grid; grid-template-columns: 1fr 1\.6fr 1fr; gap: 0; font-size: 12px/);
});

test("v0.7.271 : Tab ajoute une ligne avec « Cellules modifiables » comme avec l’édition Excel, dans tous les modes", () => {
  assert.match(source, /const tableIsEditable = \(w: BerkiosWidget \| undefined\)/);
  assert.match(source, /w\?\.tableEditable === true \|\| w\?\.tableCellEditing === true|w\.tableEditable === true \|\| w\.tableCellEditing === true/);
  // l'option n'est plus réservée au mode Excel
  assert.match(source, /data-f="tableEditable"[^\n]*\n\s*<label class="check-row"><input type="checkbox" data-f="tableAddRowOnTab"/);
  assert.match(source, /async function appendTableRow\(table: BerkiosWidget\)/);
  assert.match(source, /table\.tableAddRowOnTab === true && tableIsEditable\(table\)/);
});

test("v0.7.271 : Tab / Maj+Tab parcourent les cellules ligne par ligne et ne piègent plus le focus", () => {
  assert.match(source, /cells\[position \+ \(backwards \? -1 : 1\)\]/);
  assert.match(source, /data-table-add-row=/);
});
