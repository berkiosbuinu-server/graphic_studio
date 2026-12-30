import test from "node:test";
import assert from "node:assert/strict";
import { canAddWidget, EDITION_LIMITS } from "../src/model/editions.ts";
import { createEmptyProject, createWidget } from "../src/model/project.ts";

test("Free refuse le tableau et plafonne le nombre de composants", () => {
  const p = createEmptyProject();
  assert.equal(canAddWidget(p, "table").ok, false);
  assert.equal(canAddWidget(p, "button").ok, true);
  for (let i = 0; i < EDITION_LIMITS.free.maxWidgets; i++) p.widgets.push(createWidget("label", p.widgets, p.canvas));
  const r = canAddWidget(p, "label");
  assert.equal(r.ok, false);
});

test("Pro et Premium autorisent tous les composants sans plafond", () => {
  const p = createEmptyProject();
  p.edition = "pro";
  assert.equal(canAddWidget(p, "table").ok, true);
  p.edition = "starter";
  assert.equal(canAddWidget(p, "table").ok, true);
  for (let i = 0; i < 150; i++) p.widgets.push(createWidget("label", p.widgets, p.canvas));
  assert.equal(canAddWidget(p, "label").ok, false);
  p.edition = "premium";
  assert.equal(canAddWidget(p, "table").ok, true);
});

test("Free : 50 composants par interface (chaque interface a son propre quota)", async () => {
  const { addInterface, switchInterface } = await import("../src/model/interfaces.ts");
  const { canAddWidgets, limitedWidgetCount } = await import("../src/model/editions.ts");
  const p = createEmptyProject();
  for (let i = 0; i < EDITION_LIMITS.free.maxWidgets; i++) p.widgets.push(createWidget("label", p.widgets, p.canvas));
  assert.equal(canAddWidget(p, "label").ok, false, "interface pleine");
  const second = addInterface(p, "Seconde");
  switchInterface(p, second.id);
  assert.equal(limitedWidgetCount(p), 0);
  assert.equal(canAddWidget(p, "label").ok, true, "la seconde interface repart de zéro");
  for (let i = 0; i < EDITION_LIMITS.free.maxWidgets - 1; i++) p.widgets.push(createWidget("label", p.widgets, p.canvas));
  assert.equal(canAddWidgets(p, 1).ok, true);
  const refused = canAddWidgets(p, 2);
  assert.equal(refused.ok, false);
  if (!refused.ok) { assert.match(refused.reason, /par interface/); assert.doesNotMatch(refused.reason, /confondues/); }
});

test("Starter : la limite reste comptée sur toutes les interfaces confondues", async () => {
  const { addInterface, switchInterface } = await import("../src/model/interfaces.ts");
  const { totalWidgetCount } = await import("../src/model/editions.ts");
  const p = createEmptyProject();
  p.edition = "starter";
  for (let i = 0; i < EDITION_LIMITS.starter.maxWidgets - 2; i++) p.widgets.push(createWidget("label", p.widgets, p.canvas));
  const second = addInterface(p, "Seconde");
  switchInterface(p, second.id);
  assert.equal(totalWidgetCount(p), EDITION_LIMITS.starter.maxWidgets - 2);
  p.widgets.push(createWidget("label", p.widgets, p.canvas), createWidget("label", p.widgets, p.canvas));
  const refused = canAddWidget(p, "label");
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.reason, /toutes interfaces confondues/);
});

test("les limites de démonstration du backend restent alignées sur celles du Studio", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../../backend/server.js", import.meta.url), "utf8");
  const limit = (plan: string): number => {
    const m = src.match(new RegExp(`${plan}:\\s*\\{[^}]*maxWidgetsPerProject:\\s*(-?\\d+)`));
    assert.ok(m, `limite introuvable pour le plan ${plan}`);
    return Number(m[1]);
  };
  assert.equal(limit("free"), EDITION_LIMITS.free.maxWidgets);
  assert.equal(limit("starter"), EDITION_LIMITS.starter.maxWidgets);
  assert.equal(limit("pro"), -1);
  assert.equal(limit("premium"), -1);
  assert.equal(EDITION_LIMITS.pro.maxWidgets, Infinity);
  assert.equal(EDITION_LIMITS.premium.maxWidgets, Infinity);
});
