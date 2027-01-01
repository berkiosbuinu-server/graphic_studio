import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, createWidget, parseProject } from "../src/model/project.ts";
import { createBerkiosPackage, readBerkiosPackage } from "../src/model/project-package.ts";

test("un paquet .berkios préserve le projet et ses cibles avec checksum", async () => {
  const project = createEmptyProject("standalone");
  project.name = "Catalogue autonome";
  project.targets = ["windows", "macos", "linux", "android", "ios"];
  project.widgets.push(createWidget("button", [], project.canvas));
  const serialized = await createBerkiosPackage(project);
  const result = await readBerkiosPackage(JSON.parse(serialized));
  assert.equal(result.ok, true);
  if (result.ok) {
    const parsed = parseProject(result.project);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.project.name, "Catalogue autonome");
      assert.deepEqual(parsed.project.targets, project.targets);
      assert.equal(parsed.project.widgets.length, 1);
    }
  }
});

test("le paquet .berkios détecte une altération accidentelle du contenu", async () => {
  const project = createEmptyProject("excel");
  const envelope = JSON.parse(await createBerkiosPackage(project));
  envelope.project.name = "Altéré";
  const result = await readBerkiosPackage(envelope);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /Intégrité/);
});

test("le paquet refuse les enveloppes d’un format inconnu", async () => {
  const result = await readBerkiosPackage({ format: "AUTRE", project: {} });
  assert.equal(result.ok, false);
});

test("l’exemple empaqueté dashboard-commercial.berkios est lisible et vérifié", async () => {
  const { readFile } = await import("node:fs/promises");
  const raw = JSON.parse(await readFile(new URL("../../examples/visuel/1.2/dashboard-commercial.berkios", import.meta.url), "utf8"));
  const result = await readBerkiosPackage(raw);
  assert.equal(result.ok, true);
  if (result.ok) {
    const parsed = parseProject(result.project);
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.project.name, "Dashboard commercial");
  }
});

test("le paquet .berkios 1.1 embarque les ressources d’icônes et protège leur intégrité", async () => {
  const project = createEmptyProject("standalone");
  const resources = {
    schemaVersion: 1 as const,
    iconLibraries: [{
      id: "demo-icons", name: "Icônes de démonstration", version: "1.0.0", license: "MIT",
      assets: [{ path: "icons/home.svg", mimeType: "image/svg+xml", base64: "PHN2Zy8+" }],
    }],
  };
  const envelope = JSON.parse(await createBerkiosPackage(project, resources));
  assert.equal(envelope.packageVersion, "1.1");
  assert.equal(envelope.resources.iconLibraries[0].assets[0].base64, "PHN2Zy8+");
  assert.equal((await readBerkiosPackage(envelope)).ok, true);
  envelope.resources.iconLibraries[0].assets[0].base64 = "YWx0ZXJl";
  const altered = await readBerkiosPackage(envelope);
  assert.equal(altered.ok, false);
  if (!altered.ok) assert.match(altered.error, /Intégrité/);
});
