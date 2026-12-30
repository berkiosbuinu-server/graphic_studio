import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createZip, createZipCompressed, readZip, ZIP_MAX_ENTRIES } from "../src/model/zip.ts";
import { assembleProject, splitProject } from "../src/model/project-folder.ts";
import { diffByPrints, diffFolder, externalChanges, fingerprint, fingerprintFiles, hasExternalChanges, saveConflicts, isManagedPath, isReadablePath, normalizeProjectFiles, projectFolderName, workspaceStats } from "../src/model/project-workspace.ts";
import { applyFolderDiff, findProjectRoot, readDirectoryFiles, readDirectoryWithStamps, recallFolder, rememberFolder, statDirectory, resolveSaveTarget, writeProjectFolder, type DirHandle, type FileEntryHandle } from "../src/project-disk.ts";
import { addInterface } from "../src/model/interfaces.ts";
import { addAppModule, ensureApplication, setAppModuleSource } from "../src/model/app-modules.ts";
import { createStarterProject, serializeProject } from "../src/model/project.ts";

function bigProject(interfaces = 300, modules = 40) {
  const p = createStarterProject("standalone") as any;
  for (let i = 0; i < interfaces; i++) addInterface(p, `Écran ${i}`);
  for (let i = 0; i < modules; i++) { const m = addAppModule(p, `Module ${i}`); if (m) setAppModuleSource(p, m.id, `publique fonction f${i}()\n  retourner ${i}\nfin\n`); }
  ensureApplication(p);
  return p;
}

// ── Disque simulé en mémoire (même contrat que la File System Access API) ──
class MemDir implements DirHandle {
  kind = "directory" as const;
  dirs = new Map<string, MemDir>(); files = new Map<string, string>(); mtimes = new Map<string, number>(); writes = 0; clock = 1000;
  name: string;
  constructor(name: string) { this.name = name; }
  async *values(): AsyncIterable<DirHandle | FileEntryHandle> {
    for (const d of this.dirs.values()) yield d;
    for (const [name] of this.files) yield this.fileHandle(name);
  }
  private fileHandle(name: string): FileEntryHandle {
    const dir = this;
    return { kind: "file", name,
      async getFile() { const text = dir.files.get(name)!; return { size: text.length, lastModified: dir.mtimes.get(name) ?? 1, text: async () => text } as unknown as File; },
      async createWritable() { let buf = ""; return { async write(d: string) { buf += d; }, async close() { dir.files.set(name, buf); dir.mtimes.set(name, ++dir.clock); dir.writes++; } }; } };
  }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    let d = this.dirs.get(name);
    if (!d) { if (!o?.create) throw new DOMException("absent", "NotFoundError"); d = new MemDir(name); this.dirs.set(name, d); }
    return d;
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    if (!this.files.has(name)) { if (!o?.create) throw new DOMException("absent", "NotFoundError"); this.files.set(name, ""); }
    return this.fileHandle(name);
  }
  async removeEntry(name: string) {
    if (this.files.delete(name)) return;
    const d = this.dirs.get(name);
    if (!d) throw new DOMException("absent", "NotFoundError");
    if (d.files.size || d.dirs.size) throw new DOMException("non vide", "InvalidModificationError");
    this.dirs.delete(name);
  }
  flat(prefix = ""): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [n, t] of this.files) out[prefix + n] = t;
    for (const [n, d] of this.dirs) Object.assign(out, d.flat(`${prefix}${n}/`));
    return out;
  }
}

test("normalizeProjectFiles retire le dossier racine d'un .zip fait à la main et le bruit", () => {
  const { files, root, skipped } = normalizeProjectFiles({
    "mon-projet/manifest.json": "{}", "mon-projet/project.json": "{}", "mon-projet/interfaces/a.interface.json": "{}",
    "mon-projet/.git/config": "x", "mon-projet/logo.png": "bin", "__MACOSX/mon-projet/._manifest.json": "x", "mon-projet\\modules\\m.bk": "code",
  });
  assert.equal(root, "mon-projet/");
  assert.deepEqual(Object.keys(files).sort(), ["interfaces/a.interface.json", "manifest.json", "modules/m.bk", "project.json"]);
  assert.ok(skipped >= 3);
});

