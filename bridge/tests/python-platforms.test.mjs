import test from "node:test";
import assert from "node:assert/strict";
import { createPythonPlatformPlan } from "../python-platforms.mjs";

test("Android plan selects Chaquopy and reports native validation", async () => {
  const plan = await createPythonPlatformPlan({
    target: "android",
    sources: [{ name: "main.py", language: "python", code: "import numpy as np\nprint(np.arange(3))" }]
  });
  assert.equal(plan.target, "android");
  assert.equal(plan.runtime.name, "Chaquopy");
  assert.equal(plan.runtime.version, "17.2.0");
  assert.equal(plan.requiresNativeBuildValidation, true);
  assert.equal(plan.runtime.minAndroidApi, 24);
  assert.ok(plan.packages.includes("numpy"));
  assert.equal(plan.schemaVersion, "1.4");
  assert.equal(plan.supported, true);
});

test("Web plan rejects unsupported native/system imports", async () => {
  const plan = await createPythonPlatformPlan({
    target: "web",
    sources: [{ name: "main.py", language: "python", code: "import subprocess\nimport numpy" }]
  });
  assert.equal(plan.runtime.name, "Pyodide");
  assert.equal(plan.runtime.version, "314.0.8");
  assert.equal(plan.requiresBrowserFileAdapter, true);
  assert.equal(plan.supported, false);
  assert.ok(plan.blockedImports.includes("subprocess"));
});

test("platform planner rejects unrelated targets", async () => {
  await assert.rejects(
    () => createPythonPlatformPlan({ target: "ios", sources: [] }),
    error => error.code === "invalid_python_platform"
  );
});
