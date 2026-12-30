import test from "node:test";
import assert from "node:assert/strict";
import { defaultManifest, normalizeManifest, parseManifestText, isSafeRelativePath, slugify, engineOfPath, stringifyManifest } from "../src/core/project.js";
import { splitCommandLine, joinCommandLine, describeCli, completeCommandLine } from "../src/core/cmdline.js";
import { createProjectFiles, codeTemplate, coreTemplate } from "../src/core/templates.js";
import { parseCore, checkCore, runCore, compile } from "../src/core/compiler.js";
import { snapshot, formatSnapshot, resolvePath, snapshotType } from "../src/core/values.js";
import { executeProgram } from "../src/core/executor.js";
import { DebugController } from "../src/core/debugger.js";
import { analyzeFile, analyzeProject } from "../src/core/analysis.js";
import { highlightLine } from "../src/core/highlight.js";
import { parseAnsi, stripAnsi } from "../src/core/ansi.js";
import { createSystemInfo, createVirtualSystemCommand } from "../src/core/emulator.js";
import { complete, wordBefore } from "../src/core/completions.js";

const LANGS = ["fr", "en", "es", "sw"];

test("projet : manifeste par défaut valide et stable", () => {
  const m = defaultManifest({ name: "Démo", engine: "core", language: "en" });
  const r = normalizeManifest(m);
  assert.equal(r.ok, true);
  assert.equal(r.manifest.entry, "src/main.bks");
  assert.equal(r.manifest.language, "en");
  assert.equal(r.manifest.codeLanguage, "en");
  assert.equal(r.manifest.editor.engine, "core");
  assert.equal(stringifyManifest(r.manifest), stringifyManifest(normalizeManifest(r.manifest).manifest));
});
test("projet : validation des erreurs et des champs inconnus conservés", () => {
  const r = normalizeManifest({ name: "", version: "x", entry: "../evil.bk", language: "zz", custom: 1 });
  assert.equal(r.ok, false);
  assert.deepEqual(r.problems.filter((p) => p.severity === "error").map((p) => p.field).sort(), ["entry", "language", "name", "version"]);
  assert.equal(r.manifest.custom, 1);
  assert.equal(r.manifest.entry, "src/main.bk");
});
test("projet : l'extension de l'entrée fait foi sur le moteur", () => {
  const r = normalizeManifest({ name: "A", entry: "src/a.bks", editor: { engine: "code" } });
  assert.equal(r.engine, "core");
  assert.ok(r.problems.some((p) => p.severity === "warning" && p.field === "entry"));
});
test("projet : JSON invalide, chemins sûrs, slug", () => {
  assert.equal(parseManifestText("{oops").ok, false);
  for (const bad of ["/etc/passwd", "C:\\x", "a/../b", "", "a//b", "./a"]) assert.equal(isSafeRelativePath(bad), false, bad);
  assert.equal(isSafeRelativePath("src/main.bk"), true);
  assert.equal(slugify("Mon Outil Génial !"), "mon-outil-genial");
  assert.equal(engineOfPath("x.BKS"), "core");
});
test("projet : dépendances et réglages bornés", () => {
  const r = normalizeManifest({ name: "A", dependencies: { ok: { path: "libs/ok", version: "1.0.0" }, bad: { path: "../x" } }, editor: { debug: { maxTrace: 5 }, emulator: { columns: 9999, env: { "1bad": "x", GOOD: "y" } } } });
  assert.deepEqual(Object.keys(r.manifest.dependencies), ["ok"]);
  assert.equal(r.manifest.editor.debug.maxTrace, 20000);
  assert.equal(r.manifest.editor.emulator.columns, 100);
  assert.deepEqual(r.manifest.editor.emulator.env, { GOOD: "y" });
});

