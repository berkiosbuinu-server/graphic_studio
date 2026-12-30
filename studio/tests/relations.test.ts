import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject, serializeProject, type DataModel, type DataRelation } from "../src/model/project.ts";
import {
  checkChildWrite, detectRelations, emptyRelation, fieldsCompatible, inferRelationType, planParentDelete,
  planParentKeyUpdate, syncRelationsAfterFieldChange, validateRelation, dropModelRelations,
} from "../src/model/relations.ts";

const clients: DataModel = { id: "clients", name: "Clients", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "nom", type: "TEXT" }] };
const commandes: DataModel = { id: "commandes", name: "Commandes", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "client_id", type: "INTEGER" }, { name: "total", type: "CURRENCY" }] };
const lignes: DataModel = { id: "lignes", name: "Lignes", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "idCommande", type: "INTEGER" }] };
const models = [clients, commandes, lignes];

const rel = (over: Partial<DataRelation> = {}): DataRelation => ({
  ...emptyRelation("r1", clients, "id", commandes, "client_id"), ...over,
});

test("types compatibles : NuméroAuto ↔ Entier, mais pas Texte ↔ Entier", () => {
  assert.equal(fieldsCompatible({ name: "a", type: "AUTONUMBER" }, { name: "b", type: "INTEGER" }), true);
  assert.equal(fieldsCompatible({ name: "a", type: "TEXT" }, { name: "b", type: "INTEGER" }), false);
});

test("relation un-à-plusieurs par défaut, un-à-un si le champ enfant est une clé", () => {
  assert.equal(inferRelationType(commandes.fields[1]), "one-to-many");
  assert.equal(inferRelationType(commandes.fields[0]), "one-to-one");
});

test("validation : champs incompatibles, doublon, intégrité sans clé parente", () => {
  assert.equal(validateRelation(models, [], rel()), null);
  assert.match(validateRelation(models, [], rel({ childField: "total", parentField: "nom" })) ?? "", /compatibles/);
  assert.match(validateRelation(models, [rel()], rel({ id: "r2" })) ?? "", /existe déjà/);
  assert.match(validateRelation(models, [], rel({ parentField: "nom", childField: "client_id", enforceIntegrity: true })) ?? "", /compatibles|clé/);
  assert.match(validateRelation(models, [], rel({ cascadeDelete: true })) ?? "", /intégrité/);
});

test("détection automatique : client_id → Clients.id et idCommande → Commandes.id", () => {
  let n = 0;
  const found = detectRelations(models, [], () => `auto${++n}`);
  assert.deepEqual(found.map((r) => `${r.parentModelId}.${r.parentField}>${r.childModelId}.${r.childField}`).sort(),
    ["clients.id>commandes.client_id", "commandes.id>lignes.idCommande"]);
  assert.ok(found.every((r) => r.type === "one-to-many" && !r.enforceIntegrity));
  assert.equal(detectRelations(models, found, () => "x").length, 0, "pas de doublon à la seconde détection");
});

test("intégrité : clé étrangère inexistante refusée, valeur vide acceptée", () => {
  const r = rel({ enforceIntegrity: true });
  const store = { clients: [{ id: 1 }], commandes: [] };
  assert.equal(checkChildWrite(models, [r], "commandes", { client_id: 1 }, store).ok, true);
  assert.equal(checkChildWrite(models, [r], "commandes", { client_id: 99 }, store).ok, false);
  assert.equal(checkChildWrite(models, [r], "commandes", { client_id: null }, store).ok, true);
  assert.equal(checkChildWrite(models, [rel()], "commandes", { client_id: 99 }, store).ok, true, "sans intégrité tout passe");
});

test("suppression du parent : bloquée sans cascade, en cascade récursive sinon", () => {
  const r1 = rel({ enforceIntegrity: true });
  const r2: DataRelation = { ...emptyRelation("r2", commandes, "id", lignes, "idCommande"), enforceIntegrity: true };
  const c1 = { id: 1 }, cmd = { id: 10, client_id: 1 }, l1 = { id: 100, idCommande: 10 };
  const store = { clients: [c1], commandes: [cmd], lignes: [l1] };
  const blocked = planParentDelete(models, [r1, r2], "clients", c1, store);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error ?? "", /Commandes/);
  const cascade = planParentDelete(models, [{ ...r1, cascadeDelete: true }, { ...r2, cascadeDelete: true }], "clients", c1, store);
  assert.equal(cascade.ok, true);
  assert.deepEqual(cascade.operations.map((o) => `${o.kind}:${o.modelId}`), ["delete:lignes", "delete:commandes"]);
});

test("modification de la clé du parent : bloquée ou propagée", () => {
  const r = rel({ enforceIntegrity: true });
  const store = { clients: [{ id: 1 }], commandes: [{ id: 10, client_id: 1 }] };
  assert.equal(planParentKeyUpdate(models, [r], "clients", { id: 1 }, { id: 2 }, store).ok, false);
  const plan = planParentKeyUpdate(models, [{ ...r, cascadeUpdate: true }], "clients", { id: 1 }, { id: 2 }, store);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.operations.map((o) => [o.kind, o.field, o.value]), [["update", "client_id", 2]]);
});

test("suivi des renommages et suppression de champ / modèle", () => {
  const r = rel();
  const renamed = { ...commandes, fields: commandes.fields.map((f) => (f.name === "client_id" ? { ...f, name: "id_client" } : f)) };
  assert.equal(syncRelationsAfterFieldChange([r], renamed, { client_id: "id_client" })[0].childField, "id_client");
  const removed = { ...commandes, fields: commandes.fields.filter((f) => f.name !== "client_id") };
  assert.equal(syncRelationsAfterFieldChange([r], removed).length, 0);
  assert.equal(dropModelRelations([r], "clients").length, 0);
});

test("sérialisation : les relations et la disposition survivent à parseProject, les orphelines sont écartées", () => {
  const p = createEmptyProject("autonomous");
  p.dataModels = structuredClone(models);
  p.dataRelations = [rel({ enforceIntegrity: true, cascadeDelete: true }), { ...rel({ id: "orph" }), childModelId: "inconnu" }];
  p.relationLayout = [{ modelId: "clients", x: 30, y: 40 }, { modelId: "ghost", x: 1, y: 1 }];
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (!back.ok) return;
  assert.equal(back.project.dataRelations?.length, 1);
  assert.equal(back.project.dataRelations?.[0].cascadeDelete, true);
  assert.deepEqual(back.project.relationLayout, [{ modelId: "clients", x: 30, y: 40 }]);
});

test("un ancien projet sans relations reste valide", () => {
  const p = createEmptyProject("autonomous");
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (back.ok) assert.equal(back.project.dataRelations, undefined, "aucune clé ajoutée aux anciens projets");
});
