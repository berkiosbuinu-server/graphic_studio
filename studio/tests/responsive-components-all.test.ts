import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placementStyle, resolveRect } from "../src/model/responsive.ts";
import { createWidget } from "../src/model/project.ts";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const generator = readFileSync(new URL("../../bridge/generator.mjs", import.meta.url), "utf8");
const design = { width: 800, height: 600, background: "#ffffff" };
const widget = (over: Record<string, unknown> = {}) => ({ ...createWidget("button", [], { width: 800, height: 600 }), x: 100, y: 50, width: 200, height: 40, ...over });
const block = (query: string) => {
  const start = css.indexOf(query);
  assert.ok(start >= 0, `bloc introuvable : ${query}`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error("bloc non fermé");
};

test("tous les composants sont des conteneurs de requêtes « wc » ; les champs gardent aussi « wf »", () => {
  assert.match(css, /\.widget\s*\{\s*container-type:\s*inline-size;\s*container-name:\s*wc;/);
  assert.match(css, /\.t-input, \.t-panel:has\(\.w-textarea-body\)\s*\{\s*container-type:\s*inline-size;\s*container-name:\s*wf wc;/);
});

test("quatre paliers de largeur de cadre sont définis", () => {
  for (const q of ["@container wc (max-width: 260px)", "@container wc (max-width: 180px)", "@container wc (max-width: 110px)", "@container wc (min-width: 420px)", "@container wc (max-width: 360px)"]) {
    assert.ok(css.includes(q), q);
  }
});

test("les onglets verticaux ne sont plus écrasés par `.t-panel .w-tabs` et se replient sous 360 px", () => {
  assert.match(css, /\.t-panel \.w-tabs\.w-tabs-vertical\s*\{\s*flex-direction:\s*row;/);
  const narrow = block("@container wc (max-width: 360px)");
  assert.match(narrow, /\.w-tabs-vertical \.w-tab-list\s*\{[^}]*flex-direction:\s*row/);
  assert.match(narrow, /overflow-x:\s*auto/);
});

test("boutons radio : passage à la ligne puis colonne unique en cadre compact", () => {
  assert.match(css, /\.radio-group\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(block("@container wc (max-width: 260px)"), /\.radio-group\s*\{[^}]*flex-direction:\s*column/);
});

test("KPI : la valeur suit la largeur du cadre (unités de conteneur, bornée)", () => {
  assert.match(css, /\.w-kpi \.kpi-value\s*\{\s*font-size:\s*clamp\(14px,\s*12cqi,\s*34px\)/);
});

test("graphique : libellés et valeurs disparaissent avant que les barres ne s'écrasent", () => {
  assert.match(block("@container wc (max-width: 180px)"), /\.w-chart \.chart-item small, \.w-chart \.chart-item b\s*\{\s*display:\s*none/);
});

test("bouton minuscule : le texte reste accessible (masqué visuellement, jamais display:none)", () => {
  const tiny = block("@container wc (max-width: 110px)");
  assert.match(tiny, /clip:\s*rect\(0 0 0 0\)/);
  assert.doesNotMatch(tiny, /\.w-text\s*\{[^}]*display:\s*none/);
});

test("tactile : cibles ≥ 40 px sans agrandir le cadre du composant", () => {
  const touch = block("@media (pointer: coarse) {\n  .radio-option");
  assert.match(touch, /min-height:\s*40px/);
});

test("ancrages : aucun débordement horizontal sur une fenêtre plus étroite que le canevas", () => {
  const vp = { width: 390, height: 844 };
  const right = resolveRect(widget({ x: 600, width: 180, anchors: { right: true } }), design, vp);
  assert.ok(right.x >= 0 && right.x + right.width <= vp.width, JSON.stringify(right));
  const stretch = resolveRect(widget({ x: 20, width: 760, anchors: { left: true, right: true } }), design, vp);
  assert.ok(stretch.x + stretch.width <= vp.width, JSON.stringify(stretch));
  const wide = resolveRect(widget({ x: 0, width: 800 }), design, vp);
  assert.deepEqual([wide.x, wide.width], [0, 390]);
});

test("ancrages : fenêtre plus large ou identique, comportement inchangé", () => {
  assert.deepEqual(resolveRect(widget(), design, { width: 800, height: 600 }), { x: 100, y: 50, width: 200, height: 40 });
  assert.equal(resolveRect(widget({ anchors: { left: true, right: true } }), design, { width: 1200, height: 600 }).width, 600);
});

test("disposition flex : un composant à largeur fixe ne dépasse jamais son conteneur", () => {
  const css2 = placementStyle(widget({ width: 500 }), design, { width: 320, height: 600 }, { mode: "flex", direction: "column", align: "start" });
  assert.match(css2, /width:500px;max-width:100%/);
});

test("générateur Flutter : onglets verticaux et dialogue d'édition s'adaptent à la largeur disponible", () => {
  assert.match(generator, /tabsBox\.maxWidth < 360/);
  assert.match(generator, /MediaQuery\.of\(dialogContext\)\.size\.width - 112/);
  assert.doesNotMatch(generator, /content: SizedBox\(width: 440,/);
});