test("normalizeProjectFiles : erreurs claires", () => {
  assert.throws(() => normalizeProjectFiles({ "readme.md": "x" }), /manifest\.json/);
  assert.throws(() => normalizeProjectFiles({ "a/manifest.json": "{}", "b/manifest.json": "{}" }), /Plusieurs projets/);
  assert.throws(() => normalizeProjectFiles({ "../manifest.json": "{}" }), /refusé/);
});

test("isManagedPath : seuls les fichiers du Studio sont gérés", () => {
  for (const p of ["manifest.json", "project.json", "CetteApplication.bk", "interfaces/a.interface.json", "modules/x.bk", "data/models/c.model.json", "libraries/l.bkl.json", "excel/excelImport.json"]) assert.ok(isManagedPath(p), p);
  for (const p of ["README.md", "docs/notes.md", ".gitignore", "tests/a.json", "src/main.bk"]) assert.ok(!isManagedPath(p), p);
  assert.ok(isReadablePath("a/b.bk") && !isReadablePath("logo.png") && !isReadablePath(".git/config.json"));
});

test("diffFolder : écrit le changé, supprime le géré disparu, garde le reste", () => {
  const d = diffFolder({ "a.json": "1", "interfaces/old.interface.json": "x", "README.md": "doc", "interfaces/same.interface.json": "s" },
    { "a.json": "2", "interfaces/same.interface.json": "s", "interfaces/new.interface.json": "n" });
  assert.deepEqual(d.write.sort(), ["a.json", "interfaces/new.interface.json"]);
  assert.deepEqual(d.remove, ["interfaces/old.interface.json"]);
  assert.equal(d.unchanged, 1);
});

test("projectFolderName", () => {
  assert.equal(projectFolderName("Compta Libre — v2 !"), "Compta-Libre-v2");
  assert.equal(projectFolderName("???"), "projet-berkios");
});

test("createZipCompressed : lisible par readZip et par unzip, plus petit que le zip non compressé", async () => {
  const files = splitProject(bigProject(40, 5));
  const plain = createZip(files), packed = await createZipCompressed(files);
  assert.ok(packed.length < plain.length * 0.75, `${packed.length} vs ${plain.length}`);
  assert.deepEqual(await readZip(packed), files);
  const dir = mkdtempSync(join(tmpdir(), "zc-")); const zip = join(dir, "p.zip"); writeFileSync(zip, packed);
  try { execFileSync("unzip", ["-tq", zip]); } catch (e: any) { if (e.code !== "ENOENT") throw e; }
});

test("readZip : le filtre `accept` évite de lire les fichiers ignorés", async () => {
  const z = await createZipCompressed({ "manifest.json": "{}", "logo.png": "binaire".repeat(100) });
  assert.deepEqual(Object.keys(await readZip(z, { accept: isReadablePath })), ["manifest.json"]);
  assert.ok(ZIP_MAX_ENTRIES >= 20000);
});

test("un .zip enveloppé dans un dossier racine s'ouvre comme un autre", async () => {
  const p = bigProject(3, 2);
  const wrapped = Object.fromEntries(Object.entries(splitProject(p)).map(([k, v]) => [`compta/${k}`, v]));
  const back = assembleProject(normalizeProjectFiles(await readZip(await createZipCompressed(wrapped), { accept: isReadablePath })).files);
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
});

