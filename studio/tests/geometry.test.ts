import test from "node:test";
import assert from "node:assert/strict";
import { clamp, snap, moveRect, resizeRect, MIN_SIZE } from "../src/model/geometry.ts";

const bounds = { width: 1000, height: 600 };
const r = { x: 100, y: 100, width: 200, height: 80 };

test("snap aligne sur la grille ou arrondit", () => {
  assert.equal(snap(13, 8), 16);
  assert.equal(snap(11, 8), 8);
  assert.equal(snap(12.6, 1), 13);
});

test("clamp gère un maximum inférieur au minimum", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(50, 0, 10), 10);
  assert.equal(clamp(5, 10, 0), 10);
});

test("moveRect déplace et conserve la taille", () => {
  assert.deepEqual(moveRect(r, 50, 30, bounds, 1), { x: 150, y: 130, width: 200, height: 80 });
});

test("moveRect garde le composant dans le canevas", () => {
  assert.deepEqual(moveRect(r, -500, -500, bounds, 1), { x: 0, y: 0, width: 200, height: 80 });
  assert.deepEqual(moveRect(r, 5000, 5000, bounds, 1), { x: 800, y: 520, width: 200, height: 80 });
});

test("moveRect applique la grille", () => {
  assert.deepEqual(moveRect(r, 13, 13, bounds, 8), { x: 112, y: 112, width: 200, height: 80 });
});

test("resizeRect depuis se / nw / e / n", () => {
  assert.deepEqual(resizeRect(r, "se", 40, 20, bounds, 1), { x: 100, y: 100, width: 240, height: 100 });
  assert.deepEqual(resizeRect(r, "nw", -20, -10, bounds, 1), { x: 80, y: 90, width: 220, height: 90 });
  assert.deepEqual(resizeRect(r, "e", 60, 999, bounds, 1), { x: 100, y: 100, width: 260, height: 80 });
  assert.deepEqual(resizeRect(r, "n", 999, 10, bounds, 1), { x: 100, y: 110, width: 200, height: 70 });
});

test("resizeRect respecte la taille minimale", () => {
  const a = resizeRect(r, "se", -999, -999, bounds, 1);
  assert.equal(a.width, MIN_SIZE);
  assert.equal(a.height, MIN_SIZE);
  const b = resizeRect(r, "nw", 999, 999, bounds, 1);
  assert.equal(b.width, MIN_SIZE);
  assert.equal(b.x + b.width, 300); // le bord opposé ne bouge pas
  assert.equal(b.y + b.height, 180);
});

test("resizeRect ne dépasse pas le canevas", () => {
  const a = resizeRect(r, "se", 5000, 5000, bounds, 1);
  assert.equal(a.x + a.width, 1000);
  assert.equal(a.y + a.height, 600);
  const b = resizeRect(r, "nw", -5000, -5000, bounds, 1);
  assert.equal(b.x, 0);
  assert.equal(b.y, 0);
});