test("ligne de commande : découpage et assemblage", () => {
  assert.deepEqual(splitCommandLine('saluer "Alice Martin" --fort --n=2 \'a b\''), ["saluer", "Alice Martin", "--fort", "--n=2", "a b"]);
  assert.deepEqual(splitCommandLine('x ""'), ["x", ""]);
  assert.throws(() => splitCommandLine('x "ouvert'), { code: "E_UNCLOSED_QUOTE" });
  const argv = ["a b", "c", 'd"e', ""];
  assert.deepEqual(splitCommandLine(joinCommandLine(argv)), argv);
});

test("gabarits : les 8 gabarits compilent et s'exécutent", () => {
  for (const lang of LANGS) {
    assert.equal(compile(codeTemplate(lang), { language: lang }).ok, true, `code ${lang}`);
    const p = parseCore(coreTemplate(lang), { language: lang });
    checkCore(p);
    const out = [];
    assert.equal(runCore(p, { out: (s) => out.push(s) }), 0);
    assert.equal(out.length, 3, `core ${lang}`);
  }
  const { files, manifest } = createProjectFiles({ name: "Test", engine: "code", language: "en" });
  assert.deepEqual(Object.keys(files).sort(), ["README.md", "berkios.project.json", "src/main.bk"]);
  assert.equal(manifest.entry, "src/main.bk");
});

test("valeurs : instantanés, formatage, chemins", () => {
  const s = snapshot(new Map([["k", [1, "a", null]]]));
  assert.equal(formatSnapshot(s), '{"k" → [1, "a", null]}');
  const circ = []; circ.push(circ);
  assert.match(formatSnapshot(snapshot(circ)), /circulaire/);
  assert.equal(snapshotType(3), "Int"); assert.equal(snapshotType(3.5), "Float"); assert.equal(snapshotType("x"), "Text");
  const vars = [["liste", snapshot([10, 20, 30])], ["m", snapshot(new Map([["a", 1]]))]];
  assert.equal(resolvePath(vars, "liste[1]").value, 20);
  assert.equal(resolvePath(vars, 'm["a"]').value, 1);
  assert.equal(resolvePath(vars, "liste[9]").found, false);
  assert.match(resolvePath(vars, "1+1").error, /non prise en charge/);
  assert.equal(snapshot("x".repeat(1000)).length, 301);
});

const CORE_FILES = { "src/main.bks": `fonction carre(n: Int) -> Int
  soit r: Int = n * n
  retourner r

fonction principal() -> Int
  soit total: Int = 0
  pour i dans [1, 2, 3]
    total = total + carre(i)
  afficher total
  retourner 0
` };

