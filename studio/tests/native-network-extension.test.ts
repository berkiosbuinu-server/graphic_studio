import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveProjectExtensions, validateExtensionManifest } from "../../bridge/extensions.mjs";

test("l’extension réseau native est valide et ajoute sa dépendance uniquement si utilisée", async () => {
  const raw = JSON.parse(await readFile(new URL("../../bridge/extensions/network.status/berkios-extension.json", import.meta.url), "utf8"));
  const checked = validateExtensionManifest(raw);
  assert.equal(checked.ok, true);
  if (!checked.ok) return;
  const unused = resolveProjectExtensions({ widgets: [{ type: "label" }] }, [checked.manifest], "flutter");
  assert.equal(unused.extensions.length, 0);
  const used = resolveProjectExtensions({ widgets: [{ type: "networkstatus" }] }, [checked.manifest], "flutter");
  assert.equal(used.extensions[0]?.id, "network.status");
  assert.equal(used.dependencies.connectivity_plus, "^6.1.4");
});

test("l’adaptateur réseau expose l’état initial, les changements et l’annulation du flux", async () => {
  const adapter = await readFile(new URL("../../bridge/extensions/network.status/flutter/adapter.dart", import.meta.url), "utf8");
  assert.match(adapter, /checkConnectivity\(\)/);
  assert.match(adapter, /onConnectivityChanged/);
  assert.match(adapter, /_subscription\?\.cancel\(\)/);
  assert.match(adapter, /ne garantit pas l’accès à Internet/);
});
