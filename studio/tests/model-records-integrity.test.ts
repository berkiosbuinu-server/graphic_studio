import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Exécute pour de vrai le bloc « Enregistrements des modèles métier » de main.ts
 * (extrait du source, avec des doublures minimales pour le DOM et le stockage).
 */
const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const start = source.indexOf("/* ───────────── Enregistrements des modèles métier");
const end = source.indexOf("function validateBoundInput(");
assert.ok(start > 0 && end > start, "bloc d'enregistrements introuvable dans main.ts");
const relationsUrl = pathToFileURL(resolve(import.meta.dirname, "../src/model/relations.ts")).href;
const sheetRecordsUrl = pathToFileURL(resolve(import.meta.dirname, "../../excel_engine/src/sheet-records.mjs")).href;

const preamble = `
import { checkChildWrite, planParentDelete, planParentKeyUpdate } from ${JSON.stringify(relationsUrl)};
import { resolveSheetModel, listSheetRecords, createSheetRecord, updateSheetRecord, deleteSheetRecord, findDuplicate } from ${JSON.stringify(sheetRecordsUrl)};
export const project: any = { dataModels: [], dataRelations: [], widgets: [] };
const runtimeModelRecords = new Map<string, any[]>();
export const runtimeTableData = new Map<string, any[]>();
const runtimeFormValues = new Map<string, string>();
const runtimeEditingRecordIds = new Map<string, string>();
const store: Record<string, string> = {};
export const storage = store;
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
const window: any = {};
const canvasEl: any = { querySelectorAll: () => [], querySelector: () => null };
type BerkiosWidget = any;
const CSS = { escape: (v: string) => v };
function renderCanvas() {}
function toast() {}
function officeAvailable() { return false; }
function importedExcelSheets() { return project.excelWorkbook?.sheets ?? []; }
let dirty = false;
function saveAutosave() {}
const $: any = () => ({ hidden: true });
function renderImportedExcelGrid() {}
function validateBoundInput() { return true; }
export function resetRecords() { runtimeModelRecords.clear(); runtimeTableData.clear(); for (const k of Object.keys(store)) delete store[k]; }
`;
const exportsTail = `
export { createModelRecord, updateModelRecord, deleteModelRecord, listModelRecords, refreshModelTableWidgets, validateModelValues, importFormData, resetBoundModelForm, focusBoundModelField, FieldError };
`;
const dir = mkdtempSync(join(tmpdir(), "berkios-records-"));
const file = join(dir, "records.ts");
writeFileSync(file, preamble + source.slice(start, end) + exportsTail);
const m = await import(pathToFileURL(file).href);

const clients = { id: "clients", name: "Clients", persistence: "sqlite", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "nom", type: "TEXT", required: true }, { name: "email", type: "EMAIL" }] };
const commandes = { id: "commandes", name: "Commandes", persistence: "sqlite", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "client_id", type: "INTEGER" }, { name: "total", type: "CURRENCY" }] };
const lignes = { id: "lignes", name: "Lignes", persistence: "memory", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "commande_id", type: "INTEGER" }] };
const rel = (id: string, parent: string, child: string, childField: string, over = {}) => ({
  id, name: id, parentModelId: parent, parentField: "id", childModelId: child, childField, type: "one-to-many",
  enforceIntegrity: true, cascadeUpdate: false, cascadeDelete: false, joinType: 1, ...over,
});
function setup(relations: unknown[] = []) {
  m.resetRecords();
  m.project.dataModels = [clients, commandes, lignes];
  m.project.dataRelations = relations;
  m.project.widgets = [];
}

test("numéros automatiques, validation des champs et persistance mémoire / navigateur", async () => {
  setup();
  const a = await m.createModelRecord("clients", { nom: "Alice", email: "a@b.cd" });
  const b = await m.createModelRecord("clients", { nom: "Bob" });
  assert.deepEqual([a.values.id, b.values.id], [1, 2]);
  await assert.rejects(m.createModelRecord("clients", {}), /obligatoire/);
  await assert.rejects(m.createModelRecord("clients", { nom: "X", email: "pas-un-email" }), /adresse e-mail.*invalide/);
  await assert.rejects(m.createModelRecord("commandes", { client_id: 1.5 }), /nombre entier/);
  assert.ok(m.storage["berkios.graphic.model-records.v1:clients"], "modèle sqlite : conservé dans localStorage");
  await m.createModelRecord("lignes", { commande_id: 1 });
  assert.equal(m.storage["berkios.graphic.model-records.v1:lignes"], undefined, "modèle mémoire : rien n'est écrit");
});