test("exécution Core : sortie, code retour, étapes", () => {
  const out = [];
  const r = executeProgram({ engine: "core", files: CORE_FILES, entry: "src/main.bks", language: "fr" }, { out: (s) => out.push(s) });
  assert.equal(r.ok, true); assert.equal(r.exitCode, 0); assert.deepEqual(out, ["14"]); assert.ok(r.steps > 5); assert.equal(r.trace, null);
});
test("exécution Core : une erreur d'exécution est localisée (fichier + ligne)", () => {
  const files = { "src/main.bks": `fonction principal() -> Int\n  soit a: Int = 1\n  lever "boum"\n  retourner 0\n` };
  const err = [];
  const r = executeProgram({ engine: "core", files, entry: "src/main.bks", language: "fr" }, { err: (s) => err.push(s) });
  assert.equal(r.ok, false); assert.equal(r.exitCode, 1);
  assert.equal(r.error.line, 3); assert.equal(r.error.file, "src/main.bks"); assert.match(r.error.message, /boum/);
  assert.match(err[0], /src\/main\.bks:3/);
});
test("exécution Core : erreur de syntaxe = phase compile avec ligne", () => {
  const r = executeProgram({ engine: "core", files: { "src/main.bks": "fonction principal() -> Int\n  soit = 3\n" }, entry: "src/main.bks", language: "fr" });
  assert.equal(r.ok, false); assert.equal(r.error.phase, "compile"); assert.ok(r.error.line >= 1);
});
test("exécution Core : limite d'étapes (boucle infinie)", () => {
  const files = { "src/main.bks": "fonction principal() -> Int\n  tant que vrai\n    soit x: Int = 1\n  retourner 0\n" };
  const r = executeProgram({ engine: "core", files, entry: "src/main.bks", language: "fr", maxSteps: 500 });
  assert.equal(r.ok, false); assert.match(r.error.message, /limit/i);
});
test("exécution Core : projet multi-fichiers, imports et fichier attribué dans la trace", () => {
  const files = {
    "src/main.bks": `importer "lib/maths.bks" comme M\nfonction principal() -> Int\n  afficher M.double(21)\n  retourner 0\n`,
    "src/lib/maths.bks": `fonction double(n: Int) -> Int\n  retourner n * 2\n`,
  };
  files["src/main.bks"] = files["src/main.bks"].replace("lib/maths.bks", "lib/maths.bks");
  const r = executeProgram({ engine: "core", files, entry: "src/main.bks", language: "fr", debug: true });
  assert.equal(r.error, null, JSON.stringify(r.error));
  assert.deepEqual(r.output.map((o) => o.text), ["42"]);
  const inLib = r.trace.entries.find((e) => e.fn === "double");
  assert.ok(inLib, "une étape dans double");
  assert.equal(r.trace.files[inLib.f], "src/lib/maths.bks");
  assert.equal(r.trace.files[r.trace.entries[0].f], "src/main.bks");
});

test("émulation : infos système selon le profil, commandes virtuelles, refus explicite", () => {
  const win = createSystemInfo("windows"), lin = createSystemInfo("linux");
  assert.equal(win("nom"), "Windows_NT"); assert.equal(lin("nom"), "Linux"); assert.equal(lin("arquitectura"), "x64");
  assert.throws(() => win("inconnu"), /Unknown system information/);
  const sys = createVirtualSystemCommand("linux", { env: { HOME: "/h" } });
  assert.equal(sys("systeme-separateur-chemin"), "/");
  assert.equal(sys("systeme-variable-lire", ["HOME"]), "/h");
  assert.equal(sys("systeme-variable-lire", ["NOPE"]), null);
  assert.throws(() => sys("disque-existe", ["/x"]), { code: "emulator_unavailable" });
});
test("émulation : Core voit le profil choisi", () => {
  const files = { "src/main.bks": 'fonction principal() -> Int\n  afficher commande_systeme("systeme-nom")\n  afficher commande_systeme("systeme-separateur-chemin")\n  retourner 0\n' };
  const run = (profile) => executeProgram({ engine: "core", files, entry: "src/main.bks", language: "fr", emulator: { profile } }).output.map((o) => o.text);
  assert.deepEqual(run("windows"), ["Windows_NT", "\\"]);
  assert.deepEqual(run("macos"), ["Darwin", "/"]);
});

const BK = (lang = "fr") => ({ "src/main.bk": codeTemplate(lang) });
test("exécution Code (.bk) : arguments, options et sortie", () => {
  const out = [];
  const r = executeProgram({ engine: "code", files: BK(), entry: "src/main.bk", language: "fr", argv: ["Alice", "--répétitions=2"] }, { out: (s) => out.push(s) });
  assert.equal(r.ok, true); assert.deepEqual(out, ["Bonjour Alice", "Bonjour Alice"]);
});
test("exécution Code (.bk) : erreur de compilation avec ligne", () => {
  const r = executeProgram({ engine: "code", files: { "src/main.bk": "langue français\n\napplication \"X\"\n  type commande\n\ncommande a\n  action\n    afficher\n" }, entry: "src/main.bk", language: "fr" });
  assert.equal(r.ok, false); assert.equal(r.error.phase, "compile"); assert.ok(r.error.line > 0);
});
test("exécution Code (.bk) : une application à interface est refusée clairement", () => {
  const src = "langue français\n\napplication \"UI\"\n  type bureau\n";
  const r = executeProgram({ engine: "code", files: { "src/main.bk": src }, entry: "src/main.bk", language: "fr" });
  assert.equal(r.ok, false);
  assert.ok(["E_NOT_CLI", "E_COMPILE"].includes(r.error.code) || r.error.phase === "compile", JSON.stringify(r.error));
});

