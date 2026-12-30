import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// L'éditeur de modèle (vue Création de table) vit dans model-designer.ts ; main.ts garde le câblage et les enregistrements.
const source = readFileSync(resolve(import.meta.dirname, "../src/main.ts"), "utf8")
  + "\n" + readFileSync(resolve(import.meta.dirname, "../src/model-designer.ts"), "utf8");

test("Sources de données expose un éditeur des modèles de données", () => {
  assert.match(source, /MODÈLES DE DONNÉES/);
  assert.match(source, /data-models-section/);
  assert.match(source, /data-model-action="add"/);
  assert.match(source, /data-model-field="persistence"/);
});

test("l’éditeur prend en charge les champs typés et leur validation", () => {
  assert.match(source, /Nom de champ invalide ou en doublon/);
  assert.match(source, /"TEXT","Texte \/ Text"/);
  assert.match(source, /"INTEGER","Entier \/ Integer"/);
  assert.match(source, /"DECIMAL","Décimal \/ Decimal"/);
  assert.match(source, /"CURRENCY","Devise \/ Currency"/);
  assert.match(source, /"PERCENTAGE","Pourcentage \/ Percentage"/);
  assert.match(source, /"FORMULA","Formule \/ Formula"/);
  assert.match(source, /"DROPDOWN","Liste de choix \/ Dropdown"/);
  assert.match(source, /"AUTONUMBER","Numéro auto \/ Auto number"/);
  assert.match(source, /"JSON","JSON structuré \/ JSON"/);
  assert.match(source, /"string","Texte \(ancien format\)"/);
  assert.match(source, /data-editor-field-required/);
});

test("les modifications de modèles passent par la sauvegarde du projet", () => {
  assert.match(source, /commit\(\); renderInspector\(\);/);
  assert.match(source, /data-model-action="delete-field"/);
  assert.match(source, /data-model-action="seed"/);
});


test("les modèles sont accessibles depuis Sources de données et plus dans les propriétés du projet", () => {
  assert.match(source, /data-ribbon="data"/);
  assert.match(source, /id="source-data-models"/);
  assert.match(source, /id="rb-new-data-model"/);
  const projectPanel = source.slice(source.indexOf("function projectPanel(): string"), source.indexOf("function renderInspector()"));
  assert.doesNotMatch(projectPanel, /MODÈLES DE DONNÉES/);
});

test("l’inspecteur permet de lier les composants de saisie et les tableaux aux modèles", () => {
  assert.match(source, /function widgetDataBindingMarkup\(w: BerkiosWidget\)/);
  assert.match(source, /data-widget-data-binding/);
  assert.match(source, /binding\.modelId/);
  assert.match(source, /binding\.field/);
  assert.match(source, /binding\.direction/);
  assert.match(source, /widgetDataBindingMarkup\(w\)/);
});

test("la sélection d’un modèle initialise le champ et la direction de liaison", () => {
  assert.match(source, /case "binding\.modelId"/);
  assert.match(source, /field: model\.fields\[0\].*name \|\| ""/);
  assert.match(source, /case "binding\.field"/);
  assert.match(source, /case "binding\.direction"/);
});

