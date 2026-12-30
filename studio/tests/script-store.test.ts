// Portée de mémorisation par projet dans l'aperçu (v0.7.100) : plus de partage de « stocker / lire » entre projets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCRIPT_STORE_PREFIX, scriptStoreKey, scriptStoreScope } from "../src/model/script-store.ts";

test("deux projets enregistrés ont deux portées, donc deux clés différentes pour la même clé de script", () => {
  const a = scriptStoreScope("p_1", "Notes"), b = scriptStoreScope("p_2", "Notes");
  assert.notEqual(a, b);
  assert.notEqual(scriptStoreKey(a, "fs:i:"), scriptStoreKey(b, "fs:i:"));
});

test("un projet non enregistré utilise son nom ; l'enregistrement (identifiant) change de portée, le renommage non", () => {
  assert.notEqual(scriptStoreScope("", "Notes"), scriptStoreScope("", "Agenda"));
  assert.equal(scriptStoreScope(null, "Notes"), scriptStoreScope(undefined, "  Notes  "));
  assert.equal(scriptStoreScope("p_1", "Ancien nom"), scriptStoreScope("p_1", "Nouveau nom"), "le renommage d'un projet enregistré garde ses données");
  assert.notEqual(scriptStoreScope("", "Notes"), scriptStoreScope("p_1", "Notes"));
  assert.equal(scriptStoreScope("", ""), scriptStoreScope(undefined, undefined), "nom vide = « Projet sans nom »");
});

test("la portée ne contient jamais « : » : impossible de confondre un projet avec une clé de script", () => {
  for (const [id, name] of [["a:b", ""], ["", "a:b"], ["p_1", "x:y:z"], ["id:", "nom:"]] as const) assert.ok(!scriptStoreScope(id, name).includes(":"), `${id}/${name}`);
  assert.notEqual(scriptStoreKey(scriptStoreScope("a", ""), "b:c"), scriptStoreKey(scriptStoreScope("a:b", ""), "c"));
  assert.notEqual(scriptStoreScope("a:b", ""), scriptStoreScope("a", "b"));
});

test("préfixe v2 : les anciennes clés partagées « v1 » ne sont jamais relues", () => {
  assert.equal(SCRIPT_STORE_PREFIX, "berkios.script.store.v2:");
  const key = scriptStoreKey(scriptStoreScope("p_1", "N"), "cle");
  assert.ok(key.startsWith(SCRIPT_STORE_PREFIX) && !key.startsWith("berkios.script.store.v1:"));
});

test("l'aperçu du Studio (main.ts) passe par la portée pour stocker, lire et oublier", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.ok(!main.includes("SCRIPT_STORE_PREFIX +"), "plus de clé globale concaténée à la main");
  assert.equal((main.match(/scriptStoreKeyOf\(key\)/g) ?? []).length, 3, "store, recall et forget");
  assert.match(main, /scriptStoreScope\(currentProjectId, project\.name\)/);
});

test("simulation : deux projets dans le même navigateur ne voient pas les mêmes valeurs", () => {
  const storage = new Map<string, string>();
  const host = (scope: string) => ({ store: (k: string, v: string) => storage.set(scriptStoreKey(scope, k), v), recall: (k: string) => storage.get(scriptStoreKey(scope, k)) ?? null });
  const p1 = host(scriptStoreScope("p_1", "Notes")), p2 = host(scriptStoreScope("p_2", "Notes"));
  p1.store("fs:e:rapports", "!d");
  assert.equal(p1.recall("fs:e:rapports"), "!d"); assert.equal(p2.recall("fs:e:rapports"), null);
});