test("gros projet : 300 interfaces + 40 modules + CetteApplication, aller-retour disque sans perte", async () => {
  const p = bigProject();
  const files = splitProject(p);
  assert.equal(workspaceStats(files).interfaces, 301);
  assert.equal(workspaceStats(files).modules, 40);
  const disk = new MemDir("compta");
  const first = await writeProjectFolder(disk, undefined, files);
  assert.equal(first.write.length, Object.keys(files).length);
  assert.ok(disk.files.has("manifest.json") && disk.dirs.has("interfaces") && disk.dirs.has("modules"));
  const root = await findProjectRoot(disk);
  assert.ok(root);
  const back = assembleProject(await readDirectoryFiles(root!));
  assert.ok(back.ok, back.ok ? "" : back.error);
  if (back.ok) assert.deepEqual(JSON.parse(serializeProject(back.project)), JSON.parse(serializeProject(p)));
});

test("enregistrement incrémental : modifier un module n'écrit que ce module (+ project.json pour la date)", async () => {
  const p = bigProject();
  const disk = new MemDir("compta");
  let prev = splitProject(p);
  await writeProjectFolder(disk, undefined, prev);
  const before = disk.writes;
  const mod = p.appModules[7];
  setAppModuleSource(p, mod.id, mod.source + "\n// changé\n");
  const next = splitProject(p);
  const diff = await writeProjectFolder(disk, prev, next);
  assert.deepEqual(diff.write.filter((f) => f !== "project.json"), [`modules/${mod.id}.bk`]);
  assert.ok(disk.writes - before <= 2);
  assert.ok(diff.unchanged >= Object.keys(next).length - 2);
});

test("renommer une interface remplace son fichier sans toucher aux fichiers de l'utilisateur", async () => {
  const p = bigProject(5, 1);
  const disk = new MemDir("compta");
  disk.files.set("README.md", "ma doc");
  const docs = await disk.getDirectoryHandle("docs", { create: true }); docs.files.set("notes.md", "notes");
  const prev = splitProject(p);
  await writeProjectFolder(disk, undefined, prev);
  const target = p.interfaces[2]; target.name = "Facturation";
  const next = splitProject(p);
  const diff = await writeProjectFolder(disk, prev, next);
  assert.ok(diff.remove.some((f) => f.startsWith("interfaces/ecran-")));
  assert.ok(disk.flat()["interfaces/facturation.interface.json"]);
  assert.equal(disk.flat()["README.md"], "ma doc");
  assert.equal(disk.flat()["docs/notes.md"], "notes");
});

test("supprimer le dernier fichier d'un dossier géré retire le dossier vide, jamais un dossier non vide", async () => {
  const disk = new MemDir("x");
  await applyFolderDiff(disk, { write: ["modules/a.bk", "docs/keep.md"], remove: [], unchanged: 0 }, { "modules/a.bk": "a", "docs/keep.md": "k" });
  await applyFolderDiff(disk, { write: [], remove: ["modules/a.bk"], unchanged: 0 }, {});
  assert.ok(!disk.dirs.has("modules"));
  assert.ok(disk.dirs.has("docs"));
});

test("resolveSaveTarget : dossier vide ou projet → sur place ; dossier d'autres fichiers → sous-dossier", async () => {
  const empty = new MemDir("vide");
  assert.equal(await resolveSaveTarget(empty, "Compta"), empty);
  const project = new MemDir("proj"); project.files.set("manifest.json", "{}");
  assert.equal(await resolveSaveTarget(project, "Compta"), project);
  const busy = new MemDir("Documents"); busy.files.set("cv.docx", "x");
  const t = await resolveSaveTarget(busy, "Compta Libre");
  assert.equal(t.name, "Compta-Libre"); assert.ok(busy.dirs.has("Compta-Libre")); assert.ok(busy.files.has("cv.docx"));
});

test("findProjectRoot : descend dans l'unique sous-dossier projet, refuse l'ambigu", async () => {
  const parent = new MemDir("parent");
  const a = await parent.getDirectoryHandle("a", { create: true }); a.files.set("manifest.json", "{}");
  assert.equal(await findProjectRoot(parent), a);
  const b = await parent.getDirectoryHandle("b", { create: true }); b.files.set("manifest.json", "{}");
  assert.equal(await findProjectRoot(parent), null);
  assert.equal(await findProjectRoot(new MemDir("rien")), null);
});

