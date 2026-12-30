import { test } from "node:test";
import assert from "node:assert/strict";
import { pythonToScript } from "../src/model/programming-language.ts";
import { parseComponentScript } from "../src/model/component-script.ts";
import { setProgramming } from "../src/model/programming-language.ts";

test("Python uniquement : on_click devient un événement exécutable", () => {
  setProgramming("python");
  const parsed = parseComponentScript("import math\n\ndef on_click():\n    x = math.pi\n    print(x)\n");
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.handlers.click?.[0].command, "python");
  assert.ok(pythonToScript("quand clic:\n    message \"a\"").errors.length);
  setProgramming("both");
});

test("BERKIOS uniquement : Python refusé", () => {
  setProgramming("berkios");
  assert.match(parseComponentScript("quand clic:\n    import os").diagnostics[0].message, /BERKIOS uniquement/);
  setProgramming("both");
});

test("pyCode : le gestionnaire est détecté et le script est valide dans les deux modes", async () => {
  const { hasPyHandler, pyCodeScript } = await import("../src/model/programming-language.ts");
  const code = '@app.on("click", "bouton")\ndef clic(b):\n\n    b.text = "ok"\n';
  assert.ok(hasPyHandler(code, "click", "bouton"));
  assert.equal(hasPyHandler(code, "click", "autre"), false);
  for (const mode of ["both", "python"] as const) {
    setProgramming(mode);
    const parsed = parseComponentScript(pyCodeScript(code, "click", "bouton", { bouton: "A" }, mode));
    assert.deepEqual(parsed.diagnostics, [], mode);
    assert.equal(parsed.handlers.click?.[0].command, "python");
  }
  setProgramming("both");
});
