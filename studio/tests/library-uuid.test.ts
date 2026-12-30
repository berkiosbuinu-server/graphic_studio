// Bibliothèque « uuid » (libraries-repo/libraries/uuid.bkl) : validation, absence de conflit et comportement réel des macros.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const readLib = (file: string) => JSON.parse(readFileSync(new URL(`../../libraries-repo/libraries/${file}`, import.meta.url), "utf8"));
const validation = validateLibrary(readLib("uuid.bkl"));
const uuid = validation.library!;
const others = ["datetime.bkl", "randomy.bkl", "golib.bkl", "systeme.bkl", "fichiers.bkl"].map((f) => validateLibrary(readLib(f)).library!);
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function run(lines: string | string[], initial: Record<string, string> = {}) {
  setActiveLibraries([uuid], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const messages: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (m) => { messages.push(m); },
    open: () => {},
    store: () => {},
    recall: () => undefined,
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
    return { result, values, messages };
  } finally { clearActiveLibraries(); }
}

test("la bibliothèque est valide, sans permission et sans conflit avec les autres", () => {
  assert.deepEqual(validation.errors ?? [], []);
  assert.equal(uuid.id, "uuid");
  assert.equal(uuid.commands.length, 12);
  assert.deepEqual([...uuid.permissions].sort(), []);
  assert.deepEqual(inferPermissions(uuid.commands.flatMap((c) => c.body)).sort(), []);
  // randomy signale déjà son « random » ; uuid ne doit ajouter aucun conflit.
  const before = setActiveLibraries(others, isBuiltin);
  clearActiveLibraries();
  assert.deepEqual(setActiveLibraries([uuid, ...others], isBuiltin), before);
  clearActiveLibraries();
  for (const c of uuid.commands) assert.equal(c.names.length, 4, `${c.id} : python/en, fr, es, sw`);
});

test("uuid4 : UUID v4 valide, différent à chaque appel ; formes qualifiée et française", () => {
  const r = run(['uuid4 "$a"', 'nouvel-uuid "$b"', 'uuid.uuid4 "$c"']);
  const [a, b, c] = ["$a", "$b", "$c"].map((k) => r.values.get(k)!);
  for (const u of [a, b, c]) assert.match(u, UUID4);
  assert.equal(new Set([a, b, c]).size, 3);
});

test("uuid4-hex, uuid-urn et uuid-court", () => {
  assert.match(run('uuid4-hex "$h"').values.get("$h")!, /^[0-9a-f]{32}$/);
  assert.match(run('uuid-urn "$u"').values.get("$u")!, /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(run('uuid-court "$s"').values.get("$s")!, /^[0-9a-f]{8}$/);
});

test("uuid4-secure et uuid4-seeded produisent un UUID v4", () => {
  assert.match(run('uuid4-secure "$s"').values.get("$s")!, UUID4);
  assert.match(run('uuid4-seeded "$s"').values.get("$s")!, UUID4);
});

test("uuid-nil et uuid-max", () => {
  assert.equal(run('uuid-nil "$n"').values.get("$n"), "00000000-0000-0000-0000-000000000000");
  assert.equal(run('uuid-max "$m"').values.get("$m"), "ffffffff-ffff-ffff-ffff-ffffffffffff");
});

test("uuid-valide reconnaît les UUID (casse libre) et refuse le reste", () => {
  const ok = (v: string) => run('uuid-valide "$x" "$r"', { $x: v }).values.get("$r");
  assert.equal(ok("123e4567-e89b-42d3-a456-426614174000"), "true");
  assert.equal(ok("123E4567-E89B-42D3-A456-426614174000"), "true");
  assert.equal(ok("123e4567e89b42d3a456426614174000"), "false");
  assert.equal(ok("123e4567-e89b-42d3-a456-42661417400"), "false");
  assert.equal(ok("123e4567-e89b-42d3-a456-42661417400g"), "false");
  assert.equal(ok(""), "false");
  const generated = run(['uuid4 "$u"', 'uuid-valide "$u" "$r"']);
  assert.equal(generated.values.get("$r"), "true");
});

test("uuid-version lit la version, et refuse un UUID invalide", () => {
  assert.equal(run('uuid-version "$x" "$v"', { $x: "123e4567-e89b-42d3-a456-426614174000" }).values.get("$v"), "4");
  assert.equal(run('uuid-version "$x" "$v"', { $x: "123e4567-e89b-12d3-a456-426614174000" }).values.get("$v"), "1");
  assert.equal(run(['uuid4 "$u"', 'uuid-version "$u" "$v"']).values.get("$v"), "4");
  const bad = run(['uuid-version "$x" "$v"', 'set "$apres" "atteint"'], { $x: "pas-un-uuid" });
  assert.match(bad.messages.join(" "), /UUID invalide/);
  assert.equal(bad.values.get("$apres"), undefined);
});

test("uuid-normaliser et uuid-egal ignorent casse, accolades et préfixe urn", () => {
  const norm = (v: string) => run('uuid-normaliser "$x"', { $x: v }).values.get("$x");
  assert.equal(norm("  {123E4567-E89B-42D3-A456-426614174000}  "), "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(norm("URN:UUID:123E4567-E89B-42D3-A456-426614174000"), "123e4567-e89b-42d3-a456-426614174000");
  const eq = (a: string, b: string) => run('uuid-egal "$a" "$b" "$r"', { $a: a, $b: b }).values.get("$r");
  assert.equal(eq("123e4567-e89b-42d3-a456-426614174000", "{123E4567-E89B-42D3-A456-426614174000}"), "true");
  assert.equal(eq("123e4567-e89b-42d3-a456-426614174000", "urn:uuid:123e4567-e89b-42d3-a456-426614174000"), "true");
  assert.equal(eq("123e4567-e89b-42d3-a456-426614174000", "123e4567-e89b-42d3-a456-426614174001"), "false");
  // les valeurs d'origine ne sont pas modifiées
  const r = run('uuid-egal "$a" "$b" "$r"', { $a: "{ABC}", $b: "abc" });
  assert.equal(r.values.get("$a"), "{ABC}");
});
