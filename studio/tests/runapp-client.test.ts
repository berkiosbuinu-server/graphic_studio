import test from "node:test";
import assert from "node:assert/strict";
import { isRunAppProject, applyRunAppChanges, runRuntimeAction } from "../src/runapp.ts";

test("RunApp : seul un projet sans transpilation est un projet RunApp", () => {
  assert.equal(isRunAppProject({ runApp: { execution: { transpileVba: false } } }), true);
  assert.equal(isRunAppProject({ runApp: { execution: { transpileVba: true } } }), false);
  assert.equal(isRunAppProject({}), false);
});

test("RunApp : les cellules modifiées par le runtime sont appliquées au classeur affiché", () => {
  const sheets = [{ name: "Calc", cells: { A1: { type: "n", value: 1 } } }];
  const n = applyRunAppChanges(sheets, [{ sheet: "Calc", cell: "d10", after: 42 }, { sheet: "Absente", cell: "A1", after: 1 }, { sheet: "Calc", cell: "B2", after: "x", formula: "=A1&\"x\"" }]);
  assert.equal(n, 2);
  assert.equal(sheets[0].cells.D10.value, 42);
  assert.equal(sheets[0].cells.B2.value.formula, "=A1&\"x\"");
});

test("RunApp : sans hôte, l’exécution est signalée indisponible (jamais simulée ni traduite)", async () => {
  const r = await runRuntimeAction({ engine: "berkios-excel-runtime", type: "macro", entry: "Mod1.Ecrire" });
  assert.equal(r.status, "unavailable");
});
