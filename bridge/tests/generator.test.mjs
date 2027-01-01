import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzeProject, generateFlutterProject, excelEmbedConfig, DISTRIBUTION_VERSION } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const baseProject = {
  schemaVersion: "1.2", mode: "standalone", name: "Gestion de stock",
  description: "Exemple de stock", targets: ["windows", "android"],
  widgets: [{ id: "title", type: "label", name: "titre", text: "Stock", x: 0, y: 0, width: 200, height: 40, visible: true }]
};

test("analyse un projet standalone : un seul générateur pour tous les types d'application", () => {
  const result = analyzeProject(baseProject);
  assert.equal(result.ok, true);
  assert.equal(result.summary.generator, "runtime");
  assert.equal(result.summary.widgetCount, 1);
  assert.equal(result.warnings.some((w) => /modèle métier spécialisé/.test(w)), false);
});

test("application.kind n'active aucun chemin spécialisé : le Dart généré est identique", async () => {
  const dirA = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-kind-a-"));
  const dirB = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-kind-b-"));
  try {
    const withKind = { ...baseProject, application: { kind: "inventory", seedData: [{ sku: "X" }] } };
    assert.equal(analyzeProject(withKind).ok, true);
    await generateFlutterProject(withKind, dirA);
    await generateFlutterProject(baseProject, dirB);
    assert.equal(await readFile(path.join(dirA, "lib", "main.dart"), "utf8"), await readFile(path.join(dirB, "lib", "main.dart"), "utf8"));
  } finally { await rm(dirA, { recursive: true, force: true }); await rm(dirB, { recursive: true, force: true }); }
});

