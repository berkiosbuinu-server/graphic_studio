import test from "node:test";
import assert from "node:assert/strict";
import { extractPythonSources } from "../python-build.mjs";

test("extrait le code Python brut d'un composant BERKIOS sans inclure les commandes du composant", () => {
  const result = extractPythonSources([{
    name:"ImageEditor.bk",
    language:"berkios",
    code:`quand clic :
    python :
        from PIL import Image
        image = Image.open("photo.jpg")
        image.convert("L").save("gris.jpg")
    message "Terminé"
`
  }]);
  assert.equal(result.length, 1);
  assert.match(result[0].code, /from PIL import Image/);
  assert.match(result[0].code, /save\("gris.jpg"\)/);
  assert.doesNotMatch(result[0].code, /message "Terminé"/);
});

test("accepte les fichiers Python autonomes", () => {
  const result = extractPythonSources([{ name:"worker.py", language:"python", code:`import numpy as np
print(np.arange(3))` }]);
  assert.equal(result.length, 1);
  assert.match(result[0].code, /numpy/);
});

test("ignore un bloc Python vide", () => {
  const result = extractPythonSources([{ name:"empty.bk", code:`python :
message "x"` }]);
  assert.equal(result.length, 0);
});


test("le plan Python autorise les runtimes desktop Windows, Linux et macOS", async () => {
  const { createPythonBuildPlan } = await import("../python-build.mjs");
  for (const target of ["windows", "linux", "macos"]) {
    const plan = await createPythonBuildPlan({
      target,
      projectId:"desktop-matrix",
      sources:[{ name:"main.py", language:"python", code:"import json\nprint(json.dumps({'ok': True}))" }],
    });
    assert.equal(plan.supported, true, `cible ${target} devrait être prise en charge`);
    assert.equal(plan.target, target);
  }
});

test("les runtimes Android et Web ne sont pas déclarés compatibles par le builder PyInstaller desktop", async () => {
  const { createPythonBuildPlan } = await import("../python-build.mjs");
  for (const target of ["android", "web", "ios"]) {
    const plan = await createPythonBuildPlan({
      target,
      projectId:"non-desktop",
      sources:[{ name:"main.py", language:"python", code:"print('hello')" }],
    });
    assert.equal(plan.supported, false);
    assert.ok(plan.warnings.length > 0);
  }
});
