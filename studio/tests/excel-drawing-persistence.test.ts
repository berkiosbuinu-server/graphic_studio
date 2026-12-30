import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject } from "../src/model/project.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

test("l'ouverture d'un projet importé d'Excel conserve images, groupes, cellules et navigation", () => {
  const project: any = JSON.parse(JSON.stringify(createEmptyProject("standalone")));
  const widget = { id: "if_a__logo", type: "button", name: "logo", text: "ACCUEIL", x: 10, y: 20, width: 90, height: 80, visible: true, locked: false, style: {},
    buttonAction: { type: "open-interface", targetInterfaceId: "if_b" },
    excelDrawing: { kind: "group", name: "Groupe 1", macro: "[0]!accueil", macroBinding: { status: "inferred", via: "macro-name" }, imageData: PNG,
      composite: [{ kind: "picture", x: 0, y: 0, width: 90, height: 80, zOrder: 0, imageData: PNG, assetId: "excel_asset_1" }, { kind: "shape", text: "ACCUEIL", x: 0, y: 0, width: 90, height: 80, zOrder: 1 }] } };
  const cell = { id: "if_a__c", type: "label", name: "cellule_b2", text: "Titre", x: 0, y: 0, width: 80, height: 20, visible: true, locked: false, style: {}, excelCell: { sheet: "STOCK", address: "b2", formula: "=A1" } };
  const evil = { id: "if_a__x", type: "button", name: "evil", text: "x", x: 0, y: 0, width: 10, height: 10, visible: true, locked: false, style: {}, excelDrawing: { kind: "picture", imageData: "https://exemple.test/track.png" } };
  project.interfaces = [{ id: "if_a", name: "A", kind: "page", canvas: { width: 1280, height: 800, background: "#ffffff" }, widgets: [widget, cell, evil], navigation: { mode: "manual" } },
    { id: "if_b", name: "B", kind: "page", canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [] }];
  project.mainInterfaceId = "if_a"; project.activeInterfaceId = "if_a";
  project.canvas = project.interfaces[0].canvas; project.widgets = project.interfaces[0].widgets;
  project.excelMediaRegistry = { excel_asset_1: { id: "excel_asset_1", sha256: "ab", mime: "image/png", extension: "png", sizeBytes: 8, sourceParts: ["xl/media/image1.png"], data: PNG }, mauvais: { id: "mauvais", data: "javascript:alert(1)" } };
  const result = parseProject(project);
  assert.ok(result.ok, result.ok ? "" : result.error);
  if (!result.ok) return;
  const iface = result.project.interfaces.find((item) => item.id === "if_a")!;
  assert.equal(iface.navigation?.mode, "manual");
  const logo = iface.widgets.find((w) => w.name === "logo")!;
  assert.equal(logo.excelDrawing?.imageData, PNG);
  assert.equal(logo.excelDrawing?.composite?.length, 2);
  assert.equal(logo.excelDrawing?.macro, "[0]!accueil");
  assert.equal((logo.excelDrawing?.macroBinding as any).via, "macro-name");
  assert.equal((logo as any).buttonAction?.targetInterfaceId, "if_b");
  assert.deepEqual(iface.widgets.find((w) => w.name === "cellule_b2")!.excelCell, { sheet: "STOCK", address: "B2", formula: "=A1" });
  assert.equal(iface.widgets.find((w) => w.name === "evil")!.excelDrawing?.imageData, undefined, "une image distante n'est jamais conservée");
  assert.deepEqual(Object.keys(result.project.excelMediaRegistry ?? {}), ["excel_asset_1"]);
});