test("débogage Code (.bk) : pas à pas dans la boucle répéter", () => {
  const r = executeProgram({ engine: "code", files: BK(), entry: "src/main.bk", language: "fr", argv: ["Ana", "--répétitions=2"], debug: true });
  const d = new DebugController(r.trace, { exitCode: r.exitCode });
  let s = d.start();
  assert.equal(s.status, "paused");
  const seen = [s.line];
  while (s.status === "paused" && seen.length < 20) { s = d.stepInto(); if (s.status === "paused") seen.push(s.line); }
  assert.equal(s.status, "finished"); assert.equal(s.exitCode, 0);
  assert.deepEqual(s.output.map((o) => o.text), ["Bonjour Ana", "Bonjour Ana"]);
  assert.ok(seen.length >= 4);
  const vars = r.trace.entries.at(-1).v.map(([n]) => n);
  assert.ok(vars.includes("nom"));
});

test("débogueur Core : points d'arrêt, pile, pas sur/sortir/arrière, fin", () => {
  const r = executeProgram({ engine: "core", files: CORE_FILES, entry: "src/main.bks", language: "fr", debug: true });
  const f = "src/main.bks";
  const d = new DebugController(r.trace, { breakpoints: { [f]: [3] }, exitCode: r.exitCode });
  let s = d.start({ stopOnEntry: false });
  assert.equal(s.line, 3);
  assert.deepEqual(s.stack.map((x) => x.fn), ["carre", "principal"]);
  assert.deepEqual(Object.fromEntries(s.vars), { n: 1, r: 1 });
  const idx = s.index;
  s = d.stepBack(); assert.equal(s.index, idx - 1); assert.equal(s.line, 2);
  s = d.stepOver(); assert.equal(s.line, 3);
  s = d.stepOut(); assert.deepEqual(s.stack.map((x) => x.fn), ["principal"]);
  s = d.continue(); assert.equal(s.line, 3);
  assert.deepEqual(s.output.map((o) => o.text), []);
  d.setBreakpoints({}); s = d.continue();
  assert.equal(s.status, "finished"); assert.deepEqual(s.output.map((o) => o.text), ["14"]); assert.equal(s.exitCode, 0);
  s = d.stepBack(); assert.equal(s.status, "paused");
});
test("débogueur : stepOver reste dans la fonction courante, runToLine", () => {
  const r = executeProgram({ engine: "core", files: CORE_FILES, entry: "src/main.bks", language: "fr", debug: true });
  const d = new DebugController(r.trace);
  let s = d.start();
  assert.equal(s.line, 6);
  s = d.stepOver(); assert.equal(s.line, 7);
  s = d.stepOver(); assert.equal(s.line, 8);
  s = d.stepOver(); assert.equal(s.stack.length, 1);
  s = d.runToLine("src/main.bks", 9); assert.equal(s.line, 9);
});
test("débogueur : erreur d'exécution et trace tronquée", () => {
  const files = { "src/main.bks": `fonction principal() -> Int\n  soit a: Int = 1\n  lever "boum"\n  retourner 0\n` };
  const r = executeProgram({ engine: "core", files, entry: "src/main.bks", language: "fr", debug: true });
  const d = new DebugController(r.trace, { error: r.error, exitCode: r.exitCode });
  d.start(); let s = d.continue();
  assert.equal(s.status, "error"); assert.equal(s.error.line, 3);
  const loop = { "src/main.bks": "fonction principal() -> Int\n  tant que vrai\n    soit x: Int = 1\n  retourner 0\n" };
  const t = executeProgram({ engine: "core", files: loop, entry: "src/main.bks", language: "fr", debug: true, maxTrace: 50 });
  assert.equal(t.trace.truncated, true); assert.equal(t.trace.entries.length, 50); assert.equal(t.error.code, "TRACE_LIMIT");
});

