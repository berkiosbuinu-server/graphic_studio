import test from "node:test";
import assert from "node:assert/strict";
import { adaptLayout, needsAdaptation } from "../src/adaptator/index.ts";

const w = (id: string, x: number, y: number, width: number, height: number, type = "button") => ({ id, type, x, y, width, height });

test("seuls mobile et tablette réorganisent", () => {
  assert.equal(needsAdaptation("mobile", 1000, 390), true);
  assert.equal(needsAdaptation("desktop", 1600, 1440), false);
  assert.equal(needsAdaptation("tablet", 800, 820), false);
});

test("mobile : ni débordement ni chevauchement, enfants dans leur conteneur", () => {
  const items = [w("card", 0, 0, 900, 200, "panel"), w("a", 20, 50, 300, 30, "input"), w("b", 500, 50, 300, 30, "input"), w("ok", 0, 240, 100, 30), w("no", 120, 240, 100, 30)];
  const { rects, height } = adaptLayout(items, 900, 390, 844);
  const r = (id: string) => rects.get(id)!;
  for (const x of rects.values()) assert.ok(x.x >= 0 && x.x + x.width <= 390);
  assert.ok(r("b").y >= r("a").y + r("a").height);
  assert.ok(r("b").y + r("b").height <= r("card").y + r("card").height);
  assert.ok(r("ok").y >= r("card").y + r("card").height);
  assert.equal(r("ok").y, r("no").y);
  assert.equal(r("a").height, 44);
  assert.equal(height, 844);
});

test("le pied de page reste en bas", () => {
  const { rects } = adaptLayout([w("t", 0, 0, 500, 40, "label"), w("f", 0, 560, 900, 30, "panel")], 900, 390, 844, "f");
  assert.deepEqual(rects.get("f"), { x: 0, y: 814, width: 390, height: 30 });
});

test("panneaux : le vertical grandit, l'horizontal garde son défilement", () => {
  const panel = (panelScroll: string) => [{ ...w("p", 0, 0, 900, 100, "panel"), panelScroll }, w("a", 10, 10, 300, 40), w("b", 600, 10, 300, 40)];
  const down = adaptLayout(panel("vertical"), 900, 390, 844).rects;
  assert.ok(down.get("p")!.height > 100 && down.get("b")!.x + down.get("b")!.width <= 390);
  const side = adaptLayout(panel("horizontal"), 900, 390, 844).rects;
  assert.equal(side.get("p")!.height, 100);
  assert.equal(side.get("b")!.x - side.get("p")!.x, 600);
});
