import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateFlutterProject } from "../generator.mjs";

const project = {
  schemaVersion: "1.3",
  mode: "standalone",
  name: "Validation formulaire",
  targets: ["windows"],
  dataModels: [{
    id: "clients",
    name: "Clients",
    persistence: "sqlite",
    fields: [
      { name: "nom", type: "string", required: true },
      { name: "email", type: "string", required: true },
      { name: "age", type: "number", required: true },
      { name: "actif", type: "boolean" },
      { name: "dateInscription", type: "date" }
    ]
  }],
  widgets: [],
  interfaces: [{
    id: "main",
    name: "Clients",
    kind: "page",
    canvas: { width: 1000, height: 700, background: "#ffffff" },
    widgets: [
      { id: "nom", type: "input", name: "nom", text: "Nom", inputKind: "text", validation: { required: true, minLength: 2 }, x: 10, y: 10, width: 240, height: 40, visible: true },
      { id: "email", type: "input", name: "email", text: "E-mail", inputKind: "email", validation: { required: true }, x: 10, y: 60, width: 240, height: 40, visible: true },
      { id: "age", type: "input", name: "age", text: "Âge", inputKind: "number", validation: { min: 18, max: 120 }, x: 10, y: 110, width: 240, height: 40, visible: true },
      { id: "save", type: "button", name: "enregistrer", text: "Enregistrer", buttonAction: { type: "data-create", modelId: "clients", values: { nom: "{{nom}}", email: "{{email}}", age: "{{age}}" } }, x: 10, y: 160, width: 180, height: 40, visible: true },
      { id: "table-clients", type: "table", name: "tableClients", text: "Clients", dataBinding: { modelId: "clients", direction: "model-to-widget" }, x: 300, y: 10, width: 600, height: 400, visible: true }
    ]
  }]
};

test("une application générée valide le formulaire avant les écritures CRUD", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-generated-form-validation-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const crudAction = main.indexOf("final formErrors = _validateInterface(iface)");
    const crudTry = main.indexOf("try {", crudAction);
    assert.ok(crudAction >= 0, "les actions CRUD doivent déclencher la validation du formulaire");
    assert.ok(crudTry > crudAction, "la validation doit précéder le bloc d'écriture");
    assert.match(main, /adresse e-mail invalide/);
    assert.match(main, /minimum .* caractères/);
    assert.match(main, /valeur doit être supérieure ou égale à/);
    assert.ok(main.includes("_createRecord(modelId"));
    assert.ok(main.includes("_updateRecord(modelId"));
    assert.ok(main.includes("_deleteRecord(modelId"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("la cible générée conserve les données SQLite après redémarrage", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-generated-sqlite-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    assert.ok(main.includes("berkios_validation_formulaire.db"));
    assert.match(main, /CREATE TABLE berkios_records/);
    assert.ok(main.includes("PRIMARY KEY(model_id, record_id)"));
    assert.ok(main.includes("where: 'model_id = ? AND record_id = ?'"));
    assert.match(main, /orderBy: 'updated_at DESC'/);
    assert.match(main, /sqflite/);
    assert.match(pubspec, /sqflite:/);
    assert.match(pubspec, /path:/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("v0.7.26 : la validation générée couvre les règles de formulaire configurées", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-validation-matrix-"));
  const matrixProject = structuredClone(project);
  matrixProject.interfaces[0].widgets = [
    { id: "required", type: "input", name: "required", text: "Nom", inputKind: "text", validation: { required: true, message: "Le nom est requis" }, x: 0, y: 0, width: 200, height: 40, visible: true },
    { id: "length", type: "input", name: "length", text: "Code", inputKind: "text", validation: { minLength: 3, maxLength: 8 }, x: 0, y: 50, width: 200, height: 40, visible: true },
    { id: "email", type: "input", name: "email", text: "E-mail", inputKind: "email", validation: { required: true }, x: 0, y: 100, width: 200, height: 40, visible: true },
    { id: "number", type: "input", name: "number", text: "Âge", inputKind: "number", validation: { min: 18, max: 120 }, x: 0, y: 150, width: 200, height: 40, visible: true },
    { id: "pattern", type: "input", name: "pattern", text: "Référence", inputKind: "text", validation: { pattern: "^[A-Z]{2}-[0-9]{3}$", message: "Référence invalide" }, x: 0, y: 200, width: 200, height: 40, visible: true },
    { id: "save", type: "button", name: "save", text: "Enregistrer", buttonAction: { type: "data-create", modelId: "clients", values: { nom: "{{required}}" } }, x: 0, y: 250, width: 180, height: 40, visible: true }
  ];
  try {
    await generateFlutterProject(matrixProject, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.ok(main.includes("Le nom est requis"), "message personnalisé requis");
    assert.ok(main.includes("minimum ${minLength.toInt()} caractères."));
    assert.ok(main.includes("maximum ${maxLength.toInt()} caractères."));
    assert.match(main, /adresse e-mail invalide/);
    assert.match(main, /valeur numérique invalide/);
    assert.match(main, /valeur doit être supérieure ou égale à/);
    assert.match(main, /valeur doit être inférieure ou égale à/);
    assert.ok(main.includes("RegExp(pattern).hasMatch(value)"), "validation par expression régulière");
    assert.ok(main.includes("final formErrors = _validateInterface(iface)"), "validation appelée avant les écritures");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
