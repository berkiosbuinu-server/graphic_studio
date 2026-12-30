import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPACT_MAX_WIDTH, MEDIUM_MAX_WIDTH, DEFAULT_LEFT_TOOL, LEFT_TOOLS,
  windowClassFor, ribbonOnDemand, isLeftTool, normalizeShellState, planToolClick,
  toolForShortcut, ribbonOpenAfterTabClick,
} from "../src/model/shell-layout.ts";

test("classes de fenêtre : seuils 600 px et 1180 px (inclus dans la classe inférieure)", () => {
  assert.equal(windowClassFor(320), "compact");
  assert.equal(windowClassFor(COMPACT_MAX_WIDTH), "compact");
  assert.equal(windowClassFor(COMPACT_MAX_WIDTH + 1), "medium");
  assert.equal(windowClassFor(MEDIUM_MAX_WIDTH), "medium");
  assert.equal(windowClassFor(MEDIUM_MAX_WIDTH + 1), "expanded");
  assert.equal(windowClassFor(1920), "expanded");
  assert.equal(windowClassFor(Number.NaN), "compact");
});

test("le ruban passe à la demande sur téléphone ou fenêtre très basse", () => {
  assert.equal(ribbonOnDemand(390, 844), true);
  assert.equal(ribbonOnDemand(844, 390), true, "téléphone en paysage");
  assert.equal(ribbonOnDemand(1024, 768), false);
  assert.equal(ribbonOnDemand(1600, 900), false);
});

test("les quatre fenêtres d'outils ont des clés et des raccourcis uniques", () => {
  assert.deepEqual(LEFT_TOOLS.map((t) => t.key), ["explorer", "interfaces", "library", "layers"]);
  assert.equal(new Set(LEFT_TOOLS.map((t) => t.shortcut)).size, LEFT_TOOLS.length);
  assert.ok(isLeftTool("library"));
  assert.ok(!isLeftTool("attributes"));
  assert.ok(!isLeftTool(42));
});

test("état stocké : valeurs invalides → valeur par défaut", () => {
  assert.deepEqual(normalizeShellState(null), { left: DEFAULT_LEFT_TOOL });
  assert.deepEqual(normalizeShellState("x"), { left: DEFAULT_LEFT_TOOL });
  assert.deepEqual(normalizeShellState({ left: "nope" }), { left: DEFAULT_LEFT_TOOL });
  assert.deepEqual(normalizeShellState({ left: "layers" }), { left: "layers" });
});

test("clic sur le rail : ouvrir, changer d'outil, fermer", () => {
  assert.deepEqual(planToolClick({ active: "library", open: false }, "layers"), { active: "layers", toggleWindow: true });
  assert.deepEqual(planToolClick({ active: "library", open: true }, "layers"), { active: "layers", toggleWindow: false });
  assert.deepEqual(planToolClick({ active: "layers", open: true }, "layers"), { active: "layers", toggleWindow: true });
});

test("raccourcis Alt+chiffre", () => {
  assert.equal(toolForShortcut("1"), "explorer");
  assert.equal(toolForShortcut("3"), "library");
  assert.equal(toolForShortcut("9"), null);
});

test("ruban à la demande : toucher l'onglet actif d'un ruban ouvert le ferme", () => {
  assert.equal(ribbonOpenAfterTabClick({ open: false, activeTab: "home" }, "home"), true);
  assert.equal(ribbonOpenAfterTabClick({ open: true, activeTab: "home" }, "home"), false);
  assert.equal(ribbonOpenAfterTabClick({ open: true, activeTab: "home" }, "insert"), true);
});
