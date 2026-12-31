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

test("éditeur du composant : lit et réécrit seulement ses gestionnaires", async () => {
  const { componentPython, replaceComponentPython } = await import("../src/model/programming-language.ts");
  const code = 'import math\n\n# saluer\n@app.on("click", "a")\ndef f(b):\n    pass\n\n\n@app.on("click", "b")\ndef g(b):\n    pass\n';
  assert.equal(componentPython(code, "a"), '@app.on("click", "a")\ndef f(b):\n    pass');
  const next = replaceComponentPython(code, "a", '@app.on("click", "a")\ndef f(b):\n    print(1)');
  assert.match(next, /import math[\s\S]*print\(1\)[\s\S]*def g/);
  assert.equal(componentPython(next, "b"), '@app.on("click", "b")\ndef g(b):\n    pass');
});