test("Nouveau modèle ouvre un éditeur dédié sans fenêtre prompt", () => {
  assert.match(source, /function openDataModelEditor\(modelId\?: string\)/);
  assert.match(source, /data-model-editor-modal/);
  assert.match(source, /data-model-editor-add-field/);
  assert.match(source, /Enregistrer le modèle/);
  assert.match(source, /openDataModelEditor\(\);/);
  assert.doesNotMatch(source, /const raw = window\.prompt\("Nom du modèle/);
});

test("éditeur de modèle valide les noms et permet de choisir les types de champs", () => {
  assert.match(source, /data-editor-field-name/);
  assert.match(source, /data-editor-field-type/);
  assert.match(source, /data-editor-field-required/);
  assert.match(source, /Nom de champ invalide ou en doublon/);
  assert.match(source, /Ajouter les champs d’exemple/);
});

test("la soumission crée un enregistrement du modèle et actualise les tableaux liés", () => {
  assert.match(source, /function collectBoundModelValues\(modelId: string\)/);
  assert.match(source, /async function createModelRecord\(modelId: string/);
  assert.match(source, /window\.berkiosDesktop\.dataCreate\(modelId, values\)/);
  assert.match(source, /localStorage\.setItem\(modelRecordsStorageKey\(modelId\)/);
  assert.match(source, /await createModelRecord\(modelId, values\)/);
  assert.match(source, /await refreshModelTableWidgets\(modelId\)/);
  assert.match(source, /Aucun enregistrement\./);
});

test("les tableaux liés rechargent les enregistrements du modèle au démarrage", () => {
  assert.match(source, /async function refreshModelTableWidgets\(modelId: string\)/);
  assert.match(source, /window\.berkiosDesktop\.dataList\(modelId\)/);
  assert.match(source, /berkios\.graphic\.model-records\.v1:/);
  assert.match(source, /Chargement du modèle dans le tableau impossible/);
});

test("la persistance choisie par le modèle distingue mémoire et SQLite", () => {
  assert.match(source, /if \(model\.persistence !== "sqlite"\)/);
  assert.match(source, /runtimeModelRecords\.set\(modelId, records\)/);
  assert.match(source, /window\.berkiosDesktop\.dataCreate\(modelId, values\)/);
  assert.match(source, /window\.berkiosDesktop\.dataList\(modelId\)/);
  assert.match(source, /field\.required && \(!Object\.prototype\.hasOwnProperty\.call\(values, field\.name\)/);
});


test("les tableaux de modèles exposent les actions Modifier et Supprimer", () => {
  const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(source, /data-model-record-action="edit"/);
  assert.match(source, /data-model-record-action="delete"/);
  assert.match(source, /async function updateModelRecord/);
  assert.match(source, /async function deleteModelRecord/);
  assert.match(source, /loadModelRecordIntoForm/);
  assert.match(source, /runtimeEditingRecordIds\.set\(modelId, record\.id\)/);
});


test("les types avancés conservent leur configuration et valident les données saisies", () => {
  const projectModel = readFileSync(resolve(import.meta.dirname, "../src/model/project.ts"), "utf8");
  assert.match(projectModel, /export type DataModelFieldType/);
  assert.match(projectModel, /currency\?: string/);
  assert.match(projectModel, /displayFormat\?: string/);
  assert.match(projectModel, /customFormat\?: string/);
  assert.match(projectModel, /formula\?: string/);
  assert.match(projectModel, /options\?: string\[\]/);
  assert.match(projectModel, /allowedFieldTypes/);
  assert.match(source, /data-editor-field-currency/);
  assert.match(source, /data-editor-field-formula/);
  assert.match(source, /data-editor-field-options/);
  assert.match(source, /doit être un nombre entier/);
  assert.match(source, /adresse e-mail.*invalide/);
  assert.match(source, /doit contenir un JSON valide/);
});

test("les sources peuvent être importées, exportées et dupliquées", () => {
  assert.match(source, /sources-export/);
  assert.match(source, /sources-import-file/);
  assert.match(source, /data-duplicate-source/);
  assert.match(source, /Impossible d’enregistrer les sources de données/);
});


test("l’éditeur expose les 18 types métier et les formats standards de type tableur", () => {
  for (const type of ["TEXT","INTEGER","DECIMAL","CURRENCY","DATE","TIME","DATETIME","BOOLEAN","PERCENTAGE","FORMULA","HYPERLINK","EMAIL","PHONE","IMAGE","FILE","DROPDOWN","AUTONUMBER","JSON"]) assert.match(source, new RegExp(`\\[\\"${type}\\"`));
  for (const format of ["decimal2","thousands","scientific","fraction","percent2","accounting","date-iso","date-long","time-seconds","zero-pad","uppercase","custom"]) assert.match(source, new RegExp(format));
  assert.match(source, /data-editor-field-format/);
  assert.match(source, /formatModelCell/);
});
