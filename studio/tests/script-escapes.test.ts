// Échappements \n \r \t dans les textes de script : mêmes résultats dans le Studio et dans le runtime Dart (conformance/escapes.json).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

const fixture = JSON.parse(readFileSync(new URL("../../conformance/escapes.json", import.meta.url), "utf8")) as { cases: { script: string; expect: string; note?: string }[] };

function run(script: string) {
  const values = new Map<string, string>();
  const host = { has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility() {}, notify() {}, open() {} } as unknown as ScriptHost;
  const result = runComponentScriptSource(`quand clic\n  ${script}`, "click", host);
  return { result, values };
}

for (const c of fixture.cases) {
  test(`échappement (Studio) : ${c.script} — ${c.note ?? ""}`, () => {
    const { result, values } = run(c.script);
    assert.equal(result.ok, true, result.error);
    assert.equal(values.get("$r"), c.expect);
  });
}

test("le tokenizer Dart décode \\n, \\r et \\t comme le Studio (régression : il écrivait « n » pour « \\n »)", () => {
  const dart = readFileSync(new URL("../../bridge/runtime/berkios_script.dart", import.meta.url), "utf8");
  const start = dart.indexOf("List<_Token> _tokenizeLine(String line)");
  assert.ok(start >= 0, "tokenizer Dart introuvable");
  const body = dart.slice(start, dart.indexOf("\n}\n", start));
  assert.match(body, /escaped == 'n' \? '\\n' : \(escaped == 'r' \? '\\r' : \(escaped == 't' \? '\\t' : escaped\)\)/);
  assert.ok(!/buffer\.write\(line\[i \+ 1\]\)/.test(body), "l'ancien écrit-sans-décoder ne doit plus exister");
  assert.equal((dart.match(/List<_Token> _tokenizeLine\(/g) ?? []).length, 1, "un seul tokenizer à maintenir");
});

test("un retour à la ligne décodé passe dans le contenu d'un fichier créé (telecharger)", () => {
  const files: [string, string][] = []; const values = new Map<string, string>();
  const host = { has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility() {}, notify() {}, open() {}, download: (n: string, c: string) => { files.push([n, c]); } } as unknown as ScriptHost;
  const r = runComponentScriptSource('quand clic\n  set "$t" "a;b\\n1;2"\n  telecharger "t.csv" "$t"', "click", host);
  assert.equal(r.ok, true, r.error); assert.deepEqual(files, [["t.csv", "a;b\n1;2"]]);
});
