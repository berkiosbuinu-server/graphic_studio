import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fetchCatalog, installFromCatalog, listInstalled, removeInstalled, sanitizeProjectLibraries, sha256, validateLibraryShape } from "../libraries.mjs";
import { generateFlutterProject } from "../generator.mjs";

const fixture = JSON.parse(await readFile(new URL("../../conformance/libraries.json", import.meta.url), "utf8")).library;

async function withRelease(files, run) {
  const server = http.createServer((req, res) => {
    const file = files[req.url];
    if (!file) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": "application/json" }); res.end(file);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await run(base); } finally { server.close(); }
}
const releaseFor = (lib, bytes = JSON.stringify(lib)) => ({
  "/index.json": JSON.stringify({ libraries: [{ id: lib.id, version: lib.version, title: lib.title, sha256: sha256(bytes), url: `${lib.id}-${lib.version}.bkl`, permissions: lib.permissions }] }),
  [`/${lib.id}-${lib.version}.bkl`]: bytes,
});

test("valide la structure d'une bibliothèque et refuse permission ou format inconnus", () => {
  assert.equal(validateLibraryShape(fixture).ok, true);
  assert.equal(validateLibraryShape({ ...fixture, format: "x" }).ok, false);
  assert.ok(validateLibraryShape({ ...fixture, permissions: ["root"] }).errors.some((e) => e.includes("permission inconnue")));
  assert.equal(validateLibraryShape({ ...fixture, commands: [] }).ok, false);
});

test("télécharge le catalogue d'une release, vérifie le SHA-256 et installe", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "berkios-libs-"));
  try {
    await withRelease(releaseFor(fixture), async (base) => {
      const catalog = await fetchCatalog({ url: `${base}/index.json` });
      assert.equal(catalog.libraries[0].url, `${base}/systeme-1.0.0.bkl`);
      const installed = await installFromCatalog("systeme", { catalog, home });
      assert.equal(installed.version, "1.0.0");
      assert.deepEqual((await listInstalled({ home })).map((l) => l.id), ["systeme"]);
      assert.deepEqual(await readdir(path.join(home, "systeme")), ["1.0.0.bkl"]);
      await removeInstalled("systeme", { home });
      assert.deepEqual(await listInstalled({ home }), []);
    });
  } finally { await rm(home, { recursive: true, force: true }); }
});

test("refuse une bibliothèque dont le contenu ne correspond pas à l'empreinte annoncée", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "berkios-libs-"));
  try {
    const files = releaseFor(fixture);
    files["/systeme-1.0.0.bkl"] = JSON.stringify({ ...fixture, title: "Modifiée" });
    await withRelease(files, async (base) => {
      const catalog = await fetchCatalog({ url: `${base}/index.json` });
      await assert.rejects(installFromCatalog("systeme", { catalog, home }), { code: "checksum_mismatch" });
      assert.deepEqual(await listInstalled({ home }), []);
    });
  } finally { await rm(home, { recursive: true, force: true }); }
});

test("refuse une bibliothèque invalide même si l'empreinte est correcte, et les adresses non sécurisées", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "berkios-libs-"));
  try {
    const bad = JSON.stringify({ ...fixture, permissions: ["root"] });
    await withRelease(releaseFor(fixture, bad), async (base) => {
      const catalog = await fetchCatalog({ url: `${base}/index.json` });
      await assert.rejects(installFromCatalog("systeme", { catalog, home }), { code: "invalid_library" });
    });
    await assert.rejects(fetchCatalog({ url: "http://exemple.org/index.json" }), { code: "insecure_url" });
    await assert.rejects(installFromCatalog("inconnue", { catalog: { libraries: [] }, home }), { code: "not_in_catalog" });
  } finally { await rm(home, { recursive: true, force: true }); }
});

test("les bibliothèques du projet sont intégrées à l'application Flutter générée et activées au démarrage", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-libs-gen-"));
  try {
    const project = { schemaVersion: "1.2", mode: "standalone", name: "Avec bibliothèque", targets: ["windows"], widgets: [{ id: "t", type: "label", name: "t", text: "x", x: 0, y: 0, width: 100, height: 40, visible: true }], libraries: [fixture, { id: "mauvaise" }] };
    assert.equal(sanitizeProjectLibraries(project.libraries).length, 1);
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /setActiveLibraries\(root\['libraries'\] as List\? \?\? const \[\]\);/);
    assert.match(main, /berkios-library\/1/);
    assert.doesNotMatch(main, /mauvaise/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("de bout en bout : build de la release du dépôt de bibliothèques, catalogue local, installation", async () => {
  const { execFileSync } = await import("node:child_process");
  const repo = path.resolve(import.meta.dirname, "..", "..", "libraries-repo");
  execFileSync(process.execPath, [path.join(repo, "scripts", "build-release.mjs")], { cwd: repo, stdio: "pipe" });
  const files = {};
  for (const f of await readdir(path.join(repo, "dist"))) files[`/${f}`] = await readFile(path.join(repo, "dist", f));
  const home = await mkdtemp(path.join(os.tmpdir(), "berkios-libs-e2e-"));
  try {
    await withRelease(files, async (base) => {
      const catalog = await fetchCatalog({ url: `${base}/index.json` });
      const ids = catalog.libraries.map((l) => l.id);
      for (const expected of ["datetime", "systeme"]) assert.ok(ids.includes(expected), `catalogue sans « ${expected} »`);
      const lib = await installFromCatalog("systeme", { catalog, home });
      assert.equal(lib.commands.length, 4);
      const dt = await installFromCatalog("datetime", { catalog, home });
      assert.equal(dt.commands.length, 13);
      assert.deepEqual(dt.permissions, ["stockage"]);
      assert.deepEqual((await listInstalled({ home })).map((l) => l.id).sort(), ["datetime", "systeme"]); // seules les bibliothèques installées ci-dessus
    });
  } finally { await rm(home, { recursive: true, force: true }); await rm(path.join(repo, "dist"), { recursive: true, force: true }); }
});