test("intégrité : une clé étrangère inconnue est refusée, une valeur existante ou vide est acceptée", async () => {
  setup([rel("r1", "clients", "commandes", "client_id")]);
  const c = await m.createModelRecord("clients", { nom: "Alice" });
  await assert.rejects(m.createModelRecord("commandes", { client_id: 99 }), /Intégrité référentielle/);
  const ok = await m.createModelRecord("commandes", { client_id: c.values.id, total: 10 });
  assert.equal(ok.values.client_id, 1);
  await m.createModelRecord("commandes", { total: 5 }); // clé étrangère vide : permise
  assert.equal((await m.listModelRecords("commandes")).length, 2);
});

test("suppression du parent : refusée sans cascade, avec le nombre d'enregistrements bloquants", async () => {
  setup([rel("r1", "clients", "commandes", "client_id")]);
  const c = await m.createModelRecord("clients", { nom: "Alice" });
  await m.createModelRecord("commandes", { client_id: c.values.id });
  await assert.rejects(m.deleteModelRecord("clients", c.id), /Suppression impossible : 1 enregistrement/);
  assert.equal((await m.listModelRecords("clients")).length, 1);
});

test("suppression en cascade récursive : clients → commandes → lignes (modèles sqlite et mémoire mélangés)", async () => {
  setup([rel("r1", "clients", "commandes", "client_id", { cascadeDelete: true }), rel("r2", "commandes", "lignes", "commande_id", { cascadeDelete: true })]);
  const c1 = await m.createModelRecord("clients", { nom: "Alice" });
  const c2 = await m.createModelRecord("clients", { nom: "Bob" });
  const o1 = await m.createModelRecord("commandes", { client_id: c1.values.id });
  await m.createModelRecord("commandes", { client_id: c2.values.id });
  await m.createModelRecord("lignes", { commande_id: o1.values.id });
  await m.deleteModelRecord("clients", c1.id);
  assert.deepEqual((await m.listModelRecords("clients")).map((r: any) => r.values.nom), ["Bob"]);
  assert.equal((await m.listModelRecords("commandes")).length, 1);
  assert.equal((await m.listModelRecords("lignes")).length, 0);
});

test("modification de la clé du parent : bloquée sans cascade, propagée avec", async () => {
  setup([rel("r1", "clients", "commandes", "client_id")]);
  const c = await m.createModelRecord("clients", { nom: "Alice" });
  await m.createModelRecord("commandes", { client_id: c.values.id });
  await assert.rejects(m.updateModelRecord("clients", c.id, { id: 50 }), /Modification impossible/);
  m.project.dataRelations = [rel("r1", "clients", "commandes", "client_id", { cascadeUpdate: true })];
  await m.updateModelRecord("clients", c.id, { id: 50 });
  assert.equal((await m.listModelRecords("commandes"))[0].values.client_id, 50);
  assert.equal((await m.listModelRecords("clients"))[0].values.id, 50);
});

test("relation un-à-un : une même clé étrangère ne peut pas être réutilisée", async () => {
  setup([rel("r1", "clients", "commandes", "client_id", { type: "one-to-one" })]);
  const c = await m.createModelRecord("clients", { nom: "Alice" });
  const o = await m.createModelRecord("commandes", { client_id: c.values.id });
  await assert.rejects(m.createModelRecord("commandes", { client_id: c.values.id }), /un-à-un/);
  await m.updateModelRecord("commandes", o.id, { total: 3 }); // se modifier soi-même reste possible
});

test("les tableaux liés reçoivent les enregistrements dans l'ordre des champs avec leur identifiant", async () => {
  setup();
  m.project.widgets = [{ id: "t1", type: "table", visible: true, binding: { modelId: "clients", field: "" } }];
  const c = await m.createModelRecord("clients", { nom: "Alice" });
  await m.refreshModelTableWidgets("clients");
  assert.deepEqual(m.runtimeTableData.get("t1"), [{ id: 1, nom: "Alice", email: "", __recordId: c.id }]);
});

