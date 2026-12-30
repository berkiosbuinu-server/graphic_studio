import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { assembleProject, interfaceGraph, moduleGraph, slugify, splitProject } from "../src/model/project-folder.ts";
import { addInterface } from "../src/model/interfaces.ts";
import { createStarterProject, parseProject, serializeProject } from "../src/model/project.ts";

test("slugify retire accents et symboles", () => {
  assert.equal(slugify("Écran d'accueil !"), "ecran-d-accueil");
  assert.equal(slugify("???"), "interface");
});

test("aller-retour : projet → dossier → projet identique", () => {
  const p = createStarterProject("standalone");
  addInterface(p, "Écran Client", "modal");
  addInterface(p, "Écran Client", "drawer");
  const files = splitProject(p);
  assert.ok(files["manifest.json"] && files["project.json"]);
  assert.equal(Object.keys(files).filter((f) => f.endsWith(".interface.json")).length, 3);
  assert.ok(files["interfaces/ecran-client.interface.json"] && files["interfaces/ecran-client-2.interface.json"]);
  const back = assembleProject(files);
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
});

test("le code d'une interface devient un fichier .bk séparé", () => {
  const p = createStarterProject("standalone");
  p.interfaces[0].script = { language: "fr", source: "quand chargement\n  afficher 1\n" };
  const files = splitProject(p);
  const bk = Object.keys(files).find((f) => f.endsWith(".bk"))!;
  assert.equal(files[bk], "quand chargement\n  afficher 1\n");
  assert.ok(!files[Object.keys(files).find((f) => f.endsWith(".interface.json"))!].includes("quand chargement"));
  const back = assembleProject(files);
  assert.ok(back.ok && back.project.interfaces[0].script?.source === p.interfaces[0].script.source);
});

test("graphe : dépendances, cibles introuvables, interfaces inaccessibles", () => {
  const p = createStarterProject("standalone");
  const b = addInterface(p, "Détail"); addInterface(p, "Orphelin");
  p.interfaces[0].widgets.push({ ...(p.interfaces[0].widgets[0] ?? ({} as never)), id: "w1", type: "button", name: "go", text: "Go", x: 0, y: 0, width: 80, height: 30, visible: true, locked: false, style: {}, buttonAction: { type: "open-interface", targetInterfaceId: b.id } } as never);
  p.interfaces[0].widgets.push({ id: "w2", type: "button", name: "bad", text: "Bad", x: 0, y: 40, width: 80, height: 30, visible: true, locked: false, style: {}, buttonAction: { type: "open-interface", targetInterfaceId: "inconnu" } } as never);
  const g = interfaceGraph(p);
  assert.equal(moduleGraph, interfaceGraph, "l'ancien nom reste un alias");
  assert.deepEqual(g.edges.map((e) => e.to), [b.id]);
  assert.deepEqual(g.missing.map((e) => e.to), ["inconnu"]);
  assert.equal(g.unreachable.length, 1);
});

test("assemblage : erreurs claires (fichier manquant, JSON cassé, id incohérent)", () => {
  const files = splitProject(createStarterProject("standalone"));
  const mod = Object.keys(files).find((f) => f.endsWith(".interface.json"))!;
  const { [mod]: _removed, ...sans } = files;
  const r1 = assembleProject(sans); assert.ok(!r1.ok && r1.error.includes(mod));
  const r2 = assembleProject({ ...files, [mod]: "{" }); assert.ok(!r2.ok && r2.error.includes("JSON invalide"));
  const r3 = assembleProject({ ...files, [mod]: JSON.stringify({ ...JSON.parse(files[mod]), id: "autre" }) }); assert.ok(!r3.ok && r3.error.includes("identifiant"));
  assert.ok(!assembleProject({ "manifest.json": "{}" }).ok);
});