test("readDirectoryFiles ignore .git, node_modules et les binaires", async () => {
  const disk = new MemDir("p"); disk.files.set("manifest.json", "{}"); disk.files.set("logo.png", "bin");
  const git = await disk.getDirectoryHandle(".git", { create: true }); git.files.set("config.json", "x");
  const nm = await disk.getDirectoryHandle("node_modules", { create: true }); nm.files.set("a.json", "x");
  assert.deepEqual(Object.keys(await readDirectoryFiles(disk)), ["manifest.json"]);
});

test("fingerprint : stable, sensible au contenu et à la longueur", () => {
  assert.equal(fingerprint("abc"), fingerprint("abc"));
  assert.notEqual(fingerprint("abc"), fingerprint("abd"));
  assert.notEqual(fingerprint(""), fingerprint("a"));
  const d = diffByPrints(fingerprintFiles({ "a.json": "1", "modules/x.bk": "x" }), { "a.json": "1", "modules/y.bk": "y" });
  assert.deepEqual(d.write, ["modules/y.bk"]); assert.deepEqual(d.remove, ["modules/x.bk"]); assert.equal(d.unchanged, 1);
});

test("externalChanges / saveConflicts : seuls les fichiers que l'enregistrement toucherait sont des conflits", () => {
  const known = { "manifest.json": "1:1", "modules/a.bk": "1:1", "modules/b.bk": "1:1", "interfaces/x.interface.json": "1:1" };
  const now = { "manifest.json": "1:1", "modules/a.bk": "2:9", "interfaces/x.interface.json": "1:1", "modules/new.bk": "3:3" };
  const c = externalChanges(known, now);
  assert.deepEqual(c, { modified: ["modules/a.bk"], added: ["modules/new.bk"], removed: ["modules/b.bk"] });
  assert.ok(hasExternalChanges(c)); assert.ok(!hasExternalChanges(externalChanges(known, known)));
  // Le Studio ne change que b.bk et x : a.bk (modifié à la main) n'est pas écrasé → pas de conflit ; b.bk supprimé à la main puis réécrit → conflit
  assert.deepEqual(saveConflicts(c, { write: ["interfaces/x.interface.json"], remove: [], unchanged: 0 }), []);
  assert.deepEqual(saveConflicts(c, { write: ["modules/a.bk", "modules/b.bk"], remove: [], unchanged: 0 }).sort(), ["modules/a.bk", "modules/b.bk"]);
});

test("disque : un fichier modifié à la main est détecté, pas ce que le Studio écrit lui-même", async () => {
  const p = bigProject(6, 3);
  const disk = new MemDir("compta");
  const files = splitProject(p);
  const written = await applyFolderDiff(disk, diffFolder(undefined, files), files);
  const known = (await readDirectoryWithStamps(disk)).stamps;
  assert.equal(Object.keys(written).length, Object.keys(files).length);
  for (const [path, stamp] of Object.entries(written)) assert.equal(known[path], stamp, path);   // tampon écrit = tampon relu
  assert.ok(!hasExternalChanges(externalChanges(known, await statDirectory(disk))));
  // modification manuelle d'un module
  const mod = [...Object.keys(files)].find((f) => f.startsWith("modules/"))!;
  disk.dirs.get("modules")!.files.set(mod.slice(8), "// édité à la main"); disk.dirs.get("modules")!.mtimes.set(mod.slice(8), 99999);
  const changes = externalChanges(known, await statDirectory(disk));
  assert.deepEqual(changes.modified, [mod]);
  // le Studio modifie ce même module → conflit ; un autre module → pas de conflit
  assert.deepEqual(saveConflicts(changes, { write: [mod], remove: [], unchanged: 0 }), [mod]);
  assert.deepEqual(saveConflicts(changes, { write: ["manifest.json"], remove: [], unchanged: 0 }), []);
});

test("mémoire du dossier : sans IndexedDB (Node), aucune erreur", async () => {
  assert.equal(await recallFolder(), null);
  await rememberFolder(new MemDir("x"));
});