test("rejette les schémas et plateformes inconnus", () => {
  const result = analyzeProject({ ...baseProject, schemaVersion: "9.0", targets: ["beos"] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(x => x.includes("schemaVersion")));
  assert.ok(result.errors.some(x => x.includes("Plateforme inconnue")));
});

test("l'exemple de gestion de stock passe par le générateur unique (modèle + seed + tableau lié)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-test-"));
  try {
    const project = JSON.parse(await readFile(new URL("../../examples/visuel/1.3/gestion-stock.berkios.json", import.meta.url), "utf8"));
    const result = await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    assert.equal(result.generator, "runtime");
    assert.match(main, /class BerkiosRuntimeHome/);
    assert.match(main, /Future<void> _seedModels\(Database db\)/);
    assert.match(main, /await _seedModels\(db\);/);
    assert.match(main, /CREATE TABLE berkios_records/);
    assert.match(main, /SKU-1001/);
    assert.match(main, /expandedCommand/);
    assert.match(main, /ligne\.\$\{entry\.key\}/);
    assert.match(main, /tableau\.modele/);
    assert.match(main, /runtime\.execute\(expandedCommand/);
    assert.doesNotMatch(main, /class Product|BerkiosInventoryApp|CREATE TABLE products/);
    assert.match(pubspec, /sdk: flutter/);
    const batch = await readFile(path.join(dir, "build-windows.bat"), "utf8");
    assert.ok(batch.includes("call flutter pub get"));
    assert.ok(batch.includes("call flutter build windows --release"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("n'ajoute pas les dépendances PDF à un projet qui n'utilise pas le lecteur PDF", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-no-pdf-"));
  try {
    await generateFlutterProject(baseProject, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    assert.match(main, /package:file_picker\/file_picker\.dart/, "FilePicker doit être importé car le runtime expose l’autorisation de dossiers");
    assert.match(main, /package:path_provider\/path_provider\.dart/, "path_provider est requis pour le répertoire de travail persistant");
    assert.doesNotMatch(main, /package:pdfrx\/pdfrx\.dart/);
    assert.doesNotMatch(main, /class BerkiosPdfReader/);
    assert.doesNotMatch(main, /BerkiosPdfReader\(/);
    assert.match(pubspec, /file_picker:/, "le runtime des dossiers externes requiert file_picker");
    assert.match(pubspec, /battery_plus:/, "le runtime natif inclut le support batterie");
    assert.doesNotMatch(pubspec, /pdfrx:/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("inclut les imports du runtime fichiers et échappe les dollars dans les messages Dart", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-runtime-imports-"));
  try {
    await generateFlutterProject(baseProject, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const runtime = await readFile(path.join(dir, "lib", "berkios_script.dart"), "utf8");
    assert.match(main, /import 'package:file_picker\/file_picker\.dart';/);
    assert.match(main, /import 'package:path_provider\/path_provider\.dart';/);
    assert.ok(runtime.includes('commencer par \\$ ,'.replace("$ ,", "$,")));
    assert.match(runtime, /_deleteVirtualFolder\(c\.text\(0\), c\.st\.line\)/);
    assert.doesNotMatch(runtime, /_deleteVirtualFolder\(c\.text\(0\), st\.line\)/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("génère une interface Flutter générique pour un projet sans modèle métier", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-test-"));
  try {
    const result = await generateFlutterProject({ ...baseProject, widgets: [...baseProject.widgets, { id: "go", type: "button", name: "go", text: "Lancer", x: 0, y: 50, width: 150, height: 40, visible: true }] }, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.equal(result.generator, "runtime");
    assert.match(main, /class BerkiosRuntimeHome/);
    assert.match(main, /FilledButton/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("embarque les dépendances d’icônes et génère les icônes Material/Cupertino choisies", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-icons-"));
  try {
    const project = { ...baseProject, widgets: [
      { id: "home", type: "label", name: "home", text: "Accueil", icon: "bg:material:HOME", x: 0, y: 0, width: 200, height: 40, visible: true },
      { id: "heart", type: "button", name: "heart", text: "Favori", icon: "bg:cupertino:HEART", x: 0, y: 50, width: 150, height: 40, visible: true },
    ] };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    const batch = await readFile(path.join(dir, "build-installer.bat"), "utf8");
    assert.match(main, /Icons\.home/);
    assert.match(main, /CupertinoIcons\.heart/);
    assert.match(main, /package:flutter\/cupertino\.dart/);
    assert.match(pubspec, /cupertino_icons: \^1\.0\.8/);
    assert.match(batch, /build-installer\.mjs/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("préserve toutes les interfaces et les actions de navigation du projet", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-multi-interface-"));
  try {
    const project = {
      ...baseProject,
      mainInterfaceId: "page-home",
      interfaces: [
        { id: "page-home", name: "Accueil", kind: "page", canvas: { width: 1000, height: 700, background: "#ffffff" }, widgets: [
          { id: "open", type: "button", name: "ouvrir", text: "Ouvrir réglages", x: 10, y: 10, width: 180, height: 44, visible: true, style: { color: "#ffffff", background: "#2563eb", fontSize: 16, fontWeight: "bold", align: "center", radius: 8, borderColor: "#2563eb", borderWidth: 1 }, buttonAction: { type: "open-interface", targetInterfaceId: "page-settings" } },
        ] },
        { id: "page-settings", name: "Réglages", kind: "page", canvas: { width: 800, height: 600, background: "#f8fafc" }, widgets: [
          { id: "back", type: "button", name: "retour", text: "Retour", x: 10, y: 10, width: 120, height: 40, visible: true, buttonAction: { type: "close-interface" } },
        ] },
        { id: "dialog-about", name: "À propos", kind: "modal", canvas: { width: 520, height: 380, background: "#ffffff" }, widgets: [
          { id: "about-label", type: "label", name: "titre", text: "Version BERKIOS", x: 20, y: 20, width: 220, height: 40, visible: true },
        ] },
      ],
    };
    const result = await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.equal(result.generator, "runtime");
    assert.match(main, /Réglages/);
    assert.match(main, /À propos/);
    assert.match(main, /targetInterfaceId/);
    assert.match(main, /showDialog<void>/);
    assert.match(main, /showGeneralDialog<void>/);
    assert.match(main, /FilledButton/);
    assert.match(main, /Color\(n\)/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("convertit une icône PNG du Studio en ressource ICO Windows", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-app-icon-"));
  try {
    // PNG 1x1 valide ; l’ICO Windows peut contenir directement le flux PNG.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKioAAAAASUVORK5CYII=";
    await generateFlutterProject({ ...baseProject, icon: `data:image/png;base64,${png}` }, dir);
    const ico = await readFile(path.join(dir, "windows", "runner", "resources", "app_icon.ico"));
    assert.equal(ico.readUInt16LE(0), 0);
    assert.equal(ico.readUInt16LE(2), 1);
    assert.equal(ico.readUInt16LE(4), 1);
    assert.equal(ico.readUInt32LE(18), 22);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("prépare un build Android APK/AAB et la personnalisation de l'icône PNG", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-android-"));
  try {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKioAAAAASUVORK5CYII=";
    await generateFlutterProject({ ...baseProject, icon: `data:image/png;base64,${png}` }, dir);
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    const batch = await readFile(path.join(dir, "build-android.bat"), "utf8");
    const icon = await readFile(path.join(dir, "assets", "app_icon.png"));
    assert.match(pubspec, /flutter_launcher_icons: \^0\.14\.3/);
    assert.match(pubspec, /image_path: assets\/app_icon\.png/);
    assert.match(batch, /flutter build apk --release/);
    assert.match(batch, /flutter build appbundle --release/);
    assert.equal(icon.toString("hex", 0, 8), "89504e470d0a1a0a");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("accepte le schéma 1.3 et avertit des fonctions encore spécifiques au projet", () => {
  const result = analyzeProject({ ...baseProject, schemaVersion: "1.3", dataModels: [{ id: "client", name: "Client", fields: [] }], interfaces: [{ id: "main", name: "Accueil", layout: { mode: "grid" }, widgets: [] }] });
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some((warning) => warning.includes("compilation native")));
});



test("valide les modèles de données et les références de liaison", () => {
  const valid = {
    ...baseProject, schemaVersion: "1.3",
    dataModels: [{ id: "customer", name: "Client", persistence: "sqlite", fields: [{ name: "email", type: "string", required: true }, { name: "active", type: "boolean" }] }],
    interfaces: [{ id: "main", name: "Accueil", widgets: [{ id: "email", type: "input", name: "email", text: "E-mail", x: 0, y: 0, width: 200, height: 40, binding: { modelId: "customer", field: "email", direction: "two-way" } }] }],
  };
  assert.equal(analyzeProject(valid).ok, true);
  const invalidType = structuredClone(valid);
  invalidType.dataModels[0].fields[0].type = "currency";
  assert.ok(analyzeProject(invalidType).errors.some((error) => error.includes("Type « currency » invalide")));
  const invalidBinding = structuredClone(valid);
  invalidBinding.interfaces[0].widgets[0].binding.field = "missing";
  assert.ok(analyzeProject(invalidBinding).errors.some((error) => error.includes("Champ « missing » introuvable")));
  const duplicate = structuredClone(valid);
  duplicate.dataModels[0].fields.push({ name: "email", type: "string" });
  assert.ok(analyzeProject(duplicate).errors.some((error) => error.includes("Champ dupliqué « email »")));
});

test("génère la couche SQLite et les actions CRUD génériques du runtime", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-sqlite-"));
  try {
    const project = { ...baseProject, schemaVersion: "1.3", dataModels: [{ id: "client", name: "Client", persistence: "sqlite", fields: [{ name: "nom", type: "string" }] }], interfaces: [{ id: "home", name: "Accueil", widgets: [{ id: "save", type: "button", text: "Enregistrer", events: [{ event: "click", actions: [{ type: "data-create", modelId: "client", values: { nom: "{{nom}}" } }] }] }] }] };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    assert.match(main, /sqflite_common_ffi/);
    assert.match(main, /CREATE TABLE berkios_records/);
    assert.match(main, /Future<String> _createRecord/);
    assert.match(main, /Future<List<Map<String, dynamic>>> _readRecords/);
    assert.match(main, /data-create/);
    assert.match(main, /data-update/);
    assert.match(main, /data-delete/);
    assert.match(pubspec, /sqflite: \^2\.4\.2/);
    assert.match(pubspec, /sqflite_common_ffi: \^2\.3\.6/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("génère le rendu flex/grille et conserve les événements 1.3 dans le runtime", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-layout13-"));
  try {
    const project = {
      ...baseProject, schemaVersion: "1.3", layout: { mode: "grid", columns: 3, gap: 16 },
      dataModels: [{ id: "client", name: "Client", persistence: "memory", fields: [{ name: "nom", type: "string" }] }],
      interfaces: [{ id: "home", name: "Accueil", layout: { mode: "flex", direction: "column", gap: 10 }, widgets: [
        { id: "save", type: "button", name: "save", text: "Enregistrer", x: 0, y: 0, width: 160, height: 44, layout: { grow: 1 }, events: [{ event: "click", actions: [{ type: "message", message: "Enregistré" }] }] },
      ] }],
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /GridView\(\s*gridDelegate: SliverGridDelegateWithFixedCrossAxisCount/);
    assert.match(main, /LayoutBuilder\(builder/);
    assert.match(main, /Column\(crossAxisAlignment/);
    assert.match(main, /_runEvents/);
    assert.match(main, /Enregistré/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("génère le moteur responsive : ancrages, points de rupture, direction adaptative et défilement minimal", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-responsive-"));
  try {
    const project = {
      ...baseProject, schemaVersion: "1.3",
      interfaces: [
        { id: "abs", name: "Absolu", windowSettings: { minWidth: 360 }, canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [
          { id: "titre", type: "label", name: "titre", text: "Titre", x: 20, y: 20, width: 300, height: 40, anchors: { left: true, right: true, top: true, bottom: false } },
          { id: "ok", type: "button", name: "ok", text: "OK", x: 600, y: 540, width: 120, height: 40, anchors: { right: true, bottom: true } },
        ] },
        { id: "liste", name: "Liste", layout: { mode: "flex", direction: "row", gap: 8, breakpoints: { mobile: 500, tablet: 800 } }, widgets: [
          { id: "a", type: "button", name: "a", text: "A", x: 0, y: 0, width: 100, height: 40, layout: { grow: 2 } },
          { id: "b", type: "button", name: "b", text: "B", x: 0, y: 0, width: 100, height: 40 },
        ] },
      ],
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /Rect _anchoredRect\(/);
    assert.match(main, /Positioned\.fromRect\(rect: _anchoredRect\(/);
    assert.match(main, /mobileBreak/);
    assert.match(main, /Expanded\(flex: grow/);
    assert.match(main, /Wrap\(spacing: gap/);
    const unescaped = main.replace(/\\"/g, '"');
    assert.match(unescaped, /"anchors":\{"left":true,"right":true,"top":true,"bottom":false\}/);
    assert.match(unescaped, /"windowSettings":\{"minWidth":360,"minHeight":0,"maxWidth":0,"maxHeight":0,"resizable":true/);
    const verdict = checkDartStructure(main);
    assert.equal(verdict.ok, true, verdict.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("génère les liaisons de données et les événements load/change/submit", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-bindings-"));
  try {
    const project = { ...baseProject, schemaVersion: "1.3", dataModels: [{ id: "client", name: "Client", persistence: "sqlite", fields: [{ name: "nom", type: "string" }] }], interfaces: [{ id: "home", name: "Accueil", widgets: [
      { id: "nom", type: "input", name: "nom", text: "Nom", x: 10, y: 10, width: 200, height: 40, binding: { modelId: "client", field: "nom", direction: "two-way" }, events: [{ event: "change", actions: [{ type: "message", message: "Changé" }] }, { event: "submit", actions: [{ type: "message", message: "Soumis" }] }, { event: "load", actions: [{ type: "message", message: "Chargé" }] }] },
    ] }] };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /_hydrateBindings/);
    assert.match(main, /_writeBoundValue/);
    assert.match(main, /_applyBoundValue/);
    assert.match(main, /_coerceBoundValue/);
    assert.match(main, /bindingRecordIds/);
    assert.match(main, /onSubmitted:/);
    assert.match(main, /'load'/);
    assert.match(main, /'change'/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("valide les données initiales (seed) : champ inconnu, type, champ obligatoire, persistance", () => {
  const model = (seed, persistence = "sqlite") => ({ ...baseProject, schemaVersion: "1.3", dataModels: [{ id: "p", name: "P", persistence, fields: [{ name: "sku", type: "string", required: true }, { name: "qte", type: "number" }], seed }] });
  assert.equal(analyzeProject(model([{ sku: "A", qte: 2 }])).ok, true);
  assert.match(analyzeProject(model([{ sku: "A", intrus: 1 }])).errors.join(" "), /champ inconnu « intrus »/);
  assert.match(analyzeProject(model([{ sku: "A", qte: "beaucoup" }])).errors.join(" "), /« qte » doit être de type number/);
  assert.match(analyzeProject(model([{ qte: 1 }])).errors.join(" "), /champ obligatoire « sku » est absent/);
  assert.match(analyzeProject(model("oops")).errors.join(" "), /doit être une liste/);
  assert.match(analyzeProject(model([{ sku: "A" }], "memory")).warnings.join(" "), /seed\) du modèle « p » sont ignorées/);
});

test("insère les données initiales une seule fois, à la création de la base SQLite", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-seed-"));
  try {
    const project = { ...baseProject, schemaVersion: "1.3", dataModels: [{ id: "p", name: "P", persistence: "sqlite", fields: [{ name: "sku", type: "string" }], seed: [{ sku: "SEED-1" }] }] };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /onCreate: \(db, version\) async \{[^}]*_freshDatabase = true;[^}]*CREATE TABLE berkios_records/s);
    assert.match(main, /onOpen: \(db\) async \{[^}]*await _ensureSchema\(db\);\s*if \(_freshDatabase\) \{ _freshDatabase = false; await _seedModels\(db\); \}/s);
    assert.match(main, /SEED-1/);
    assert.match(checkDartStructure(main).ok ? "ok" : checkDartStructure(main).message, /^ok$/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("le README généré cite la version de la distribution, pas un numéro figé", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-readme-"));
  try {
    await generateFlutterProject(baseProject, dir);
    const readme = await readFile(path.join(dir, "README.md"), "utf8");
    const version = (await readFile(new URL("../../VERSION.txt", import.meta.url), "utf8")).trim();
    assert.equal(DISTRIBUTION_VERSION, version);
    assert.ok(readme.includes(`BERKIOS GRAPHIC v${version}.`));
    assert.doesNotMatch(readme, /module stock/i);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("tous les exemples livrés génèrent un Dart structurellement valide (délimiteurs et chaînes)", async () => {
  const dir0 = new URL("../../examples/", import.meta.url);
  const all = (await Promise.all(["visuel/1.1/", "visuel/1.2/", "visuel/1.3/", "berkios-code/1.3/", "Library/mygame/"].map(async (d) => (await readdir(new URL(d, dir0))).map((n) => d + n)))).flat();
  const names = all.filter((n) => /\.berkios(\.json)?$/.test(n));
  assert.ok(names.length >= 8);
  for (const name of names) {
    let project = JSON.parse(await readFile(new URL(name, dir0), "utf8"));
    if (project.format === "BERKIOS_PACKAGE") project = project.project;
    const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-ex-"));
    try {
      await generateFlutterProject(project, dir);
      const verdict = checkDartStructure(await readFile(path.join(dir, "lib", "main.dart"), "utf8"));
      assert.equal(verdict.ok, true, `${name} : ${verdict.message}`);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
});

test("génère des tableaux de données avec modification et suppression SQLite par ligne", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-data-table-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      dataModels: [{ id: "customers", name: "Clients", persistence: "sqlite", fields: [{ name: "name", type: "string" }, { name: "active", type: "boolean" }] }],
      interfaces: [{ id: "main", name: "Clients", canvas: { width: 900, height: 650 }, widgets: [
        { id: "customers-table", type: "table", name: "clients", text: "Clients", x: 0, y: 0, width: 600, height: 360, visible: true, binding: { modelId: "customers", field: "name", direction: "read" } },
        { id: "load-customers", type: "button", name: "charger", text: "Charger", x: 0, y: 400, width: 120, height: 40, visible: true, events: [{ event: "click", actions: [{ type: "data-read", modelId: "customers", targetWidgetId: "customers-table" }] }] }
      ] }]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /DataTable\(/);
    assert.match(main, /_editTableRecord/);
    assert.match(main, /_deleteTableRecord/);
    assert.match(main, /Modifier l’enregistrement/);
    assert.match(main, /Supprimer cet enregistrement/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("génère une validation complète des formulaires avant soumission", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-validation-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      interfaces: [{ id: "main", name: "Inscription", widgets: [
        { id: "email", type: "input", name: "email", text: "E-mail", inputKind: "email", x: 0, y: 0, width: 240, height: 40, validation: { required: true, maxLength: 120, pattern: "^[^@]+@[^@]+\\\\.[^@]+$", message: "E-mail incorrect" } },
        { id: "age", type: "input", name: "age", text: "Âge", inputKind: "number", x: 0, y: 50, width: 100, height: 40, validation: { min: 18, max: 120, minLength: 1 } },
        { id: "submit", type: "button", name: "submit", text: "Envoyer", x: 0, y: 100, width: 120, height: 40, buttonAction: { type: "submit-form" } },
      ] }]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /List<String> _validateInterface/);
    assert.match(main, /adresse e-mail invalide/);
    assert.match(main, /valeur numérique invalide/);
    assert.match(main, /minimum/);
    assert.match(main, /maximum/);
    assert.match(main, /Formulaire valide et soumis/);
    assert.match(main, /E-mail incorrect/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("rafraîchit les tableaux liés au modèle au démarrage et après chaque opération CRUD", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-table-refresh-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      dataModels: [{ id: "customers", name: "Clients", persistence: "sqlite", fields: [{ name: "name", type: "string" }] }],
      interfaces: [
        { id: "main", name: "Clients", widgets: [
          { id: "table-a", type: "table", name: "table_a", text: "Clients A", binding: { modelId: "customers", field: "name", direction: "read" } },
          { id: "create", type: "button", text: "Créer", events: [{ event: "click", actions: [{ type: "data-create", modelId: "customers", values: { name: "{{name-input}}" } }] }] }
        ] },
        { id: "secondary", name: "Autres clients", widgets: [
          { id: "table-b", type: "table", name: "table_b", text: "Clients B", binding: { modelId: "customers", field: "name", direction: "read" } }
        ] }
      ]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /Future<void> _refreshModelTables\(String modelId\)/);
    assert.match(main, /Future<void> _refreshAllTables\(\)/);
    assert.match(main, /await _hydrateBindings\(\); await _refreshAllTables\(\);/);
    assert.match(main, /await _refreshModelTables\(modelId\);/);
    assert.match(main, /if \(binding\['modelId'\]\?\.toString\(\) == modelId\) await _refreshTable/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("génère les contrôles natifs dropdown, switch et slider avec leurs liaisons", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-native-controls-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      dataModels: [{ id: "settings", name: "Paramètres", persistence: "sqlite", fields: [
        { name: "theme", type: "string" }, { name: "enabled", type: "boolean" }, { name: "volume", type: "number" }
      ] }],
      widgets: [
        { id: "theme", name: "theme-select", type: "dropdown", text: "Thème", options: ["Clair", "Sombre"], binding: { modelId: "settings", field: "theme", direction: "two-way" } },
        { id: "enabled", name: "enabled-switch", type: "switch", text: "Activer", binding: { modelId: "settings", field: "enabled", direction: "two-way" } },
        { id: "volume", name: "volume-slider", type: "slider", text: "Volume", min: 0, max: 10, step: 1, binding: { modelId: "settings", field: "volume", direction: "two-way" }
        }
      ]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /DropdownButtonFormField<String>/);
    assert.match(main, /SwitchListTile/);
    assert.match(main, /Slider\(value: current, min: minValue, max: safeMax/);
    assert.match(main, /dropdownValues\[key\] = value/);
    assert.match(main, /switchValues\[key\] = next/);
    assert.match(main, /sliderValues\[key\] = value/);
    assert.match(main, /Clair/);
    assert.match(main, /Sombre/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("les composants TextArea, mot de passe et recherche ont un rendu Flutter spécialisé", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-special-inputs-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      interfaces: [{ id: "main", name: "Formulaire", widgets: [
        { id: "description", type: "input", componentId: "input.textarea", name: "description", text: "Description", x: 0, y: 0, width: 300, height: 100 },
        { id: "password", type: "input", componentId: "input.passwordinput", name: "password", text: "Mot de passe", x: 0, y: 110, width: 300, height: 45 },
        { id: "search", type: "input", componentId: "input.searchinput", name: "search", text: "Rechercher", x: 0, y: 160, width: 300, height: 45 }
      ] }]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /maxLines: componentId == 'input\.textarea' \? 4 : 1/);
    assert.match(main, /obscureText: componentId == 'input\.passwordinput'/);
    assert.match(main, /componentId == 'input\.searchinput' \? const Icon\(Icons\.search\) : null/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("v0.7.28 : CheckboxGroup, Searchable Select et Tags/Chips génèrent des contrôles interactifs liés aux données", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-form-controls-"));
  try {
    const project = { ...baseProject, widgets: [
      { id: "checks", type: "panel", componentId: "input.checkboxgroup", name: "checks", text: "Choix", options: ["A", "B"], x: 0, y: 0, width: 240, height: 120, visible: true, binding: { modelId: "m", field: "choices", direction: "two-way" } },
      { id: "search", type: "input", componentId: "input.searchable.select", name: "search", text: "Recherche", options: ["Paris", "Lyon"], x: 0, y: 130, width: 240, height: 50, visible: true },
      { id: "tags", type: "input", componentId: "input.tags.chips", name: "tags", text: "Étiquettes", options: ["Urgent", "Client"], x: 0, y: 190, width: 240, height: 80, visible: true }
    ], dataModels: [{ id: "m", name: "Modèle", persistence: "sqlite", fields: [{ name: "choices", type: "string" }], seed: [] }] };
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /CheckboxListTile\(value: multiValues\[key\]!.contains\(option\)/);
    assert.match(dart, /Autocomplete<String>/);
    assert.match(dart, /FilterChip\(/);
    assert.match(dart, /Map<String, List<String>> multiValues/);
    assert.equal(checkDartStructure(dart).ok, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("sans icône dans le projet, le logo BERKIOS GRAPHIC remplace celui de Flutter partout", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-default-icon-"));
  try {
    await mkdir(path.join(dir, "web"), { recursive: true }); // simule le squelette créé par « flutter create »
    const result = await generateFlutterProject(baseProject, dir);
    const logo = await readFile(new URL("../assets/default_app_icon.png", import.meta.url));
    assert.equal(result.appIcon.source, "default");
    assert.deepEqual(await readFile(path.join(dir, "assets", "app_icon.png")), logo);
    assert.deepEqual(await readFile(path.join(dir, "web", "favicon.png")), logo);
    assert.deepEqual(await readFile(path.join(dir, "web", "icons", "Icon-512.png")), logo);
    const ico = await readFile(path.join(dir, "windows", "runner", "resources", "app_icon.ico"));
    assert.equal(ico.readUInt16LE(2), 1);
    assert.deepEqual(ico.subarray(22), logo);
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    assert.match(pubspec, /flutter_launcher_icons: \^0\.14\.3/);
    assert.match(await readFile(path.join(dir, "README.md"), "utf8"), /logo BERKIOS GRAPHIC/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("l'icône du projet est prioritaire, y compris un ICO contenant un PNG", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKioAAAAASUVORK5CYII=", "base64");
  const header = Buffer.alloc(22); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4); header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  const icoFile = Buffer.concat([header, png]);
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-user-icon-"));
  try {
    const fromPng = await generateFlutterProject({ ...baseProject, icon: `data:image/png;base64,${png.toString("base64")}` }, dir);
    assert.equal(fromPng.appIcon.source, "user");
    assert.deepEqual(await readFile(path.join(dir, "assets", "app_icon.png")), png);
    const fromIco = await generateFlutterProject({ ...baseProject, icon: `data:image/x-icon;base64,${icoFile.toString("base64")}` }, dir);
    assert.equal(fromIco.appIcon.source, "user");
    assert.deepEqual(await readFile(path.join(dir, "assets", "app_icon.png")), png);
    assert.deepEqual(await readFile(path.join(dir, "windows", "runner", "resources", "app_icon.ico")), icoFile);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("un format d'icône non convertible retombe sur le logo BERKIOS avec un avertissement explicite", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-svg-icon-"));
  try {
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64");
    const result = await generateFlutterProject({ ...baseProject, icon: `data:image/svg+xml;base64,${svg}` }, dir);
    assert.equal(result.appIcon.source, "default");
    assert.match(result.appIcon.note, /Réimportez l'icône/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("génère une navigation à shell persistant avec contenu dans la zone hôte", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-content-shell-"));
  try {
    const project = {
      ...baseProject,
      mainInterfaceId: "shell",
      interfaces: [
        { id: "shell", name: "Application", kind: "page", sidebarWidgetId: "sidebar", contentHostWidgetId: "outlet", contentDefaultInterfaceId: "home-content", canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [
          { id: "outlet", type: "panel", name: "zone_contenu", text: "", x: 200, y: 0, width: 600, height: 600, visible: true },
          { id: "menu", type: "button", name: "menu", text: "Produits", x: 10, y: 10, width: 150, height: 40, visible: true, buttonAction: { type: "navigate-content", targetInterfaceId: "products" } },
        ] },
        { id: "home-content", name: "Accueil contenu", kind: "page", canvas: { width: 600, height: 600, background: "#ffffff" }, widgets: [] },
        { id: "products", name: "Produits", kind: "page", canvas: { width: 600, height: 600, background: "#ffffff" }, widgets: [] },
      ],
    };
    const result = await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.equal(result.generator, "runtime");
    assert.match(main, /contentHostWidgetId/);
    assert.match(main, /contentDefaultInterfaceId/);
    assert.match(main, /case 'navigate-content'/);
    assert.match(main, /Widget\? _contentOutlet/);
    assert.match(main, /_navigateContent\(targetInterface\)/);
    assert.match(main, /case 'toggle-sidebar'/);
    assert.match(main, /sidebarCollapsed/);
    assert.match(main, /void toggleSidebar\(\) => _toggleSidebar\(\)/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("embarque les ressources d'icônes du paquet dans Flutter et rend les SVG hors ligne", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-icon-assets-"));
  try {
    const iconsJson = JSON.stringify({ icons: [{ name: "berkios-mark", label: "Logo", asset: "icons/mark.svg" }] });
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
    const resources = {
      schemaVersion: 1,
      iconLibraries: [{ id: "berkios-icons", name: "Berkios Icons", version: "1.0.0", license: "MIT", format: "svg", assets: [
        { path: "icons.json", mimeType: "application/json", base64: Buffer.from(iconsJson).toString("base64") },
        { path: "icons/mark.svg", mimeType: "image/svg+xml", base64: Buffer.from(svg).toString("base64") },
      ] }],
    };
    const project = { ...baseProject, widgets: [{ ...baseProject.widgets[0], icon: "bg:library:berkios-icons/berkios-mark" }] };
    await generateFlutterProject(project, dir, resources);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    const copiedSvg = await readFile(path.join(dir, "assets", "icon_libraries", "berkios-icons", "icons", "mark.svg"), "utf8");
    assert.equal(copiedSvg, svg);
    assert.match(main, /package:flutter_svg\/flutter_svg\.dart/);
    assert.match(main, /SvgPicture\.asset\("assets\/icon_libraries\/berkios-icons\/icons\/mark\.svg"/);
    assert.match(pubspec, /flutter_svg: \^2\.0\.17/);
    assert.match(pubspec, /- assets\/icon_libraries\/berkios-icons\/icons\/mark\.svg/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("refuse les chemins de ressources d'icônes qui sortent du projet", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-icon-path-"));
  try {
    await assert.rejects(() => generateFlutterProject(baseProject, dir, {
      schemaVersion: 1,
      iconLibraries: [{ id: "bad", name: "Bad", version: "1", license: "MIT", assets: [
        { path: "../outside.txt", mimeType: "text/plain", base64: Buffer.from("bad").toString("base64") },
      ] }],
    }), /Chemin de ressource invalide/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("génère le runtime Flutter des commandes de données et le branche aux actions", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-data-command-runtime-"));
  try {
    const project = { ...baseProject, interfaces: [{ id: "main", name: "Accueil", widgets: [{ id: "run", type: "button", text: "Charger", buttonAction: { type: "data-command", command: "charger", arguments: ["utilisateur"], targetWidgetId: "result" } }, { id: "result", type: "label", text: "" }] }], mainInterfaceId: "main" };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const runtime = await readFile(path.join(dir, "lib", "data_command_runtime.dart"), "utf8");
    assert.match(main, /import 'data_command_runtime\.dart';/);
    assert.match(main, /case 'data-command':/);
    assert.match(main, /_dataCommandRuntime/);
    assert.match(main, /BerkiosDataCommandRuntime\(/);
    assert.match(main, /_BerkiosGeneratedSqlAdapter\(\(\) => _db\)/);
    assert.match(main, /case 'sql-transaction':/);
    assert.match(main, /Suppression sans condition interdite/);
    assert.match(runtime, /case 'tableau-pivoter':/);
    assert.match(runtime, /case 'stocker':/);
    assert.deepEqual(checkDartStructure(main), { ok: true });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("propage le thème de design vers ThemeData et le mode Flutter", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-theme-"));
  try {
    const project = {
      ...baseProject,
      designTheme: {
        name: "Forêt", mode: "dark",
        color: { primary: "#147d52", onPrimary: "#ffffff", surface: "#fefefe", text: "#15231b", border: "#cddbd3", danger: "#bb2222" },
        colorDark: { primary: "#65d6a0", onPrimary: "#10251b", surface: "#102019", text: "#effaf3", border: "#365546", danger: "#ff8888" },
        typography: { fontFamily: "Inter", baseSize: 16, headingScale: 1.3, lineHeight: 1.5 },
        spacing: { unit: 6, radius: 14, controlHeight: 48 }, states: { hover: "#0f6b45", disabledOpacity: 0.4, focusWidth: 3 },
      },
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /_berkiosTheme\(false\)/);
    assert.match(main, /_berkiosTheme\(true\)/);
    assert.match(main, /ThemeMode\.dark/);
    assert.match(main, /designTheme/);
    assert.match(main, /65d6a0/i);
    assert.match(main, /102019/i);
    assert.match(main, /ElevatedButtonThemeData/);
    assert.match(main, /OutlinedButtonThemeData/);
    assert.match(main, /TextButtonThemeData/);
    assert.match(main, /InputDecorationTheme/);
    assert.match(main, /DividerThemeData/);
    assert.match(main, /AppBarTheme/);
    assert.match(main, /SnackBarThemeData/);
    assert.match(main, /TooltipThemeData/);
    assert.match(main, /fontFamily: fontFamily/);
    assert.match(main, /baseSize/);
    assert.match(main, /controlHeight/);
    assert.match(main, /focusWidth/);
    assert.match(main, /0f6b45/i);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("projet importé d'Excel : le UserForm de démarrage s'ouvre seul, puis l'application continue sur l'accueil (v0.7.261)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-launcher-"));
  try {
    const project = {
      ...baseProject,
      mainInterfaceId: "if_userform1",
      interfaces: [
        { id: "if_accueil", name: "ACCUEIL", kind: "page", canvas: { width: 1000, height: 700, background: "#ffffff" }, widgets: [] },
        { id: "if_userform1", name: "UserForm1", kind: "modal", canvas: { width: 420, height: 300, background: "#ffffff" }, script: { language: "fr", source: "quand clic \"CommandButton1\"\n  interface-fermer\n  feuille-activer \"ACCUEIL\"\nfin" }, widgets: [] },
      ],
    };
    const check = analyzeProject(project);
    assert.equal(check.ok, true, check.errors.join("; "));
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /mainInterfaceId.{1,6}if_userform1/);
    assert.match(main, /if_userform1[^]{1,60}kind[^]{1,6}modal/);
    const structure = checkDartStructure(main);
    assert.equal(structure.ok, true, structure.message);
    assert.match(main, /late final String homeInterfaceId = _computeHomeInterfaceId\(\);/);
    assert.match(main, /void _goHome\(\)/);
    assert.match(main, /case 'form\.close':/);
    assert.match(main, /case 'sheet\.activate': return '';/);
    assert.doesNotMatch(main, /currentInterfaceId = mainInterfaceId\); \}/, "fermer ne doit plus ramener à l'écran de connexion");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("projet importé d'Excel : le classeur est embarqué et piloté par l'hôte Dart (v0.7.262)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-excel-embed-"));
  try {
    const cell = (value) => ({ value, type: typeof value === "number" ? "n" : "s", numberFormat: null, style: { bold: true }, hyperlink: null, comment: [] });
    const project = {
      ...baseProject,
      mainInterfaceId: "if_userform1",
      interfaces: [
        { id: "if_accueil", name: "ACCUEIL", kind: "page", canvas: { width: 1000, height: 700, background: "#ffffff" }, widgets: [
          { id: "t", type: "table", name: "t", text: "", x: 0, y: 0, width: 400, height: 200, excelRange: { sheet: "PARAMETRE", range: "B2:C4", headerRow: 2 } },
          { id: "c", type: "label", name: "c", text: "", x: 0, y: 220, width: 100, height: 30, excelCell: { sheet: "PARAMETRE", address: "B3" } },
        ] },
        { id: "if_userform1", name: "UserForm1", kind: "modal", canvas: { width: 420, height: 300, background: "#ffffff" }, widgets: [] },
      ],
      excelPackage: { inventory: { sheets: [{ name: "PARAMETRE", features: { tables: [{ name: "UTILISATEUR", ref: "B2:C4" }] } }] } },
      excelWorkbook: { sheets: [{ name: "PARAMETRE", state: "visible", cells: { B2: cell("NOM"), C2: cell("MDP"), B3: cell("admin"), C3: cell("1234"), D9: { value: null } } }], definedNames: [{ name: "Bon", formula: "PARAMETRE!$B$3" }, { name: "Mort", formula: "#REF!" }] },
    };
    const embedded = excelEmbedConfig(project);
    assert.deepEqual(embedded.excelTables, [{ name: "UTILISATEUR", sheet: "PARAMETRE", ref: "B2:C4" }]);
    assert.deepEqual(embedded.excelWorkbook.sheets[0].cells, { B2: "NOM", C2: "MDP", B3: "admin", C3: "1234" }, "valeurs seules, sans style ni cellule vide");
    assert.deepEqual(embedded.excelWorkbook.definedNames, [{ name: "Bon", formula: "PARAMETRE!$B$3" }], "noms #REF! écartés");
    assert.deepEqual(excelEmbedConfig(baseProject), {}, "projet non importé : rien d'embarqué");
    await generateFlutterProject(project, dir);
    for (const file of ["berkios_workbook.dart", "berkios_formula_values.dart", "berkios_formula_parser.dart", "berkios_formula_functions.dart", "berkios_formula_engine.dart", "berkios_excel_host.dart", "berkios_sheet_pdf.dart"]) {
      assert.ok((await readFile(path.join(dir, "lib", file), "utf8")).length > 100, file);
    }
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /import 'berkios_excel_host\.dart';/);
    assert.match(main, /createBerkiosExcelHost\(project/);
    assert.match(main, /host\.execute\(action, args\)/);
    assert.match(main, /excelRange/);
    assert.match(main, /_excelCellText\(w\)/);
    assert.match(main, /UTILISATEUR/);
    for (const file of ["main.dart", "berkios_excel_host.dart", "berkios_sheet_pdf.dart"]) {
      const structure = checkDartStructure(await readFile(path.join(dir, "lib", file), "utf8"));
      assert.equal(structure.ok, true, `${file} : ${structure.message}`);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("classeur embarqué : impression/PDF, persistance, synthèse vocale et saisie liée sont branchés (v0.7.263)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-excel-platform-"));
  try {
    const cell = (value, style = null) => ({ value, type: typeof value === "number" ? "n" : "s", numberFormat: null, style, hyperlink: null, comment: [] });
    const project = {
      ...baseProject,
      interfaces: [{ id: "if_facture", name: "FACTURE", kind: "page", canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [
        { id: "qte", type: "input", name: "qte", text: "Quantité", x: 0, y: 0, width: 200, height: 40, excelCell: { sheet: "FACTURE", address: "G7" } },
      ] }],
      mainInterfaceId: "if_facture",
      excelWorkbook: { sheets: [{
        name: "FACTURE", range: "E2:G36", state: "visible",
        cells: {
          E2: cell("Facture", { font: { bold: true }, alignment: { horizontal: "center" }, fill: { patternType: "solid", fgColor: "FFFFFF00" }, border: { top: { style: "thin" } } }),
          G7: cell(5),
        },
        merges: ["E2:G2"], columns: [{ index: 5, width: 20, hidden: false }, { index: 6, width: null, hidden: true }], rows: [{ index: 2, height: 30, hidden: false }],
        print: { areas: ["$E$2:$G$36"], orientation: "landscape", paperSize: 9 },
      }], definedNames: [] },
    };
    const sheet = excelEmbedConfig(project).excelWorkbook.sheets[0];
    assert.equal(sheet.range, "E2:G36");
    assert.deepEqual(sheet.print, { areas: ["$E$2:$G$36"], orientation: "landscape", paperSize: 9 });
    assert.deepEqual(sheet.merges, ["E2:G2"]);
    assert.deepEqual(sheet.columns, [{ index: 5, width: 20, hidden: false }, { index: 6, width: null, hidden: true }]);
    assert.deepEqual(sheet.rows, [{ index: 2, height: 30, hidden: false }]);
    assert.deepEqual(sheet.styles, { E2: { b: true, h: "center", f: "FFFF00", bd: true } });
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /import 'berkios_sheet_pdf\.dart';/);
    assert.match(main, /action == 'sheet\.print' \|\| action == 'sheet\.export-pdf'/);
    assert.match(main, /Printing\.layoutPdf/);
    assert.match(main, /FlutterTts\(\)/);
    assert.match(main, /host\.speak = /);
    assert.match(main, /host\.saveSink = /);
    assert.match(main, /_restoreWorkbookState\(\); await _hydrateBindings\(\)/);
    assert.match(main, /_writeExcelInput\(key, w, value\)/);
    assert.doesNotMatch(main, /pas encore pris en charge dans l'application exportée/);
    const pubspec = await readFile(path.join(dir, "pubspec.yaml"), "utf8");
    for (const dep of ["pdf:", "printing:", "flutter_tts:"]) assert.ok(pubspec.includes(`  ${dep}`), dep);
    const host = await readFile(path.join(dir, "lib", "berkios_excel_host.dart"), "utf8");
    assert.doesNotMatch(host, /ne sont pas encore pris en charge/);
    for (const file of ["main.dart", "berkios_excel_host.dart", "berkios_sheet_pdf.dart"]) {
      const structure = checkDartStructure(await readFile(path.join(dir, "lib", file), "utf8"));
      assert.equal(structure.ok, true, `${file} : ${structure.message}`);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("projet importé d'Excel : images, image de fond, bordures et polices sont reproduites dans Flutter (v0.7.265)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-excel-visuals-"));
  try {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const project = {
      ...baseProject,
      mainInterfaceId: "if_accueil",
      interfaces: [{ id: "if_accueil", name: "ACCUEIL", kind: "page", canvas: { width: 800, height: 600, background: "#f2f2f2", backgroundImage: png, backgroundSize: "stretch" }, widgets: [
        { id: "p1", type: "label", name: "Image 5", text: "", x: 10, y: 10, width: 100, height: 100, excelDrawing: { kind: "picture", imageData: png } },
        { id: "g1", type: "label", name: "Groupe 11", text: "", x: 120, y: 10, width: 200, height: 80, excelDrawing: { kind: "group", macro: "Evil", composite: [
          { kind: "picture", x: 0, y: 0, width: 60, height: 60, imageData: png, zOrder: 1 },
          { kind: "textbox", x: 60, y: 0, width: 140, height: 60, text: "VENTE", textStyle: { fontSize: 18, fontWeight: "bold", color: "#ff0000", fontFamily: "Calibri" }, zOrder: 2 },
        ] } },
        { id: "c1", type: "label", name: "c1", text: "Total", x: 10, y: 150, width: 120, height: 30, style: { color: "#111111", background: "#ffffff", fontSize: 12, fontWeight: "bold", align: "left", radius: 0, borderColor: "#000000", borderWidth: 1, borderStyle: "dashed", borderSides: "tb", fontFamily: "Calibri", fontStyle: "italic", textDecoration: "underline", verticalAlign: "bottom", paddingLeft: 6 } },
      ] }],
      excelWorkbook: { sheets: [{ name: "ACCUEIL", cells: {} }], definedNames: [] },
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    assert.doesNotMatch(main, /Berkios AI|_BerkiosAi/, "le bouton Berkios AI n'existe plus dans les applications générées");
    const config = JSON.parse(JSON.parse(main.match(/const String _berkiosProjectJson = (".*");/)[1].replace(/\\\$/g, "$")));
    assert.equal(Object.keys(config.excelMedia).length, 1, "la même image n'est embarquée qu'une fois");
    const iface = config.interfaces[0];
    assert.equal(iface.canvas.backgroundImageKey, "m0");
    assert.equal(iface.canvas.backgroundImage, undefined);
    assert.equal(iface.widgets[0].excelDrawing.imageKey, "m0");
    assert.equal(iface.widgets[1].excelDrawing.composite.length, 2);
    assert.equal(iface.widgets[1].excelDrawing.macro, undefined, "aucune macro n'est transmise par les dessins");
    assert.equal(iface.widgets[2].style.borderSides, "tb");
    assert.equal(config.designTheme.mode, "light");
    assert.equal(config.designTheme.typography.fontFamily, "Calibri");
    for (const symbol of ["_mediaBytes", "_excelLayer(", "_excelDrawing(", "_canvasImage(", "_BerkiosBorderPainter", "_excelTextExtras(", "_textAlignment("]) assert.ok(main.includes(symbol), symbol);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("tableau Flutter : taille, police et couleur du composant s'appliquent aux en-têtes et cellules (v0.7.266)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-table-font-"));
  try {
    const project = {
      ...baseProject,
      schemaVersion: "1.3",
      interfaces: [{ id: "main", name: "Tableau", canvas: { width: 900, height: 650 }, widgets: [
        { id: "t1", type: "table", name: "tableau", text: "Produits", x: 0, y: 0, width: 600, height: 360, visible: true,
          tableRowsText: "nom;prix\nStylo;2\nCahier;5", tableColumns: ["nom", "prix"],
          style: { color: "#111111", background: "#ffffff", fontSize: 18, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0, fontFamily: "Verdana", fontStyle: "italic" } }
      ] }]
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    for (const symbol of ["dataTextStyle: tableTextStyle", "headingTextStyle: tableTextStyle.copyWith(fontWeight: FontWeight.bold)", "dataRowMinHeight: tableRowMinHeight", "DefaultTextStyle.of(cellContext).style"]) assert.ok(main.includes(symbol), symbol);
    const config = JSON.parse(JSON.parse(main.match(/const String _berkiosProjectJson = (".*");/)[1].replace(/\\\$/g, "$")));
    assert.equal(config.interfaces[0].widgets[0].style.fontFamily, "Verdana");
    assert.equal(config.interfaces[0].widgets[0].style.fontSize, 18);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("tableaux : interligne et bordures Word configurables sont générés dans Flutter", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-table-borders-"));
  try {
    const project = { ...baseProject, widgets: [{
      id: "table", type: "table", name: "tableau", text: "Tableau", x: 0, y: 0,
      width: 500, height: 300, visible: true, tableColumns: ["Produit", "Prix"],
      tableRowsText: "Clavier;25", tableDisplayMode: "excel",
      tableLineHeight: 24, tableBorderStyle: "solid", tableBorderColor: "#a6a6a6",
      tableBorderWidth: 1.5, tableBorderOuter: true,
      tableBorderHorizontal: true, tableBorderVertical: true
    }] };
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /tableLineHeight/);
    assert.match(dart, /TableBorder\(/);
    assert.match(dart, /horizontalInside:/);
    assert.match(dart, /verticalInside:/);
    assert.match(dart, /tableWordBorder/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("tableau Flutter : casse du texte et ajout de ligne avec Tab", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-table-tab-case-"));
  try {
    const project = { ...baseProject, widgets: [{
      id: "table", type: "table", name: "tableau", text: "Tableau", x: 0, y: 0,
      width: 500, height: 300, visible: true, tableColumns: ["Produit", "Prix"],
      tableRowsText: "Clavier;25", tableDisplayMode: "excel", tableCellEditing: true,
      tableAddRowOnTab: true, tableTextTransform: "uppercase", style: { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0, fontFamily: "Arial Black" }
    }] };
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /tableAddRowOnTab/);
    assert.match(dart, /_appendTableRow/);
    assert.match(dart, /LogicalKeyboardKey\.tab/);
    assert.match(dart, /_tableCase/);
    assert.match(dart, /Arial Black/);
    assert.deepEqual(checkDartStructure(dart), { ok: true });
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("v0.7.270 tableau Flutter : sans cadre, bordure extérieure optionnelle, DataTable responsive", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-table-datatable-"));
  try {
    const project = { ...baseProject, widgets: [{
      id: "table", type: "table", name: "tableau", text: "Tableau", x: 0, y: 0,
      width: 500, height: 300, visible: true, tableColumns: ["Produit", "Prix"],
      tableRowsText: "Clavier;25", tableResponsiveMode: "stack",
      style: { color: "#111111", background: "#ffffff", fontSize: 18, fontWeight: "normal", align: "left", radius: 8, borderColor: "#ff0000", borderWidth: 4 }
    }] };
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /final borderWidth = w\['type'\]\?\.toString\(\) == 'table' \? 0\.0/);
    assert.match(dart, /final tableOuterBorder = table\['tableBorderOuter'\] == true;/);
    assert.match(dart, /LayoutBuilder\(builder: \(tableContext, tableConstraints\)/);
    assert.match(dart, /IntrinsicColumnWidth\(flex: 1\.0\)/);
    assert.match(dart, /tableResponsiveMode/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("v0.7.271 tableau Flutter : Tab ajoute une ligne avec « Cellules modifiables », focus sur la nouvelle ligne et tableau vide", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-table-tab-271-"));
  try {
    const project = { ...baseProject, widgets: [{
      id: "table", type: "table", name: "tableau", text: "Tableau", x: 0, y: 0,
      width: 500, height: 300, visible: true, tableColumns: ["Produit", "Prix"],
      tableRowsText: "Clavier;25", tableEditable: true, tableAddRowOnTab: true,
      style: { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0 }
    }] };
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /pendingTableFocus/);
    assert.match(dart, /autofocus: focusThisCell/);
    assert.match(dart, /tablePageIndexes\[key\] = 1 << 20/);
    assert.match(dart, /table\['tableCellEditing'\] == true \|\| table\['tableEditable'\] == true/);
    assert.match(dart, /Ajouter une ligne/);
    assert.deepEqual(checkDartStructure(dart), { ok: true });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("v0.7.272 Flutter : les images et groupes Excel à macro (type « button ») sont dessinés, pas remplacés par un bouton texte", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-excel-picture-buttons-272-"));
  try {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const png2 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const style = { color: "#1e293b", background: "transparent", fontSize: 14, fontWeight: "bold", align: "center", radius: 10, borderColor: "#cbd5e1", borderWidth: 0 };
    const project = {
      ...baseProject,
      mainInterfaceId: "if_accueil",
      excelMediaRegistry: { excel_asset_logo: { id: "excel_asset_logo", mime: "image/png", data: png2 } },
      interfaces: [{ id: "if_accueil", name: "ACCUEIL", kind: "page", canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [
        // Image avec macro : importée comme « button » (cas réel de MA_BOUTIKA / FACTURE AUTOMATISEE)
        { id: "image_5", type: "button", name: "image_5", text: "Image 5", x: 0, y: 0, width: 400, height: 300, visible: true, style, excelDrawing: { kind: "picture", imageData: png } },
        // Image référencée uniquement par assetId (registre de médias)
        { id: "image_2", type: "button", name: "image_2", text: "Image 2", x: 420, y: 0, width: 100, height: 100, visible: true, style, excelDrawing: { kind: "picture", assetId: "excel_asset_logo" } },
        // Groupe (icône + libellé) avec macro
        { id: "groupe_11", type: "button", name: "groupe_11", text: "ACCUEIL", x: 0, y: 320, width: 125, height: 140, visible: true, style, excelDrawing: { kind: "group", composite: [
          { kind: "picture", x: 0, y: 0, width: 125, height: 108, imageData: png, zOrder: 0 },
          { kind: "shape", x: 14, y: 107, width: 99, height: 32, text: "ACCUEIL", textStyle: { fontSize: 16, fontWeight: "bold", color: "#ffffff", fontFamily: "Arial Black" }, zOrder: 1 },
        ] } },
        // Vrai bouton sans dessin : doit rester un bouton Material
        { id: "ok", type: "button", name: "ok", text: "OK", x: 200, y: 320, width: 120, height: 40, visible: true, style: { ...style, background: "#2563eb", color: "#ffffff" } },
      ] }],
      excelWorkbook: { sheets: [{ name: "ACCUEIL", cells: {} }], definedNames: [] },
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(main), { ok: true });
    const config = JSON.parse(JSON.parse(main.match(/const String _berkiosProjectJson = (".*");/)[1].replace(/\\\$/g, "$")));
    const widgets = config.interfaces[0].widgets;
    assert.equal(widgets[0].type, "button");
    assert.ok(widgets[0].excelDrawing.imageKey, "l'image d'un bouton est embarquée");
    assert.ok(widgets[1].excelDrawing.imageKey, "l'image référencée par assetId est embarquée");
    assert.equal(widgets[2].excelDrawing.composite.length, 2);
    assert.ok(widgets[2].excelDrawing.composite[0].imageKey, "l'icône du groupe est embarquée");
    assert.equal(widgets[3].excelDrawing, undefined, "un bouton ordinaire n'a pas de dessin");
    // Le rendu du cas « button » doit tester le dessin AVANT de construire le FilledButton.
    const buttonCase = main.slice(main.indexOf("case 'button':"));
    const drawingAt = buttonCase.indexOf("_excelDrawing(w)");
    const filledAt = buttonCase.indexOf("FilledButton(");
    assert.ok(drawingAt > 0 && filledAt > drawingAt, "le dessin Excel est prioritaire sur le bouton Material");
    assert.match(buttonCase.slice(drawingAt, filledAt), /GestureDetector[\s\S]*_runAction\(context, iface, w\)[\s\S]*_runEvents\(context, iface, w, 'click'\)[\s\S]*break;/, "le dessin reste cliquable (macro / événements)");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("v0.7.273 Flutter : _num est défini dans l'état du runtime (les tableaux l'appellent), le build Windows ne casse plus", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-num-helper-273-"));
  try {
    await generateFlutterProject({ ...baseProject, widgets: [] }, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const start = main.indexOf("class _BerkiosRuntimeHomeState");
    assert.ok(start > 0);
    const rest = main.slice(start);
    const nextClass = rest.slice(10).search(/\nclass /);
    const body = nextClass > 0 ? rest.slice(0, nextClass + 10) : rest;
    assert.match(body, /\n  double _num\(Object\? v, \[double fallback = 0\]\)/, "_num est une méthode de _BerkiosRuntimeHomeState");
    assert.ok(/[^\w.]_num\(/.test(body), "les tableaux appellent bien _num dans cette classe");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("modules de code et CetteApplication : embarqués en paquet, hôte Dart copié et branché (v0.7.298)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-modules-"));
  try {
    const project = {
      ...baseProject,
      appModules: [{ id: "reseau", name: "Réseau", target: "les-deux", dependencies: [], events: {}, tasks: [], source: `module "Reseau"\n\nfonction demarrer() -> Vide\n  etat_notifier("reseau.pret", vrai)\n\npublique fonction estPret() -> Bool\n  soit e = etat_observer("reseau.pret")\n  retourner e.exists == vrai\n` }],
      application: { source: `module "CetteApplication"\n\nfonction auDemarrage() -> Vide\n  etat_notifier("config.demarre", vrai)\n` },
    };
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /import 'berkios_app_host\.dart';/);
    assert.match(main, /const String _berkiosAppBundleJson = "/);
    assert.match(main, /BerkiosAppHost\.fromJson\(_berkiosAppBundleJson/);
    assert.match(main, /_runModuleCall\(context, iface, action\)/);
    assert.match(main, /case 'module-call':/);
    const host = await readFile(path.join(dir, "lib", "berkios_app_host.dart"), "utf8");
    assert.ok(host.includes("class BerkiosAppHost"));
    for (const file of ["main.dart", "berkios_app_host.dart"]) {
      const structure = checkDartStructure(await readFile(path.join(dir, "lib", file), "utf8"));
      assert.equal(structure.ok, true, `${file} : ${structure.message}`);
    }
    // le paquet embarqué est du JSON valide et décrit les deux fichiers
    const literal = /const String _berkiosAppBundleJson = ("(?:[^"\\]|\\.)*");/.exec(main);
    assert.ok(literal, "paquet embarqué introuvable");
    const bundle = JSON.parse(JSON.parse(literal[1].replace(/\\\$/g, "$")));
    assert.equal(bundle.format, "berkios-app-bundle/1");
    assert.deepEqual(bundle.modules.map((m) => m.id), ["reseau"]);
    assert.ok(bundle.application);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("sans module : aucun paquet embarqué, le Dart reste valide", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-nomodules-"));
  try {
    await generateFlutterProject(baseProject, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /const String _berkiosAppBundleJson = '';/);
    const structure = checkDartStructure(main);
    assert.equal(structure.ok, true, structure.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("un module que le runtime Flutter ne sait pas exécuter fait échouer la génération, avec la ligne", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-unsupported-"));
  try {
    const project = { ...baseProject, appModules: [{ id: "geo", name: "Geo", target: "les-deux", dependencies: [], events: {}, tasks: [], source: `module "Geo"\n\nclass Point\n  x: Int\n\nfonction demarrer() -> Vide\n  etat_notifier("a", 1)\n` }] };
    await assert.rejects(() => generateFlutterProject(project, dir), /runtime Flutter|classe|class/i);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