test("valeurs par défaut appliquées aux champs vides et clé primaire déclarée obligatoire et unique", async () => {
  setup();
  const produits = { id: "produits", name: "Produits", persistence: "sqlite", fields: [
    { name: "code", type: "TEXT", primaryKey: true, required: true },
    { name: "statut", type: "TEXT", defaultValue: "Brouillon" },
    { name: "stock", type: "INTEGER", defaultValue: 0 },
    { name: "actif", type: "BOOLEAN", defaultValue: true },
  ] };
  m.project.dataModels = [produits];
  const a = await m.createModelRecord("produits", { code: "A1" });
  assert.deepEqual([a.values.statut, a.values.stock, a.values.actif], ["Brouillon", 0, true]);
  const b = await m.createModelRecord("produits", { code: "B2", statut: "Validé" });
  assert.equal(b.values.statut, "Validé", "une valeur saisie n'est pas écrasée");
  await assert.rejects(m.createModelRecord("produits", { code: "A1" }), /Doublon dans la clé primaire/);
  await assert.rejects(m.createModelRecord("produits", {}), /obligatoire|doit être renseignée/);
  await assert.rejects(m.updateModelRecord("produits", b.id, { code: "A1" }), /Doublon dans la clé primaire/);
  await m.updateModelRecord("produits", b.id, { stock: 4 }); // se modifier soi-même reste possible
  assert.equal((await m.listModelRecords("produits")).find((r: any) => r.id === b.id).values.stock, 4);
});

test("importFormData : JSON { fields }, objet plat et CSV alimentent les composants par nom", () => {
  setup();
  m.project.widgets = [{ id: "w1", name: "nom", type: "input", visible: true }, { id: "w2", name: "ville", type: "input", visible: true }];
  const target = m.project.widgets[0];
  assert.deepEqual(m.importFormData('{"fields":{"nom":"Alice","ville":"Kinshasa","inconnu":1}}', target), { matched: 2, invalid: 0 });
  assert.deepEqual(m.importFormData('{"nom":"Bob"}', target), { matched: 1, invalid: 0 });
  assert.deepEqual(m.importFormData('nom;ville\n"Chloé";Goma', target), { matched: 2, invalid: 0 });
});

test("mode Excel : ajout, modification et suppression sont écrits dans la feuille du classeur (les lignes existantes sont visibles)", async () => {
  m.resetRecords();
  const cell = (value: unknown, type = typeof value === "number" ? "n" : "s") => ({ value, type });
  const sheet = { name: "Membres", range: "A1:B3", cells: { A1: cell("Nom"), B1: cell("Points"), A2: cell("Awa"), B2: cell(10), A3: cell("Ben"), B3: cell(20) } };
  const synth = { name: "Synthese", range: "A1:A1", cells: { A1: { type: "n", value: { value: null, formula: "=SUM(Membres!B2:B3)" } } } };
  m.project.dataModels = [{ id: "membres", name: "Membres", persistence: "sqlite", fields: [{ name: "nom", type: "TEXT", required: true }, { name: "points", type: "number" }] }];
  m.project.dataRelations = [];
  m.project.widgets = [];
  m.project.excelWorkbook = { sheets: [sheet, synth], definedNames: [] };
  m.project.excelTables = [{ name: "Membres", columns: [], rows: [] }];
  try {
    assert.deepEqual((await m.listModelRecords("membres")).map((r: any) => r.values.nom), ["Awa", "Ben"], "les lignes existantes du classeur sont lues");
    await m.createModelRecord("membres", { nom: "Chi", points: 5 });
    assert.equal(sheet.cells.A4.value, "Chi", "l'ajout retourne dans le classeur");
    assert.equal(sheet.cells.B4.value, 5);
    assert.equal(synth.cells.A1.value.calculatedValue, 35, "les formules qui totalisent la plage voient la nouvelle ligne");
    await assert.rejects(m.createModelRecord("membres", { points: 1 }), /obligatoire/, "la validation du modèle s'applique encore");
    await m.updateModelRecord("membres", "row:3", { points: 99 });
    assert.equal(sheet.cells.B3.value, 99);
    await m.deleteModelRecord("membres", "row:2");
    assert.deepEqual((await m.listModelRecords("membres")).map((r: any) => r.values.nom), ["Ben", "Chi"]);
    assert.equal(sheet.cells.A2.value, "Ben", "les lignes du dessous remontent");
    assert.equal(synth.cells.A1.value.calculatedValue, 104);
    assert.equal(m.storage["berkios.graphic.model-records.v1:membres"], undefined, "rien n'est dupliqué dans le stockage local");
  } finally { delete m.project.excelWorkbook; delete m.project.excelTables; }
});

