import test from "node:test";
import assert from "node:assert/strict";
import { History } from "../src/model/history.ts";

test("annuler / rétablir", () => {
  const h = new History({ n: 0 });
  assert.equal(h.canUndo, false);
  h.commit({ n: 1 });
  h.commit({ n: 2 });
  assert.deepEqual(h.undo(), { n: 1 });
  assert.deepEqual(h.undo(), { n: 0 });
  assert.equal(h.undo(), null);
  assert.deepEqual(h.redo(), { n: 1 });
  assert.equal(h.canRedo, true);
});

test("un nouvel état vide la pile de rétablissement ; un état identique est ignoré", () => {
  const h = new History({ n: 0 });
  h.commit({ n: 1 });
  h.undo();
  assert.equal(h.commit({ n: 0 }), false);
  assert.equal(h.commit({ n: 5 }), true);
  assert.equal(h.canRedo, false);
});

test("merge remplace l'état courant sans créer d'étape", () => {
  const h = new History({ x: 0 });
  h.commit({ x: 1 });
  h.commit({ x: 2 }, true);
  h.commit({ x: 3 }, true);
  assert.deepEqual(h.undo(), { x: 0 });
  assert.equal(h.canUndo, false);
});

test("la limite d'historique est respectée", () => {
  const h = new History({ n: 0 }, 3);
  for (let i = 1; i <= 10; i++) h.commit({ n: i });
  let steps = 0;
  while (h.undo()) steps++;
  assert.equal(steps, 3);
});

test("reset repart de zéro", () => {
  const h = new History({ n: 0 });
  h.commit({ n: 1 });
  h.reset({ n: 9 });
  assert.equal(h.canUndo, false);
  assert.equal(h.canRedo, false);
});
