import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clampTab, currentTab, dialogTexts, hostedHidden, isDialogOpen, layerOf, orderByLayer, parseTabs, type ContainerState } from "../src/model/containers.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const noState: ContainerState = { activeTab: () => undefined, dialogOpen: () => undefined };

test("les quatre conteneurs sont déclarés prêts", () => {
  for (const id of ["layout.tabscontainer", "layout.panneau.onglets.verticaux", "layout.boite.dialogue.confirmation", "layout.modaldialog"]) {
    const start = catalog.indexOf(`"id": "${id}"`);
    assert.ok(start >= 0, id);
    assert.match(catalog.slice(catalog.lastIndexOf("{", start), catalog.indexOf("}", start)), /"status": "ready"/, id);
  }
});

test("parseTabs lit « Titre | Contenu » et propose des onglets par défaut", () => {
  assert.deepEqual(parseTabs(["A | un", "B", " | vide"]), [{ title: "A", content: "un" }, { title: "B", content: "" }, { title: "Onglet 3", content: "vide" }]);
  assert.equal(parseTabs([]).length, 3);
  assert.equal(parseTabs(Array.from({ length: 30 }, (_, i) => `T${i}`)).length, 12);
  assert.equal(clampTab(99, 3), 2);
  assert.equal(clampTab(-4, 3), 0);
});

test("onglet actif : état d’exécution prioritaire sur la valeur par défaut", () => {
  const tabs = { id: "t", componentId: "layout.tabscontainer", options: ["A", "B", "C"], activeTab: 1 };
  assert.equal(currentTab(tabs, noState), 1);
  assert.equal(currentTab(tabs, { ...noState, activeTab: () => 2 }), 2);
  assert.equal(currentTab({ ...tabs, activeTab: 40 }, noState), 2);
});

test("les composants hébergés suivent l’onglet actif et l’ouverture de la fenêtre", () => {
  const tabs = { id: "t", componentId: "layout.tabscontainer", options: ["A", "B"], activeTab: 0, visible: true };
  const dlg = { id: "d", componentId: "layout.modaldialog", visible: true };
  const inB = { id: "x", hostId: "t", hostTab: 1 };
  const inDlg = { id: "y", hostId: "d" };
  const all = [tabs, dlg, inB, inDlg];
  assert.equal(hostedHidden(inB, all, noState), true);
  assert.equal(hostedHidden(inB, all, { ...noState, activeTab: () => 1 }), false);
  assert.equal(hostedHidden(inDlg, all, noState), true);
  assert.equal(hostedHidden(inDlg, all, { ...noState, dialogOpen: () => true }), false);
  assert.equal(hostedHidden({ id: "z", hostId: "inconnu" }, all, noState), false);
  assert.equal(isDialogOpen({ ...dlg, dialogOpen: true }, noState), true);
});

test("fenêtres et leur contenu sont dessinés au-dessus du reste", () => {
  const dlg = { id: "d", componentId: "layout.modaldialog" };
  const child = { id: "c", hostId: "d" };
  const page = { id: "p" };
  const all = [dlg, child, page];
  assert.equal(layerOf(page, all), 0); assert.equal(layerOf(dlg, all), 1); assert.equal(layerOf(child, all), 2);
  assert.deepEqual(orderByLayer(all, all).map((w) => w.id), ["p", "d", "c"]);
});

test("textes des boîtes de dialogue", () => {
  assert.deepEqual(dialogTexts({ componentId: "layout.boite.dialogue.confirmation", options: ["Supprimer ?", "Oui", "Non"] }), { message: "Supprimer ?", confirm: "Oui", cancel: "Non" });
  assert.equal(dialogTexts({ componentId: "layout.boite.dialogue.confirmation" }).cancel, "Annuler");
  assert.equal(dialogTexts({ componentId: "layout.modaldialog", options: ["Bonjour"] }).confirm, "Fermer");
});

test("l’aperçu gère onglets, fermeture, confirmation, Échap et actions afficher/masquer", () => {
  assert.match(main, /data-tab-select=/);
  assert.match(main, /role="tablist"/);
  assert.match(main, /data-dialog-confirm=/);
  assert.match(main, /closeDialogWidget\(widget, confirmed \? "submit" : "blur"\)/);
  assert.match(main, /event\.key === "Escape"/);
  assert.match(main, /runtimeDialogState\.set\(target\.id/);
  assert.match(main, /hostedHidden\(w, runtimeWidgets\(\), containerState\)/);
});

test("styles des onglets et dialogues", () => {
  assert.match(css, /\.w-tab\.is-active/);
  assert.match(css, /\.w-dialog\.is-open/);
});
