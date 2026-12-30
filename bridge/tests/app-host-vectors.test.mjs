import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildVectors } from "../runtime/dart_tests/tool/gen-app-host-vectors.mjs";

test("les vecteurs de conformité de l'hôte Dart correspondent à l'hôte JS de référence", async () => {
  const file = new URL("../runtime/dart_tests/test/app_host_vectors.json", import.meta.url);
  const fresh = `${JSON.stringify(await buildVectors(), null, 1)}\n`;
  assert.equal(await readFile(file, "utf8"), fresh, "régénérer : node bridge/runtime/dart_tests/tool/gen-app-host-vectors.mjs");
});

test("les vecteurs couvrent le cycle de vie, les événements et les erreurs", async () => {
  const { vectors } = await buildVectors();
  assert.ok(vectors.length >= 5);
  assert.ok(vectors.some((v) => v.results.some((r) => "error" in r)), "au moins un cas d'erreur");
  assert.ok(vectors.some((v) => v.afterStop), "un arrêt vérifié");
});
