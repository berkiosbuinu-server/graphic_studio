import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildPythonInstaller } from "../python-installer.mjs";

test("emballe l'application Python avec BERKIOS SETUP", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bk-inst-"));
  const appDir = path.join(root, "windows");
  try {
    const project = { name: "Été", appVersion: "2.1.0", author: "BERKIOS" };
    const absent = await buildPythonInstaller({ project, appDir });
    assert.equal(absent.status, "failed");

    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.join(root, "System32"), { recursive: true });
    await mkdir(appDir);
    await writeFile(path.join(appDir, "berkios_app.exe"), "MZ");
    for (const dll of ["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"]) await writeFile(path.join(root, "System32", dll), dll);
    let call;
    const result = await buildPythonInstaller({ project, appDir, env: { SystemRoot: root },
      deps: { buildWindowsInstaller: async (options) => { call = options; return { status: "succeeded", message: "ok" }; } } });
    assert.equal(result.message, "ok");
    assert.equal(call.executableName, "berkios_app.exe");
    assert.equal(call.sourceDir, appDir);
    assert.equal(call.outputDir, path.join(root, "installateur"));
    assert.equal(call.version, "2.1.0");
    assert.equal(await readFile(path.join(appDir, "vcruntime140.dll"), "utf8"), "vcruntime140.dll");
  } finally { await rm(root, { recursive: true, force: true }); }
});