test("mode Excel : l'ajout d'un utilisateur vérifie les doublons (login, e-mail) puis passe à la ligne suivante", async () => {
  m.resetRecords();
  const cell = (value: unknown) => ({ value, type: "s" });
  const sheet = { name: "Utilisateurs", range: "A1:C2", cells: { A1: cell("Login"), B1: cell("Nom"), C1: cell("Email"), A2: cell("awa"), B2: cell("Awa"), C2: cell("awa@x.org") } };
  m.project.dataModels = [{ id: "utilisateurs", name: "Utilisateurs", persistence: "sqlite", fields: [{ name: "login", type: "TEXT", required: true }, { name: "nom", type: "TEXT", required: true }, { name: "email", type: "EMAIL" }] }];
  m.project.dataRelations = [];
  m.project.widgets = [];
  m.project.excelWorkbook = { sheets: [sheet], definedNames: [] };
  m.project.excelTables = [{ name: "Utilisateurs", columns: [], rows: [] }];
  try {
    const first = await m.createModelRecord("utilisateurs", { login: "ben", nom: "Ben", email: "ben@x.org" });
    assert.equal(first.row, 3, "écrit sous la dernière ligne");
    assert.equal(first.next, 4, "annonce la ligne suivante");
    await assert.rejects(m.createModelRecord("utilisateurs", { login: " BEN ", nom: "Autre" }), (e: any) => e.duplicate?.field === "login" && /Doublon.*ligne 3/.test(e.message), "doublon de login (casse et espaces ignorés), rattaché au champ");
    await assert.rejects(m.createModelRecord("utilisateurs", { login: "new", nom: "N", email: "AWA@x.org" }), (e: any) => e.duplicate?.field === "email" && /ligne 2/.test(e.message), "doublon d'e-mail");
    await assert.rejects(m.createModelRecord("utilisateurs", { login: "x", nom: "" }), (e: any) => e instanceof m.FieldError && e.field === "nom", "champ obligatoire : rattaché au champ");
    assert.equal((await m.listModelRecords("utilisateurs")).length, 2, "aucun enregistrement partiel après un refus");
    await assert.rejects(m.updateModelRecord("utilisateurs", "row:3", { login: "awa" }), /Doublon/, "la modification ne crée pas de doublon");
    const second = await m.createModelRecord("utilisateurs", { login: "chi", nom: "Chi" });
    assert.equal(second.row, 4);
  } finally { delete m.project.excelWorkbook; delete m.project.excelTables; }
});

test("champ marqué « unique » : refusé aussi hors classeur (modèle SQLite / mémoire)", async () => {
  setup();
  m.project.dataModels = [{ id: "badges", name: "Badges", persistence: "memory", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "numero", type: "TEXT", unique: true }, { name: "nom", type: "TEXT" }] }];
  await m.createModelRecord("badges", { numero: "B-1", nom: "Awa" });
  await assert.rejects(m.createModelRecord("badges", { numero: " b-1 " }), (e: any) => e instanceof m.FieldError && e.field === "numero" && /Doublon/.test(e.message));
  const other = await m.createModelRecord("badges", { numero: "B-2" });
  await assert.rejects(m.updateModelRecord("badges", other.id, { numero: "B-1" }), /Doublon/);
  await m.updateModelRecord("badges", other.id, { numero: "B-2", nom: "Ben" });
});

test("après un ajout ou un refus, les aides de formulaire ne plantent pas même sans contrôle affiché", () => {
  const saved = m.project.widgets;
  m.project.widgets = [{ id: "w_login", visible: true, type: "input", binding: { modelId: "u", field: "login" } }];
  try {
    assert.doesNotThrow(() => m.resetBoundModelForm("u"));
    assert.doesNotThrow(() => m.focusBoundModelField("u", "login", "Doublon"));
    assert.doesNotThrow(() => m.focusBoundModelField("u", "inconnu", "x"));
  } finally { m.project.widgets = saved; }
});
