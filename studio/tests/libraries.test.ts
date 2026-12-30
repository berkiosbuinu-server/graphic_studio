import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseComponentScript, resolveScriptCommand } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, sanitizeLibraries, validateLibrary } from "../src/model/libraries.ts";

// Les mêmes cas servent de contrat au runtime Dart (conformance/libraries.json).
const fixture = JSON.parse(readFileSync(new URL("../../conformance/libraries.json", import.meta.url), "utf8"));
const activate = () => {
  const check = validateLibrary(fixture.library);
  assert.equal(check.ok, true, check.errors.join("\n"));
  setActiveLibraries([check.library!], (n) => resolveScriptCommand(n) !== undefined);
};

test("les macros d'une bibliothèque se développent en commandes intégrées (cas partagés avec Dart)", () => {
  activate();
  try {
    for (const c of fixture.cases) {
      const parsed = parseComponentScript(c.script);
      if (c.diagnostic) { assert.ok(parsed.diagnostics.some((d) => d.message.includes(c.diagnostic)), `${c.script} → ${JSON.stringify(parsed.diagnostics)}`); continue; }
      assert.deepEqual(parsed.diagnostics, [], c.script);
      assert.deepEqual((parsed.handlers.click ?? []).map((s) => [s.command, s.args, s.quoted]), c.expect, c.script);
    }
  } finally { clearActiveLibraries(); }
});

test("sans bibliothèque active, une commande de bibliothèque est inconnue", () => {
  clearActiveLibraries();
  assert.match(parseComponentScript("saluer \"Ada\"").diagnostics[0].message, /Commande inconnue/);
});

test("une commande intégrée n'est jamais remplacée ; le nom qualifié reste disponible", () => {
  const lib = structuredClone(fixture.library);
  lib.commands[2].names = ["message"];
  const check = validateLibrary(lib);
  const notes = setActiveLibraries([check.library!], (n) => resolveScriptCommand(n) !== undefined);
  try {
    assert.match(notes[0], /existe déjà/);
    assert.equal(parseComponentScript('message "ok"').handlers.click![0].args[0], "ok");
    assert.equal(parseComponentScript('systeme.message "Ada"').handlers.click![0].args[0], "Bonjour Ada !");
  } finally { clearActiveLibraries(); }
});

test("deux bibliothèques qui définissent le même nom rendent le nom court ambigu", () => {
  const a = validateLibrary(fixture.library).library!;
  const b = { ...structuredClone(fixture.library), id: "autre" };
  const notes = setActiveLibraries([a, validateLibrary(b).library!], (n) => resolveScriptCommand(n) !== undefined);
  try {
    assert.ok(notes.some((n) => n.includes("saluer") && n.includes("qualifié")));
    assert.match(parseComponentScript('saluer "Ada"').diagnostics[0].message, /Commande inconnue/);
    assert.deepEqual(parseComponentScript('autre.saluer "Ada"').diagnostics, []);
  } finally { clearActiveLibraries(); }
});

test("une bibliothèque ne peut pas utiliser une commande inconnue, une autre bibliothèque ni un en-tête d'événement", () => {
  const bad = (body: string[]) => validateLibrary({ ...structuredClone(fixture.library), commands: [{ ...fixture.library.commands[2], body }] });
  assert.equal(bad(["supprimer-disque"]).ok, false);
  assert.equal(bad(["quand clic", "message \"x\""]).ok, false);
  assert.equal(bad(["toutes les 100 ms", "message \"x\""]).ok, false);
  assert.equal(bad(["saluer \"x\""]).ok, false); // pas d'appel entre macros : pas de récursion possible
  assert.equal(bad(["message \"%5\""]).errors.some((e) => e.includes("%5")), true);
});

test("les permissions sont déduites des commandes utilisées et doivent être déclarées", () => {
  assert.deepEqual(inferPermissions(["requete \"https://x\" Z", "stocker a b"]).sort(), ["reseau", "stockage"]);
  const lib = structuredClone(fixture.library);
  lib.permissions = ["fichiers"]; // « presse-papiers » manque
  const check = validateLibrary(lib);
  assert.equal(check.ok, false);
  assert.ok(check.errors.some((e) => e.includes("presse-papiers")));
  lib.permissions = ["fichiers", "presse-papiers", "root"];
  assert.ok(validateLibrary(lib).errors.some((e) => e.includes("permission inconnue")));
});

test("sanitizeLibraries ignore les entrées invalides et garde une seule version par id", () => {
  const v2 = { ...structuredClone(fixture.library), version: "2.0.0" };
  const out = sanitizeLibraries([fixture.library, { id: "x" }, v2, 3]);
  assert.equal(out.length, 1);
  assert.equal(out[0].version, "2.0.0");
});

test("la bibliothèque officielle « systeme » est valide et ses quatre commandes se développent correctement", () => {
  const raw = JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/systeme.bkl", import.meta.url), "utf8"));
  const check = validateLibrary(raw);
  assert.equal(check.ok, true, check.errors.join("\n"));
  setActiveLibraries([check.library!], (n) => resolveScriptCommand(n) !== undefined);
  try {
    const run = (script: string) => { const p = parseComponentScript(script); assert.deepEqual(p.diagnostics, [], script); return (p.handlers.click ?? []).map((s) => [s.command, ...s.args]); };
    assert.deepEqual(run('copier-valeur Total'), [["clipboardcopy", "Total"], ["message", "Copié dans le presse-papiers"]]);
    assert.deepEqual(run('export-text "t.txt" Zone'), [["download", "t.txt", "Zone"]]);
    assert.deepEqual(run('guardar-valor "dernier" Zone'), [["store", "dernier", "Zone"]]);
    assert.deepEqual(run('restaurer-valeur "dernier" Zone'), [["recall", "dernier", "Zone"]]);
    assert.deepEqual(run('rudisha-thamani "dernier" Zone "vide"'), [["recall", "dernier", "Zone", "vide"]]);
    assert.ok(parseComponentScript('exporter-texte "a.txt"').diagnostics[0].message.startsWith("Syntaxe : exporter-texte"));
  } finally { clearActiveLibraries(); }
});
