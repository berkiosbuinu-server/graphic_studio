import test from "node:test";
import assert from "node:assert/strict";
import { parseHostTriple, nodeVersionOk, sidecarName, bridgeFilter, exampleFilter, compilerFilter, librariesFilter, officeAddinFilter, checkResources, RESOURCE_CHECKS } from "../scripts/lib.mjs";

test("triplet hôte", () => {
  assert.equal(parseHostTriple("rustc 1.97.0\nhost: x86_64-pc-windows-msvc\nrelease: 1.97.0\n"), "x86_64-pc-windows-msvc");
  assert.equal(parseHostTriple("rien"), null);
});
test("version de Node", () => {
  assert.equal(nodeVersionOk("v22.18.0"), true);
  assert.equal(nodeVersionOk("22.22.0"), true);
  assert.equal(nodeVersionOk("24.0.1"), true);
  assert.equal(nodeVersionOk("22.17.9"), false);
  assert.equal(nodeVersionOk("20.19.0"), false);
  assert.equal(nodeVersionOk("n/a"), false);
});
test("nom du sidecar", () => {
  assert.equal(sidecarName("x86_64-pc-windows-msvc"), "node-x86_64-pc-windows-msvc.exe");
  assert.equal(sidecarName("aarch64-apple-darwin"), "node-aarch64-apple-darwin");
});
test("filtre du Bridge", () => {
  assert.equal(bridgeFilter(""), true);
  assert.equal(bridgeFilter("server.mjs"), true);
  assert.equal(bridgeFilter("engines/native/index.mjs"), true);
  assert.equal(bridgeFilter("engines/common/player.mjs"), true);
  assert.equal(bridgeFilter("tests/generator.test.mjs"), false);
  assert.equal(bridgeFilter("output/app1/x.exe"), false);
  assert.equal(bridgeFilter("node_modules/a/b.js"), false);
  assert.equal(bridgeFilter("start-bridge.bat"), false);
  assert.equal(bridgeFilter("engines\\x\\tests\\a.mjs"), false);
});
test("filtre des exemples", () => {
  assert.equal(exampleFilter("a.berkios"), true);
  assert.equal(exampleFilter("a.berkios.json"), true);
  assert.equal(exampleFilter("README.md"), false);
});
test("filtre du compilateur", () => {
  assert.equal(compilerFilter("src/index.mjs"), true);
  assert.equal(compilerFilter("package.json"), true);
  assert.equal(compilerFilter("tests/a.mjs"), false);
  assert.equal(compilerFilter("examples/x.bk"), false);
});

test("filtre des bibliothèques natives", () => {
  assert.equal(librariesFilter(""), true);
  assert.equal(librariesFilter("kpartage/src/index.mjs"), true);
  assert.equal(librariesFilter("libraries/uuid.bkl"), true);
  assert.equal(librariesFilter("kpartage/test/a.test.mjs"), false);
  assert.equal(librariesFilter("tests/x.mjs"), false);
  assert.equal(librariesFilter("berkrypt/node_modules/bcryptjs/index.js"), false);
});
test("filtre du complément Excel", () => {
  assert.equal(officeAddinFilter("pane/index.html"), true);
  assert.equal(officeAddinFilter("sync/sync-core.mjs"), true);
  assert.equal(officeAddinFilter("README.md"), false);
  assert.equal(officeAddinFilter("sync/tests/a.mjs"), false);
});
test("contrôle des ressources embarquées", () => {
  const all = new Set(RESOURCE_CHECKS.map((c) => c.path));
  assert.deepEqual(checkResources((p) => all.has(p)), { missing: [], optionalMissing: [] });
  const r = checkResources((p) => p !== "libraries-repo/ftplab/src/index.mjs" && p !== "examples");
  assert.deepEqual(r.missing.map((c) => c.path), ["libraries-repo/ftplab/src/index.mjs"]);
  assert.deepEqual(r.optionalMissing.map((c) => c.path), ["examples"]);
});
