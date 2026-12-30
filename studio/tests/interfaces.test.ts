import test from "node:test";
import assert from "node:assert/strict";
import {
  activeInterface, addInterface, deleteInterface, duplicateInterface, interfaceWidgetCount,
  renameInterface, setInterfaceKind, switchInterface,
} from "../src/model/interfaces.ts";
import { cloneProject, createEmptyProject, createStarterProject, createWidget } from "../src/model/project.ts";

test("un nouveau projet contient une interface active", () => {
  const p = createStarterProject();
  assert.equal(p.interfaces.length, 1);
  assert.equal(activeInterface(p).id, p.activeInterfaceId);
  assert.equal(interfaceWidgetCount(p, p.activeInterfaceId), 4);
});

test("addInterface crée une interface vide de même taille, sans changer d'interface active", () => {
  const p = createStarterProject();
  p.canvas.width = 900;
  const first = p.activeInterfaceId;
  const added = addInterface(p);
  assert.equal(added.name, "Interface 2");
  assert.equal(added.widgets.length, 0);
  assert.equal(added.canvas.width, 900);
  assert.equal(p.activeInterfaceId, first);
});

test("switchInterface conserve les modifications de chaque interface", () => {
  const p = createStarterProject();
  const first = p.activeInterfaceId;
  const second = addInterface(p, "Détails");
  p.widgets[0].text = "modifié sur la première";
  assert.ok(switchInterface(p, second.id));
  assert.equal(p.widgets.length, 0);
  p.widgets.push(createWidget("label", p.widgets, p.canvas));
  p.canvas.background = "#123456";
  assert.ok(switchInterface(p, first));
  assert.equal(p.widgets[0].text, "modifié sur la première");
  assert.equal(p.widgets.length, 4);
  assert.ok(switchInterface(p, second.id));
  assert.equal(p.widgets.length, 1);
  assert.equal(p.canvas.background, "#123456");
  assert.equal(switchInterface(p, "inconnue"), false);
});

test("cloneProject recopie l'interface active (même si l'entrée est en retard)", () => {
  const p = createStarterProject();
  p.widgets.push(createWidget("button", p.widgets, p.canvas));
  const copy = cloneProject(p);
  assert.equal(copy.interfaces[0].widgets.length, 5);
  assert.equal(copy.widgets.length, 5);
});

test("renameInterface rend le nom unique et refuse un nom vide", () => {
  const p = createEmptyProject();
  const second = addInterface(p, "Autre");
  assert.equal(renameInterface(p, second.id, "  interface 1 "), "interface 1 2");
  assert.equal(renameInterface(p, second.id, "   "), null);
  assert.equal(renameInterface(p, "x", "Nom"), null);
  assert.equal(renameInterface(p, second.id, "Autre"), "Autre");
});

test("duplicateInterface copie les composants avec de nouveaux identifiants et recale les cibles d'actions", () => {
  const p = createStarterProject();
  p.widgets[1].buttonAction = { type: "toggle-widget", targetWidgetId: p.widgets[3].id };
  const sourceIds = p.widgets.map((w) => w.id);
  const copy = duplicateInterface(p, p.activeInterfaceId);
  assert.ok(copy);
  if (!copy) return;
  assert.equal(p.interfaces.length, 2);
  assert.equal(p.interfaces[1].id, copy.id);
  assert.equal(copy.name, "Interface 1 (copie)");
  assert.equal(copy.widgets.length, 4);
  assert.ok(copy.widgets.every((w) => !sourceIds.includes(w.id)));
  assert.equal(copy.widgets[1].buttonAction?.targetWidgetId, copy.widgets[3].id);
  assert.equal(p.widgets[1].buttonAction?.targetWidgetId, p.widgets[3].id); // l'original n'est pas modifié
  copy.widgets[0].text = "autre";
  assert.notEqual(p.widgets[0].text, "autre"); // copie profonde
});

test("deleteInterface : la dernière interface est protégée, la voisine devient active", () => {
  const p = createStarterProject();
  assert.equal(deleteInterface(p, p.activeInterfaceId), false);
  const a = p.activeInterfaceId;
  const b = addInterface(p, "B");
  const c = addInterface(p, "C");
  switchInterface(p, b.id);
  assert.ok(deleteInterface(p, b.id));
  assert.equal(p.interfaces.length, 2);
  assert.equal(p.activeInterfaceId, c.id);
  assert.equal(p.widgets.length, 0);
  assert.ok(deleteInterface(p, a)); // suppression d'une interface non active
  assert.equal(p.activeInterfaceId, c.id);
  assert.equal(deleteInterface(p, "inconnue"), false);
});

test("les interfaces ont un type : page par défaut, modale et panneau avec leurs dimensions", () => {
  const p = createStarterProject();
  assert.equal(activeInterface(p).kind, "page");
  const modal = addInterface(p, "Confirmation", "modal");
  const drawer = addInterface(p, "Filtres", "drawer");
  const page = addInterface(p, "Autre");
  assert.equal(modal.kind, "modal");
  assert.deepEqual(modal.canvas, { width: 520, height: 380, background: "#ffffff" });
  assert.deepEqual(drawer.canvas, { width: 380, height: 720, background: "#ffffff" });
  assert.equal(page.kind, "page");
  assert.equal(page.canvas.width, 1280); // une page reprend le canevas de l'interface active
});

test("duplicateInterface conserve le type ; setInterfaceKind le modifie", () => {
  const p = createStarterProject();
  const modal = addInterface(p, "Dialogue", "modal");
  const copy = duplicateInterface(p, modal.id);
  assert.equal(copy?.kind, "modal");
  assert.ok(setInterfaceKind(p, modal.id, "drawer"));
  assert.equal(p.interfaces.find((i) => i.id === modal.id)?.kind, "drawer");
  assert.equal(setInterfaceKind(p, "inconnue", "page"), false);
});
