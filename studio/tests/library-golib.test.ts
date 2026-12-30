// Bibliothèque « golib » (libraries-repo/libraries/golib.bkl) : clone de pathlib / os.path de Python.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";
import { resetPathSettings } from "../src/model/path-engine.ts";
import { EXTRA_COMMANDS } from "../src/model/component-script-commands.ts";

const raw = JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/golib.bkl", import.meta.url), "utf8"));
const check = validateLibrary(raw);
const golib = check.library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string | string[], initial: Record<string, string> = {}) {
  resetPathSettings();
  const notes = setActiveLibraries([golib], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    return { result: runComponentScriptSource(`quand clic\n${body}`, "click", host), values, notes };
  } finally { clearActiveLibraries(); resetPathSettings(); }
}
const val = (lines: string | string[], name = "$r") => run(lines).values.get(name);

test("golib est valide : 37 commandes, aucune permission, noms en 4 langues, aucun conflit", () => {
  assert.equal(check.ok, true, check.errors.join("\n"));
  assert.equal(golib.id, "golib"); assert.equal(golib.commands.length, 37);
  assert.deepEqual(golib.permissions, []);
  assert.deepEqual(inferPermissions(golib.commands.flatMap((c) => c.body)), []);
  const all = new Set<string>();
  for (const c of golib.commands) {
    assert.equal(c.names.length, 4, `${c.id} : fr/en/es/sw attendus`);
    for (const n of c.names) { assert.ok(!all.has(n), `nom en double : ${n}`); all.add(n); }
  }
  assert.deepEqual(run("name \"$r\" \"a/b\"").notes, [], "aucun nom ne doit entrer en conflit avec une commande intégrée");
});

test("couvre l'API de PurePath et de os.path sous son nom Python", () => {
  const python = ["name", "stem", "suffix", "suffixes", "parent", "parents", "parts", "drive", "root", "anchor", "is_absolute", "is_reserved", "as_posix", "as_uri",
    "joinpath", "with_name", "with_stem", "with_suffix", "relative_to", "is_relative_to", "match", "full_match", "normpath", "abspath", "relpath", "commonpath", "splitext", "split", "basename", "dirname", "getcwd", "chdir"];
  const names = new Set(golib.commands.flatMap((c) => c.names));
  for (const n of python) assert.ok(names.has(n), `${n} manque`);
});

test("le catalogue intégré contient les commandes « Chemins » et chaque macro cible une commande qui existe", () => {
  const chemins = EXTRA_COMMANDS.filter((d) => d.category === "Chemins");
  assert.equal(chemins.length, 37);
  for (const c of golib.commands) assert.ok(isBuiltin(c.body[0].split(" ")[0]), `${c.id} → ${c.body[0]}`);
});

test("mêmes résultats que pathlib (valeurs de CPython 3.12)", () => {
  assert.equal(val('name "$r" "/home/ana/rapport.final.pdf"'), "rapport.final.pdf");
  assert.equal(val('stem "$r" "/home/ana/archive.tar.gz"'), "archive.tar");
  assert.equal(val('suffix "$r" "archive.tar.gz"'), ".gz");
  assert.equal(val('suffix "$r" ".bashrc"'), "");
  assert.equal(val('suffixes "$r" "archive.tar.gz"'), ".tar, .gz");
  assert.equal(val('parent "$r" "a/b/c.txt"'), "a/b");
  assert.equal(val('parent "$r" "nom.txt"'), ".");
  assert.equal(val('parents "$r" "/a/b/c"'), "/a/b, /a, /");
  assert.equal(val('parts "$r" "/usr/lib/python3"'), "/, usr, lib, python3");
  assert.equal(val('joinpath "$r" "/srv" "www" "x.conf"'), "/srv/www/x.conf");
  assert.equal(val('joinpath "$r" "/srv" "/etc" "hosts"'), "/etc/hosts");
  assert.equal(val('with_suffix "$r" "photo.jpeg" ".png"'), "photo.png");
  assert.equal(val('with_suffix "$r" "a/b.tar.gz" ""'), "a/b.tar");
  assert.equal(val('with_name "$r" "/a/b/c.txt" "d.md"'), "/a/b/d.md");
  assert.equal(val('with_stem "$r" "/a/b/c.txt" "zzz"'), "/a/b/zzz.txt");
  assert.equal(val('relative_to "$r" "/a/b/c" "/a"'), "b/c");
  assert.equal(val('relative_to "$r" "/a/b" "/c" vrai'), "../a/b");
  assert.equal(val('is_relative_to "$r" "/a/b" "/a"'), "true");
  assert.equal(val('is_relative_to "$r" "/a/b" "/c"'), "false");
  assert.equal(val('match "$r" "a/b/c.txt" "b/*.txt"'), "true");
  assert.equal(val('match "$r" "/a/b/c.txt" "/*.txt"'), "false");
  assert.equal(val('full_match "$r" "a/b/c.py" "**/*.py"'), "true");
  assert.equal(val('normpath "$r" "a/b/../c/./d//e"'), "a/c/d/e");
  assert.equal(val('commonpath "$r" "/usr/lib/a" "/usr/lib/b" "/usr/lib"'), "/usr/lib");
  assert.equal(val('relpath "$r" "/a/b/c" "/a/x"'), "../b/c");
  const sx = run('splitext "$racine" "$ext" "/a/b.tar.gz"').values; assert.equal(sx.get("$racine"), "/a/b.tar"); assert.equal(sx.get("$ext"), ".gz");
  const sp = run('split "$t" "$q" "/a/b/"').values; assert.equal(sp.get("$t"), "/a/b"); assert.equal(sp.get("$q"), "");
  assert.equal(val('basename "$r" "/a/b/"'), ""); assert.equal(val('dirname "$r" "/a/b/c.txt"'), "/a/b");
  assert.equal(val('depth "$r" "/a/b/c"'), "3"); assert.equal(val('part_at "$r" "/a/b/c" -1'), "c"); assert.equal(val('part_at "$r" "/a/b/c" 2'), "a");
  assert.equal(val('is_absolute "$r" "/a"'), "true"); assert.equal(val('is_absolute "$r" "a/b"'), "false");
  assert.equal(val('as_uri "$r" "/tmp/mon fichier.txt"'), "file:///tmp/mon%20fichier.txt");
});

