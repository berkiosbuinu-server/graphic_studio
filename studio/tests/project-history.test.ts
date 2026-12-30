import test from "node:test";
import assert from "node:assert/strict";
import { History } from "../src/model/history.ts";
import { projectHistoryCodec } from "../src/model/project-history.ts";
import { addInterface, deleteInterface } from "../src/model/interfaces.ts";
import { createStarterProject } from "../src/model/project.ts";

function big(n = 120, w = 30) {
  const p = createStarterProject("standalone") as any;
  const base = p.interfaces[0].widgets[0];
  for (let i = 1; i < n; i++) { const f = addInterface(p, `Écran ${i}`); for (let k = 0; k < w; k++) f.widgets.push({ ...structuredClone(base), id: `w${i}_${k}`, x: k }); }
  return p;
}

test("l'historique par morceaux restitue exactement le même JSON qu'avant (ordre des clés compris)", () => {
  const p = big(6, 4);
  const h = new History<any>(p, 100, projectHistoryCodec);
  const before = JSON.stringify(p);
  p.interfaces[2].widgets[0].x = 999; h.commit(p);
  p.name = "Autre"; h.commit(p);
  assert.equal(JSON.stringify(h.undo()), JSON.stringify({ ...JSON.parse(before), interfaces: JSON.parse(before).interfaces.map((i: any, k: number) => k === 2 ? { ...i, widgets: i.widgets.map((w: any, j: number) => j === 0 ? { ...w, x: 999 } : w) } : i) }));
  assert.equal(JSON.stringify(h.undo()), before);
  assert.equal(h.undo(), null);
  assert.equal(h.redo().interfaces[2].widgets[0].x, 999);
});

test("comportement identique au mode simple : état identique ignoré, nouvel état vide le rétablissement, merge sans étape", () => {
  const p = big(3, 2);
  const h = new History<any>(p, 100, projectHistoryCodec);
  assert.equal(h.commit(p), false);
  p.interfaces[1].name = "X"; assert.equal(h.commit(p), true);
  h.undo(); assert.equal(h.canRedo, true);
  p.interfaces[1].name = "Y"; h.commit(p); assert.equal(h.canRedo, false);
  p.interfaces[1].name = "Z"; h.commit(p, true); p.interfaces[1].name = "W"; h.commit(p, true);
  assert.equal(h.undo().interfaces[1].name, "Écran 1"); // Z et W ont fusionné dans l'étape Y
});

test("seul l'en-tête est ré-encodé pour intégrer la date (commit headOnly)", () => {
  const p = big(4, 3);
  const h = new History<any>(p, 100, projectHistoryCodec);
  p.interfaces[1].widgets[0].x = 5; h.commit(p);
  p.updatedAt = "2030-01-01T00:00:00.000Z";
  assert.equal(h.commit(p, true, true), true);
  assert.equal(h.undo().updatedAt === "2030-01-01T00:00:00.000Z", false);
  assert.equal(h.redo().updatedAt, "2030-01-01T00:00:00.000Z");
});

test("supprimer une interface en milieu de liste : annuler la restitue", () => {
  const p = big(8, 3);
  const ids = p.interfaces.map((i: any) => i.id);
  const h = new History<any>(p, 100, projectHistoryCodec);
  deleteInterface(p, ids[3]); h.commit(p);
  assert.equal(p.interfaces.length, 7);
  assert.deepEqual(h.undo().interfaces.map((i: any) => i.id), ids);
});

test("mémoire : 100 modifications d'un projet de 120 interfaces coûtent des Ko, pas des centaines de Mo", () => {
  const p = big();
  const full = JSON.stringify(p).length;
  const h = new History<any>(p, 100, projectHistoryCodec);
  const gc = (globalThis as any).gc as (() => void) | undefined;
  gc?.(); const m0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < 100; i++) { p.interfaces[0].widgets[0].x = 1000 + i; p.updatedAt = String(i); h.commit(p); }
  gc?.(); const used = process.memoryUsage().heapUsed - m0;
  const naive = full * 100;
  if (gc) assert.ok(used < naive / 10, `${(used / 1048576).toFixed(1)} Mo utilisés, un historique naïf en prendrait ${(naive / 1048576).toFixed(0)}`);
  assert.equal(h.canUndo, true);
});

test("interface très lourde (3000 composants) : une modification ne recopie qu'un paquet de composants", () => {
  const p = createStarterProject("standalone") as any;
  const base = p.widgets[0];
  p.widgets = Array.from({ length: 3000 }, (_, k) => ({ ...structuredClone(base), id: `w${k}`, x: k }));
  p.interfaces[0].widgets = p.widgets;
  const full = JSON.stringify(p).length;
  const h = new History<any>(p, 100, projectHistoryCodec);
  const gc = (globalThis as any).gc as (() => void) | undefined;
  gc?.(); const m0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < 60; i++) { p.widgets[1500].x = 5000 + i; h.commit(p); }
  gc?.(); const used = process.memoryUsage().heapUsed - m0;
  if (gc) assert.ok(used < full * 60 / 10, `${(used / 1048576).toFixed(1)} Mo pour 60 étapes (naïf : ${(full * 60 / 1048576).toFixed(0)} Mo)`);
  assert.equal(h.undo().widgets[1500].x, 5000 + 58);
  assert.equal(h.undo().widgets.length, 3000);
});

test("décode un canevas dont le nombre de composants change (ajout / suppression)", () => {
  const p = big(3, 70);
  const h = new History<any>(p, 100, projectHistoryCodec);
  const n0 = p.widgets.length;
  p.widgets.push({ ...structuredClone(p.widgets[0]), id: "nouveau" }); h.commit(p);
  p.widgets.splice(0, 5); h.commit(p);
  assert.equal(h.undo().widgets.length, n0 + 1);
  assert.equal(h.undo().widgets.length, n0);
  assert.equal(h.redo().widgets.length, n0 + 1);
});

test("l'interface active qui partage le tableau du canevas : une étape ne coûte qu'un paquet, et le partage est rétabli", () => {
  const p = createStarterProject("standalone") as any;
  const base = p.widgets[0];
  p.widgets = Array.from({ length: 3000 }, (_, k) => ({ ...structuredClone(base), id: `w${k}`, x: k }));
  p.interfaces[0].widgets = p.widgets; // état réel de l'application : même tableau
  const full = JSON.stringify(p).length;
  const h = new History<any>(p, 100, projectHistoryCodec);
  const gc = (globalThis as any).gc as (() => void) | undefined;
  gc?.(); const m0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < 60; i++) { p.widgets[1500].x = 5000 + i; h.commit(p); }
  gc?.(); const used = process.memoryUsage().heapUsed - m0;
  if (gc) assert.ok(used < full * 60 / 20, `${(used / 1048576).toFixed(1)} Mo pour 60 étapes (naïf : ${(full * 60 / 1048576).toFixed(0)} Mo)`);
  const back = h.undo();
  assert.equal(back.interfaces[0].widgets, back.widgets);          // partage rétabli
  assert.equal(back.widgets[1500].x, 5000 + 58);
});
