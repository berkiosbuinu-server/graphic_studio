import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import { parseProject } from "../src/model/project.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

const NAV_IDS = ["navigation.back", "navigation.forward", "navigation.breadcrumb.trail", "layout.sidebar.navigation", "navigation.tabbar", "navigation.contextmenu", "navigation.pagination"];

test("les 7 composants « Navigation & menus » sont prêts", () => {
  const items = COMPONENT_CATALOG.filter((c) => c.category === "Navigation & menus");
  assert.deepEqual(items.map((c) => c.id).sort(), [...NAV_IDS].sort());
  for (const item of items) assert.equal(item.status, "ready", `${item.id} doit être prêt`);
});

test("chaque composant de navigation a une implémentation dans le Studio", () => {
  for (const id of NAV_IDS) assert.ok(main.includes(`"${id}"`) || main.includes(id), `aucune implémentation pour ${id}`);
  assert.match(main, /navigateRuntimeHistory\(-1\)/);
  assert.match(main, /navigateRuntimeHistory\(1\)/);
});

test("la pagination a un rendu accessible, des boutons précédent/suivant et un état runtime", () => {
  assert.match(main, /class="w-body w-pagination"/);
  assert.match(main, /aria-label="Page précédente"/);
  assert.match(main, /aria-label="Page suivante"/);
  assert.match(main, /aria-current="page"/);
  assert.match(main, /runtimePaginationState/);
  assert.match(main, /function goToPaginationPage/);
  assert.match(main, /runWidgetEvents\(w, "change"\)/);
});

test("la pagination pilote un tableau paginé et se lit depuis les scripts", () => {
  assert.match(main, /target\.type === "table" && target\.tablePagination/);
  assert.match(main, /if \(isPaginationWidget\(w\)\) return String\(paginationPage\(w\)\)/);
});

test("les onglets ont les rôles ARIA et la navigation clavier", () => {
  assert.match(main, /role="tablist"/);
  assert.match(main, /role="tab"/);
  assert.match(main, /aria-selected=/);
  assert.match(main, /"ArrowLeft", "ArrowRight", "Home", "End"/);
});

test("le menu contextuel s'ouvre au clic droit et au clavier", () => {
  assert.match(main, /data-context-zone/);
  assert.match(main, /"ContextMenu"/);
  assert.match(main, /event\.key === "F10" && event\.shiftKey/);
});

test("les onglets sont configurables comme les autres menus de navigation", () => {
  assert.match(main, /"layout\.sidebar\.navigation", "navigation\.tabbar"\]\.includes\(item\.id\)/);
  assert.match(main, /"layout\.sidebar\.navigation", "navigation\.tabbar"\]\.includes\(w\.componentId/);
});

test("les styles couvrent pagination, onglets et menu contextuel (mobile compris)", () => {
  for (const selector of [".w-pagination", ".w-page-btn.is-active", ".w-page-btn:disabled", ".w-contextzone", ".w-navigation-tabs"]) {
    assert.ok(css.includes(selector), `style manquant : ${selector}`);
  }
  assert.match(css, /@media \(max-width: 640px\) \{ \.w-pagination/);
});

test("les propriétés de pagination sont conservées et bornées par le modèle de projet", () => {
  const widget = { id: "p1", type: "panel", name: "pg", text: "Pagination", componentId: "navigation.pagination", x: 0, y: 0, width: 380, height: 48, pageCount: 25, pageCurrent: 3, pageTargetId: "t1" };
  const ok = parseProject({ schemaVersion: "1.0", name: "Test", widgets: [widget] });
  assert.ok(ok.ok, ok.ok ? "" : ok.error);
  if (!ok.ok) return;
  const w = ok.project.widgets.find((item) => item.id === "p1");
  assert.equal(w?.pageCount, 25);
  assert.equal(w?.pageCurrent, 3);
  assert.equal(w?.pageTargetId, "t1");
  const bad = parseProject({ schemaVersion: "1.0", name: "Test", widgets: [{ ...widget, pageCount: 999999, pageCurrent: -4 }] });
  assert.ok(bad.ok, bad.ok ? "" : bad.error);
  if (!bad.ok) return;
  assert.equal(bad.project.widgets[0].pageCount, 9999);
  assert.equal(bad.project.widgets[0].pageCurrent, 1);
});
