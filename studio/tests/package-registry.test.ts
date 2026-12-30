import test from "node:test";
import assert from "node:assert/strict";
import { externalCatalogComponents, validatePackageRegistry } from "../src/model/package-registry.ts";
const valid = { format: "berkios-package-registry/1", count: 1, packages: [{ format: "berkios-package/1", id: "ui.controls", version: "1.2.0", kind: "component", title: "Contrôles UI", targets: ["web", "windows"], dependencies: {}, components: [{ id: "ui.controls.datepicker", title: "Sélecteur de date", properties: [{ name: "label", type: "string" }], events: ["changed"] }] }] };
test("valide le contrat du registre commun", () => { const r = validatePackageRegistry(valid); assert.equal(r.ok, true); });
test("refuse les paquets dupliqués", () => { const r = validatePackageRegistry({ ...valid, packages: [...valid.packages, ...valid.packages], count: 2 }); assert.equal(r.ok, false); });
test("convertit les composants déclaratifs en entrées de catalogue sans exécuter de code", () => { const r = validatePackageRegistry(valid); assert.equal(r.ok, true); if (r.ok) { const items = externalCatalogComponents(r.registry); assert.equal(items[0].packageId, "ui.controls"); assert.equal(items[0].events[0], "changed"); } });
