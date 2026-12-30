import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import { startAppBuild, appBuildStatus } from "../python-app.mjs";

test("refuse un projet non Python et rapporte un interpréteur introuvable", async () => {
  await assert.rejects(startAppBuild({ project: { programming: "both", interfaces: [] }, outputRoot: os.tmpdir() }));
  process.env.BERKIOS_PYTHON = "python-absent-berkios";
  const { jobId } = await startAppBuild({ project: { programming: "python", name: "Été", interfaces: [] }, outputRoot: os.tmpdir() });
  while (appBuildStatus(jobId).state === "running") await new Promise((r) => setTimeout(r, 50));
  assert.equal(appBuildStatus(jobId).state, "failed");
  assert.match(appBuildStatus(jobId).log, /Python introuvable/);
  delete process.env.BERKIOS_PYTHON;
});
