import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";

const forms = COMPONENT_CATALOG.filter((item) => item.category === "Entrées & formulaires");

test("audit v0.7.32 couvre les 25 composants avec statuts et identifiants uniques", () => {
  assert.equal(forms.length, 25);
  assert.equal(new Set(forms.map((item) => item.id)).size, 25);
  assert.ok(forms.every((item) => ["ready", "preview", "planned"].includes(item.status)));
  assert.equal(forms.filter((item) => item.status === "ready").length, 25);
  assert.equal(forms.filter((item) => item.status === "preview").length, 0);
});

test("les 25 composants de formulaires sont prêts dans le catalogue Studio", () => {
  const byId = new Map(forms.map((item) => [item.id, item]));
  for (const id of ["input.checkboxgroup", "input.searchable.select", "input.tags.chips"]) assert.equal(byId.get(id)?.status, "ready", `${id} doit être prêt côté générateur`);
  for (const id of ["input.champ.code.postal", "input.daterangepicker", "input.colorpicker", "input.rangeslider", "input.filepicker", "input.signaturepad"]) assert.equal(byId.get(id)?.status, "ready", `${id} doit être prêt côté Studio`);
});

test("le rapport d'audit contient chaque identifiant du catalogue", async () => {
  const report = await readFile(new URL("../../docs/AUDIT_COMPOSANTS_FORMULAIRES_v0.7.32.md", import.meta.url), "utf8");
  for (const item of forms) assert.ok(report.includes(`\`${item.id}\``), `rapport incomplet : ${item.id}`);
  assert.ok(report.includes("Windows, navigateur et Android"));
});

test("les marqueurs de rendu spécialisés testés précédemment sont toujours présents", async () => {
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of [
    "data-composite-option", "data-option-filter", "data-tags-select", "data-date-start",
    "data-date-end", 'type="color"', 'type="range"', 'type="file"',
    "data-signature-pad", "restoreSignaturePads", "data-range-min", "data-range-max",
  ]) assert.ok(source.includes(marker), `marqueur de rendu manquant : ${marker}`);
});
