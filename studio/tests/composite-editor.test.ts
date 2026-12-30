import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("la bibliothèque expose un éditeur visuel pour chaque composant réutilisable", () => {
  assert.match(source, /data-reusable-component="edit"/);
  assert.match(source, /Éditeur visuel/);
});

test("l'éditeur visuel permet de modifier les champs de base et les positions", () => {
  for (const field of ["name", "text", "icon", "x", "y", "color", "background"]) {
    assert.ok(source.includes(`data-field=\\"${field}\\"`) || source.includes(`data-field="${field}"`), `champ ${field} attendu`);
  }
  assert.match(source, /validColor/);
  assert.match(source, /Enregistrer et synchroniser/);
});

test("l'éditeur conserve les propriétés exposées et synchronise les éléments liés", () => {
  assert.match(source, /entry\.template = JSON\.parse\(JSON\.stringify\(children\[0\]\)\)/);
  assert.match(source, /target\.reusableComponentId !== entry\.id/);
  assert.match(source, /for \(const iface of project\.interfaces\) sync\(iface\.widgets\)/);
  assert.match(source, /sync\(project\.widgets\)/);
});

test("l'éditeur composite permet de redimensionner les éléments sur le canevas", () => {
  assert.match(source, /data-resize-handle/);
  assert.match(source, /mode: "move" \| "resize"/);
  assert.match(source, /child\.width = Math\.max\(24/);
  assert.match(source, /child\.height = Math\.max\(20/);
  assert.match(source, /data-field="width"/);
  assert.match(source, /data-field="height"/);
});

test("l'éditeur composite expose duplication, suppression et commandes de plans", () => {
  assert.match(source, /data-stage-duplicate/);
  assert.match(source, /data-stage-delete/);
  assert.match(source, /data-stage-order="front"/);
  assert.match(source, /data-stage-order="back"/);
  assert.match(source, /Un composant doit conserver au moins un élément/);
  assert.match(source, /Un composant composite est limité à 100 éléments/);
});

test("les propriétés exposées et les instances liées gardent leurs index après réorganisation", () => {
  assert.match(source, /const originalChildIds = children\.map\(\(child\) => child\.id\)/);
  assert.match(source, /const newIndexById = new Map\(children\.map\(\(child, index\) => \[child\.id, index\]\)\)/);
  assert.match(source, /target\.reusableComponentChildIndex = newIndex/);
  assert.match(source, /property\.childIndex = newIndex/);
});
