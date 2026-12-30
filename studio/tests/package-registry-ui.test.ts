import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("le catalogue propose une action explicite pour charger le registre commun", () => {
  assert.match(main, /catalog-refresh-registry/);
  assert.match(main, /bridgePost\("\/api\/packages\/registry"/);
  assert.match(main, /validatePackageRegistry\(response\.data\)/);
});

test("les composants externes sont identifiés et restent non ajoutables sans adaptateur", () => {
  assert.match(catalog, /externalPackageId\?/);
  assert.match(main, /externalPackageId: component\.packageId/);
  assert.match(main, /disabled aria-disabled=/);
  assert.match(main, /adaptateur de rendu requis avant utilisation/);
});

test("les extensions exposent leurs cibles et ont un style de catalogue distinct", () => {
  assert.match(main, /externalTargets: component\.targets/);
  assert.match(main, /Extensions externes/);
  assert.match(styles, /\.component-external/);
});


test("le catalogue peut installer un paquet signé via le Bridge sans utiliser prompt", () => {
  assert.match(main, /catalog-install-package/);
  assert.match(main, /bridgePost\("\/api\/packages\/install"/);
  assert.match(main, /requestPackageInstallDetails/);
  assert.doesNotMatch(main, /window\.prompt\s*\(/);
});
