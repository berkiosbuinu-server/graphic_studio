import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ANCHORS, anchorsOf, canvasLayoutCss, effectiveColumns, effectiveDirection, placementStyle, resolveRect, viewportFor,
} from "../src/model/responsive.ts";
import { addInterface, switchInterface } from "../src/model/interfaces.ts";
import { createStarterProject, createWidget, parseProject, serializeProject, syncActiveInterface } from "../src/model/project.ts";

const design = { width: 800, height: 600, background: "#ffffff" };
const widget = (over: Record<string, unknown> = {}) => ({ ...createWidget("button", [], { width: 800, height: 600 }), x: 100, y: 50, width: 200, height: 40, ...over });

test("ancrages par défaut : haut + gauche, rien ne bouge", () => {
  const w = widget();
  assert.deepEqual(anchorsOf(w), DEFAULT_ANCHORS);
  assert.deepEqual(resolveRect(w, design, { width: 390, height: 844 }), { x: 100, y: 50, width: 200, height: 40 });
});

test("gauche + droite étire le composant, droite seule le déplace, aucun le centre", () => {
  const vp = { width: 1000, height: 600 };
  assert.equal(resolveRect(widget({ anchors: { left: true, right: true } }), design, vp).width, 400);
  assert.equal(resolveRect(widget({ anchors: { right: true } }), design, vp).x, 300);
  assert.equal(resolveRect(widget({ anchors: {} }), design, vp).x, 200);
});

test("haut + bas étire verticalement ; bas seul suit le bord bas", () => {
  const vp = { width: 800, height: 900 };
  assert.equal(resolveRect(widget({ anchors: { top: true, bottom: true, left: true } }), design, vp).height, 340);
  assert.equal(resolveRect(widget({ anchors: { bottom: true, left: true } }), design, vp).y, 350);
});

test("fenêtre plus étroite : largeur minimale respectée et pas de position négative", () => {
  const r = resolveRect(widget({ x: 10, width: 60, anchors: { left: true, right: true } }), design, { width: 300, height: 600 });
  assert.equal(r.width, 16);
  assert.ok(resolveRect(widget({ anchors: { right: true } }), design, { width: 100, height: 600 }).x >= 0);
});

test("appareils simulés : « design » garde le canevas", () => {
  assert.deepEqual(viewportFor("design", design), { width: 800, height: 600 });
  assert.deepEqual(viewportFor("mobile", design), { width: 390, height: 844 });
});

test("points de rupture : ligne → colonne et grille → 1 / 2 colonnes", () => {
  const layout = { mode: "flex" as const, direction: "row" as const, columns: 4 };
  assert.equal(effectiveDirection(layout, 1200), "row");
  assert.equal(effectiveDirection(layout, 500), "column");
  assert.equal(effectiveColumns(layout, 1200), 4);
  assert.equal(effectiveColumns(layout, 700), 2);
  assert.equal(effectiveColumns(layout, 400), 1);
  assert.equal(effectiveColumns({ mode: "grid", columns: 3, breakpoints: { mobile: 300, tablet: 500 } }, 400), 2);
});

test("CSS de disposition : absolu vide, flex et grille renseignés", () => {
  assert.equal(canvasLayoutCss({ mode: "absolute" }, [], 800), "");
  assert.match(canvasLayoutCss({ mode: "flex", direction: "row", gap: 8 }, [], 1000), /flex-direction:row;flex-wrap:wrap;gap:8px/);
  assert.match(canvasLayoutCss({ mode: "flex", direction: "row" }, [], 400), /flex-direction:column/);
  assert.match(canvasLayoutCss({ mode: "grid", columns: 3 }, [widget({ height: 90 })], 1200), /repeat\(3,minmax\(0,1fr\)\);grid-auto-rows:90px/);
});

test("placementStyle : flex avec poids, colonne étirée, grille et absolu", () => {
  const vp = { width: 1000, height: 600 };
  assert.match(placementStyle(widget({ layout: { grow: 2 } }), design, vp, { mode: "flex", direction: "row" }), /flex:2 1 0/);
  assert.doesNotMatch(placementStyle(widget(), design, vp, { mode: "flex" }), /width:/);
  assert.match(placementStyle(widget(), design, vp, { mode: "grid" }), /width:auto/);
  assert.match(placementStyle(widget({ anchors: { left: true, right: true } }), design, vp, { mode: "absolute" }), /width:400px/);
});

test("les ancrages survivent à l'export / import du projet et sont validés", () => {
  const p = createStarterProject();
  p.widgets[0].anchors = { left: true, right: true, top: true };
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (back.ok) {
    assert.deepEqual(back.project.widgets[0].anchors, { left: true, right: true, top: true, bottom: false });
  }
});

test("la disposition d'une interface est conservée quand on change d'interface", () => {
  const p = createStarterProject();
  const first = p.activeInterfaceId;
  p.layout = { mode: "flex", direction: "row", gap: 20 };
  syncActiveInterface(p);
  const other = addInterface(p, "Autre");
  switchInterface(p, other.id);
  assert.equal(p.layout.mode, "flex"); // la nouvelle interface reprend la disposition courante
  p.layout = { mode: "grid", columns: 3 };
  switchInterface(p, first);
  assert.deepEqual(p.layout, { mode: "flex", direction: "row", gap: 20 });
  switchInterface(p, other.id);
  assert.equal(p.layout.mode, "grid");
});