test("chemins Windows : les antislash s'écrivent doublés dans un texte BERKIOS CODE", () => {
  assert.equal(val('drive "$r" "C:\\\\Users\\\\ana\\\\x.txt"'), "C:");
  assert.equal(val('name "$r" "C:\\\\Users\\\\ana\\\\x.txt"'), "x.txt");
  assert.equal(val('as_posix "$r" "C:\\\\Users\\\\ana"'), "C:/Users/ana");
  assert.equal(val('as_windows "$r" "a/b/c"'), "a\\b\\c");
  assert.equal(val('anchor "$r" "D:\\\\Projets"'), "D:\\");
  assert.equal(val('is_absolute "$r" "C:\\\\a"'), "true"); assert.equal(val('is_absolute "$r" "\\\\a"'), "false");
  assert.equal(val('is_reserved "$r" "C:\\\\x\\\\NUL.txt"'), "true");
  assert.equal(val('equals "$r" "C:/A/b" "c:\\\\a\\\\B"'), "true");
  assert.equal(val('joinpath "$r" "C:\\\\a" "b" "c.txt"'), "C:\\a\\b\\c.txt");
  assert.equal(val('as_uri "$r" "C:\\\\a b\\\\c.txt"'), "file:///C:/a%20b/c.txt");
  assert.equal(val('relative_to "$r" "C:\\\\Projets\\\\app\\\\main.py" "c:\\\\projets"'), "app\\main.py");
  assert.equal(val('match "$r" "C:\\\\a\\\\B.TXT" "*.txt"'), "true");
});

test("noms français, espagnols et swahilis : mêmes résultats que le nom Python", () => {
  const ref = val('with_suffix "$r" "a/b.txt" ".md"');
  assert.equal(ref, "a/b.md");
  assert.equal(val('avec-suffixe "$r" "a/b.txt" ".md"'), ref);
  assert.equal(val('con-sufijo "$r" "a/b.txt" ".md"'), ref);
  assert.equal(val('na-kiambishi "$r" "a/b.txt" ".md"'), ref);
  assert.equal(val('nom "$r" "a/b.txt"'), "b.txt"); assert.equal(val('nombre "$r" "a/b.txt"'), "b.txt"); assert.equal(val('jina "$r" "a/b.txt"'), "b.txt");
  assert.equal(val('golib.name "$r" "a/b.txt"'), "b.txt");
});

test("style et répertoire courant virtuels", () => {
  assert.equal(val(['chdir "/projets/app"', 'abspath "$r" "../lib/x.py"']), "/projets/lib/x.py");
  assert.equal(val(['chdir "/projets/app"', 'relpath "$r" "/projets/lib/x.py"']), "../lib/x.py");
  assert.equal(val(['chdir "/a"', 'chdir "b/c"', 'getcwd "$r"']), "/a/b/c");
  assert.equal(val(['set_style windows', 'name "$r" "a\\\\b/c.txt"']), "c.txt");
  assert.equal(val(['set_style posix', 'name "$r" "a\\\\b"']), "a\\b");
  assert.equal(val(['set_style windows', 'drive "$r" "C:/x"']), "C:");
});

test("erreurs signalées comme erreurs de script, avec le message de pathlib adapté", () => {
  const msg = (l: string) => { const r = run(l).result as unknown as { errors?: { message: string }[]; error?: string }; return JSON.stringify(r); };
  assert.match(msg('with_name "$r" "/" "x"'), /pas de nom/);
  assert.match(msg('with_suffix "$r" "a.txt" "md"'), /point/);
  assert.match(msg('relative_to "$r" "/a/b" "/c"'), /sous-chemin/);
  assert.match(msg('commonpath "$r" "/a" "b"'), /absolus et relatifs/);
  assert.match(msg('part_at "$r" "/a/b" 9'), /hors limites/);
  assert.match(msg('as_uri "$r" "a/b"'), /relatif/);
  assert.match(msg('set_style "nimporte"'), /Style attendu/);
});
