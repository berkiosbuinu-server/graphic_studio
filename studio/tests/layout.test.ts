import assert from "node:assert/strict";
import { test } from "node:test";
import {
  INSPECTOR_LIMITS, MIN_EDITOR_WIDTH, SIDEBAR_LIMITS,
  clampPanelWidth, defaultLayout, maxPanelWidth, normalizeLayout,
} from "../src/model/layout.ts";

test("clampPanelWidth borne la largeur et arrondit", () => {
  assert.equal(clampPanelWidth(50, SIDEBAR_LIMITS), SIDEBAR_LIMITS.min);
  assert.equal(clampPanelWidth(9999, SIDEBAR_LIMITS), SIDEBAR_LIMITS.max);
  assert.equal(clampPanelWidth(300.6, SIDEBAR_LIMITS), 301);
});

test("clampPanelWidth respecte l'espace disponible sans passer sous le minimum", () => {
  assert.equal(clampPanelWidth(500, SIDEBAR_LIMITS, 320), 320);
  assert.equal(clampPanelWidth(500, SIDEBAR_LIMITS, 50), SIDEBAR_LIMITS.min);
});

test("clampPanelWidth remplace une valeur non numérique par la valeur par défaut", () => {
  assert.equal(clampPanelWidth(Number.NaN, INSPECTOR_LIMITS), INSPECTOR_LIMITS.default);
  assert.equal(clampPanelWidth(Infinity, INSPECTOR_LIMITS), INSPECTOR_LIMITS.default);
});

test("maxPanelWidth préserve la largeur minimale de l'éditeur", () => {
  assert.equal(maxPanelWidth(1400, 296, SIDEBAR_LIMITS), 1400 - 296 - MIN_EDITOR_WIDTH > SIDEBAR_LIMITS.max ? SIDEBAR_LIMITS.max : 1400 - 296 - MIN_EDITOR_WIDTH);
  assert.equal(maxPanelWidth(900, 296, SIDEBAR_LIMITS), SIDEBAR_LIMITS.min);
});

test("normalizeLayout : valeurs par défaut pour une entrée invalide", () => {
  assert.deepEqual(normalizeLayout(null), defaultLayout());
  assert.deepEqual(normalizeLayout("x"), defaultLayout());
  assert.deepEqual(normalizeLayout({ sidebarOpen: "oui", ribbonTab: "inconnu" }), defaultLayout());
});

test("normalizeLayout conserve et borne les valeurs valides", () => {
  const l = normalizeLayout({ sidebarWidth: 1000, inspectorWidth: 100, sidebarOpen: false, inspectorOpen: false, ribbonTab: "view", ribbonCollapsed: true, autoInspector: false });
  assert.equal(l.sidebarWidth, SIDEBAR_LIMITS.max);
  assert.equal(l.inspectorWidth, INSPECTOR_LIMITS.min);
  assert.equal(l.sidebarOpen, false);
  assert.equal(l.inspectorOpen, false);
  assert.equal(l.ribbonTab, "view");
  assert.equal(l.ribbonCollapsed, true);
  assert.equal(l.autoInspector, false);
});