test("diagnostics : Core et Code, avec attribution au fichier importé", () => {
  assert.equal(analyzeFile({ files: CORE_FILES, file: "src/main.bks", entry: "src/main.bks", language: "fr" }).ok, true);
  const bad = analyzeFile({ files: { "a.bks": "fonction principal() -> Int\n  soit = 1\n" }, file: "a.bks", entry: "a.bks", language: "fr" });
  assert.equal(bad.ok, false); assert.equal(bad.diagnostics[0].file, "a.bks"); assert.ok(bad.diagnostics[0].line >= 1);
  const files = { "main.bks": `importer "m.bks" comme M\nfonction principal() -> Int\n  retourner 0\n`, "m.bks": "fonction f() -> Int\n  soit = 1\n" };
  const p = analyzeProject({ files, entry: "main.bks", language: "fr" });
  assert.equal(p.ok, false); assert.ok(p.byFile["m.bks"], JSON.stringify(p.byFile));
  const code = analyzeFile({ files: BK("en"), file: "src/main.bk", entry: "src/main.bk", language: "en" });
  assert.equal(code.ok, true); assert.equal(code.cli.commands[0].id, "greet");
  assert.equal(analyzeFile({ files: { "x.bk": "n'importe quoi" }, file: "x.bk", entry: "x.bk", language: "fr" }).ok, false);
});
test("complétion de la ligne de commande", () => {
  const cli = analyzeFile({ files: BK("fr"), file: "src/main.bk", entry: "src/main.bk", language: "fr" }).cli;
  assert.deepEqual(describeCli({ kind: "x" }), null);
  assert.deepEqual(completeCommandLine(cli, "--").map((i) => i.text).sort(), ["--help", "--repetitions"].sort());
  assert.deepEqual(completeCommandLine(cli, "Ana --rép").map((i) => i.text), ["--repetitions"]);
  assert.deepEqual(completeCommandLine(cli, "Ana --répétitions=2 --").map((i) => i.text), ["--help"]);
});

test("coloration : les jetons recomposent la ligne", () => {
  const samples = ['  afficher "Bonjour " et nom // x', "fonction f(n: Int) -> Text # c", 'soit x: Text = "a\\"b"', "  «guillemets» 12.5 +- ?!", "\t", ""];
  for (const engine of ["code", "core"]) for (const lang of LANGS) for (const l of samples) assert.equal(highlightLine(l, engine, lang).map((t) => t.t).join(""), l);
  const t = highlightLine("soit x: Int = 3", "core", "fr");
  assert.ok(t.some((x) => x.t === "soit" && x.c === "kw")); assert.ok(t.some((x) => x.t === "3" && x.c === "num")); assert.ok(t.some((x) => x.t === "Int" && x.c === "typ"));
});
test("ANSI : segments de style et retrait", () => {
  const segs = parseAnsi("a\u001b[1;31mrouge\u001b[0m b\u001b[2K");
  assert.deepEqual(segs.map((s) => [s.text, s.fg, s.bold]), [["a", null, false], ["rouge", "red", true], [" b", null, false]]);
  assert.equal(stripAnsi("\u001b[32mok\u001b[0m"), "ok");
});
test("complétion de code", () => {
  assert.ok(complete({ engine: "code", language: "fr", prefix: "affi" }).some((i) => i.label === "afficher"));
  assert.ok(complete({ engine: "core", language: "en", prefix: "systeme-n" }).some((i) => i.insert.startsWith('commande_systeme("systeme-nom"')));
  assert.deepEqual(complete({ engine: "core", prefix: "" }), []);
  assert.equal(wordBefore("  soit abc", 10), "abc");
});
