import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { validateLibrary } from "../src/model/libraries.ts";

for (const id of ["golib", "numlib", "uuid", "randomy", "fichiers", "batterie"]) {
  test(`examples/Library/${id} : le script s'exécute`, () => {
    const url = new URL(`../../examples/Library/${id}/exemple-${id}.berkios.json`, import.meta.url);
    assert.ok(existsSync(url));
    const project = JSON.parse(readFileSync(url, "utf8"));
    setActiveLibraries(project.libraries.map((l: unknown) => validateLibrary(l).library!), (n) => resolveScriptCommand(n) !== undefined);
    const values = new Map<string, string>();
    const host = { has: (r: string) => r.startsWith("$") || r === "resultat", get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility() {}, notify() {}, open() {}, battery() {}, device() {} } as unknown as ScriptHost;
    try {
      const result = runComponentScriptSource(project.widgets[0].script.source, "click", host);
      // La batterie n'existe que dans l'application Flutter : seul le script doit être reconnu.
      if (id !== "batterie") { assert.equal(result.ok, true, result.error); assert.ok(values.get("resultat")); }
      else assert.doesNotMatch(result.error ?? "", /Commande inconnue/);
    } finally { clearActiveLibraries(); }
  });
}