test("tous les exemples .berkios.json font l'aller-retour sans perte", () => {
  const root = new URL("../../examples/", import.meta.url);
  const found: string[] = [];
  const walk = (dir: URL) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? "/" : ""), dir); if (e.isDirectory()) walk(u); else if (e.name.endsWith(".berkios.json")) found.push(u.pathname); } };
  walk(root);
  assert.ok(found.length > 0);
  for (const path of found) {
    const parsed = parseProject(JSON.parse(readFileSync(decodeURIComponent(path.replace(/^\/([A-Za-z]:)/, "$1")), "utf8")));
    if (!parsed.ok) continue;
    const back = assembleProject(splitProject(parsed.project));
    assert.ok(back.ok, `${path}: ${back.ok ? "" : back.error}`);
    if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(parsed.project)), path);
  }
});

test("format 2.0 (ancien vocabulaire : interfaces dans modules/*.module.json) toujours lisible", () => {
  const p = createStarterProject("standalone");
  addInterface(p, "Détail", "modal");
  const now = splitProject(p);
  const legacy: Record<string, string> = {};
  const manifest = JSON.parse(now["manifest.json"]);
  for (const [path, content] of Object.entries(now)) {
    if (path === "manifest.json") continue;
    legacy[path.replace(/^interfaces\/(.*)\.interface\.json$/, "modules/$1.module.json")] = content;
  }
  const entries = manifest.interfaces.map((e: { file: string }) => ({ ...e, file: e.file.replace(/^interfaces\/(.*)\.interface\.json$/, "modules/$1.module.json") }));
  legacy["manifest.json"] = JSON.stringify({ ...manifest, formatVersion: "2.0", modules: entries, interfaces: undefined, application: undefined });
  const back = assembleProject(legacy);
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
});

test("modules de code et CetteApplication : fichiers .bk séparés, aller-retour, manifeste lisible par le compilateur", async () => {
  const { addAppModule, ensureApplication, setAppModuleSettings } = await import("../src/model/app-modules.ts");
  const { loadProjectModules } = await import("../../compiler/src/project-modules.mjs");
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, dirname } = await import("node:path");
  const p = createStarterProject("standalone");
  const chemins = addAppModule(p, "Gestionnaire chemins");
  const reseau = addAppModule(p, "Connection manager");
  setAppModuleSettings(p, reseau.id, { dependencies: [chemins.id], target: "client", events: {}, tasks: [{ function: "estPret", everyMs: 5000 }] });
  ensureApplication(p);
  const files = splitProject(p);
  assert.ok(files["modules/gestionnaire_chemins.bk"] && files["modules/connection_manager.bk"] && files["CetteApplication.bk"]);
  const manifest = JSON.parse(files["manifest.json"]);
  assert.deepEqual(manifest.modules.map((m: { id: string }) => m.id), ["gestionnaire_chemins", "connection_manager"]);
  assert.equal(manifest.interfaces.length, 1);
  assert.equal(manifest.application.entry, "CetteApplication.bk");
  const back = assembleProject(files);
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
  // Le même dossier est chargé tel quel par le chargeur du compilateur.
  const root = mkdtempSync(join(tmpdir(), "berkios-studio-modules-"));
  try {
    for (const [path, content] of Object.entries(files)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), content); }
    const loaded = loadProjectModules(manifest, join(root, "manifest.json"), { interfaces: [] });
    assert.deepEqual(loaded.coreModules.map((m: { id: string }) => m.id), ["gestionnaire_chemins", "connection_manager"]);
    assert.equal(loaded.application.module, "CetteApplication");
    assert.deepEqual(loaded.coreModules[1].dependencies, ["gestionnaire_chemins"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("un projet sans module ni CetteApplication ne produit aucun fichier de code", () => {
  const files = splitProject(createStarterProject("standalone"));
  assert.ok(!Object.keys(files).some((f) => f.startsWith("modules/") || f === "CetteApplication.bk"));
  assert.deepEqual(JSON.parse(files["manifest.json"]).modules, []);
});
