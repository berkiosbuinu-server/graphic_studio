import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildPickerCommands, parsePickerOutput, pickFolder, validateOutputDir, createUniqueDir } from "../folder-picker.mjs";

test("Windows : PowerShell STA, chemin initial passé par variable d'environnement (pas interpolé)", () => {
  const [c] = buildPickerCommands("win32", { title: "T", initial: "C:\\x'; Remove-Item -Recurse *; '" });
  assert.equal(c.cmd, "powershell.exe"); assert.ok(c.args.includes("-STA"));
  const script = c.args[c.args.length - 1];
  assert.ok(!script.includes("Remove-Item")); assert.ok(script.includes("FolderBrowserDialog")); assert.ok(script.includes("TopMost"));
  assert.match(c.env.BERKIOS_PICK_INITIAL, /Remove-Item/);
});
test("macOS et Linux : osascript, puis zenity et kdialog en repli", () => {
  assert.equal(buildPickerCommands("darwin")[0].cmd, "osascript");
  assert.deepEqual(buildPickerCommands("linux").map((c) => c.cmd), ["zenity", "kdialog"]);
});
test("sortie du sélecteur nettoyée", () => {
  assert.equal(parsePickerOutput("\uFEFFC:\\Apps\\Mes\r\n"), "C:\\Apps\\Mes");
  assert.equal(parsePickerOutput("/home/a/b/\n"), "/home/a/b"); assert.equal(parsePickerOutput("D:\\"), "D:\\"); assert.equal(parsePickerOutput(null), "");
});
test("pickFolder : choix, annulation, repli sur le 2e outil, indisponible", async () => {
  const mk = (...results) => { let i = 0; return async () => results[i++]; };
  assert.deepEqual(await pickFolder({}, { platform: "linux", run: mk({ spawned: true, out: "/tmp/x\n", err: "", code: 0 }) }), { path: "/tmp/x" });
  assert.deepEqual(await pickFolder({}, { platform: "linux", run: mk({ spawned: true, out: "", err: "", code: 1 }) }), { cancelled: true });
  assert.deepEqual(await pickFolder({}, { platform: "linux", run: mk({ spawned: false, error: new Error("ENOENT") }, { spawned: true, out: "/y", err: "", code: 0 }) }), { path: "/y" });
  const none = await pickFolder({}, { platform: "linux", run: mk({ spawned: false, error: new Error("ENOENT") }, { spawned: false, error: new Error("ENOENT") }) });
  assert.equal(none.unavailable, true);
  assert.deepEqual(await pickFolder({}, { platform: "win32", run: mk({ spawned: true, out: "", err: "", code: 0 }) }), { cancelled: true });
});
test("validateOutputDir : absolu, existant ou créable, accessible en écriture, jamais la racine", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "bk-out-"));
  assert.equal((await validateOutputDir("")).error, "output_dir_missing");
  assert.equal((await validateOutputDir("relatif/dossier")).error, "output_dir_not_absolute");
  assert.equal((await validateOutputDir("/")).error, "output_dir_is_root");
  assert.equal((await validateOutputDir("/x\0y")).error, "output_dir_invalid");
  assert.equal((await validateOutputDir(path.join(base, "absent"))).error, "output_dir_not_found");
  const made = await validateOutputDir(path.join(base, "nouveau", "sous"), { create: true }); assert.equal(made.ok, true); assert.ok((await stat(made.path)).isDirectory());
  const file = path.join(base, "f.txt"); await writeFile(file, "x"); assert.equal((await validateOutputDir(file)).error, "output_dir_not_directory");
  assert.equal((await validateOutputDir(base)).ok, true);
});
test("createUniqueDir n'écrase jamais", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "bk-u-"));
  const a = await createUniqueDir(base, "app"); const b = await createUniqueDir(base, "app"); const c = await createUniqueDir(base, "app");
  assert.deepEqual([a, b, c].map((p) => path.basename(p)), ["app", "app-2", "app-3"]);
});
