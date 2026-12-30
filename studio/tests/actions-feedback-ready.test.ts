import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("les quatre composants Actions & retours sont déclarés prêts", () => {
  for (const id of ["action.menu", "action.icon.button", "feedback.toast.notification", "feedback.empty.state"]) {
    const start = catalog.indexOf(`"id": "${id}"`);
    assert.ok(start >= 0, `composant absent : ${id}`);
    const blockStart = catalog.lastIndexOf("{", start);
    const blockEnd = catalog.indexOf("}", start);
    assert.match(catalog.slice(blockStart, blockEnd), /"status": "ready"/, `${id} doit être prêt`);
  }
});

test("le menu d’actions ouvre le menu runtime et les actions restent exécutables", () => {
  assert.match(main, /button\?\.componentId === "action\.menu" \|\| button\?\.componentId === "layout\.dropdownbutton"/);
  assert.match(main, /class="w-action-menu-trigger"/);
  assert.match(main, /openActionMenu\(button, element\)/);
});

test("le bouton icône est un vrai bouton accessible", () => {
  assert.match(main, /class="w-icon-action" aria-label=/);
});

test("le toast propose un test réel et utilise le système de notifications runtime", () => {
  assert.match(main, /data-feedback-test=/);
  assert.match(main, /toast\(message, kind\)/);
  assert.match(main, /role="status" aria-live="polite"/);
});

test("l’état vide expose un appel à l’action et déclenche les événements configurés", () => {
  assert.match(main, /data-empty-state-action=/);
  assert.match(main, /runWidgetEvents\(widget, "click"\)/);
  assert.match(main, /feedback-empty-icon/);
});

test("les composants ont un style responsive, clair et sombre", () => {
  assert.match(css, /\.w-action-menu-trigger/);
  assert.match(css, /\.w-feedback-toast-preview/);
  assert.match(css, /\.w-feedback-empty/);
  assert.match(css, /#canvas\.runtime-theme-dark \.w-feedback-toast-preview/);
});
