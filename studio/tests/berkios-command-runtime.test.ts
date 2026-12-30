import test from "node:test";
import assert from "node:assert/strict";
import { executeBerkiosStudioCommand } from "../src/berkios-command-runtime.mjs";

test("native data commands use the Studio persistence adapter", async () => {
  const rows = [];
  const context = {
    modelId: "clients",
    records: async () => rows,
    create: async (_id, values) => { const row = { id: String(rows.length + 1), values }; rows.push(row); return row; },
    update: async (_id, id, values) => { const row = rows.find((r) => r.id === id); Object.assign(row.values, values); },
    remove: async (_id, id) => { const i = rows.findIndex((r) => r.id === id); if (i >= 0) rows.splice(i, 1); },
  };
  await executeBerkiosStudioCommand("donnees-ajouter", [{ nom: "Ada", age: 36 }], context);
  assert.equal(await executeBerkiosStudioCommand("donnees-compter", [], context), 1);
  assert.equal((await executeBerkiosStudioCommand("donnees-rechercher", ["ada"], context)).length, 1);
  await executeBerkiosStudioCommand("donnees-modifier", ["1", { age: 37 }], context);
  assert.equal(rows[0].values.age, 37);
  await executeBerkiosStudioCommand("donnees-supprimer", ["1"], context);
  assert.equal(await executeBerkiosStudioCommand("donnees-est-vide", [], context), true);
});

test("interface commands call the Studio navigation host", async () => {
  const calls = [];
  await executeBerkiosStudioCommand("interface-naviguer", ["page-clients"], { navigate: (...args) => calls.push(args) });
  assert.deepEqual(calls, [["navigate", "page-clients"]]);
});
