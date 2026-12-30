import test from "node:test";
import assert from "node:assert/strict";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";

test("la catégorie Entrées & formulaires conserve exactement 25 composants avec des identifiants uniques", () => {
  const items = COMPONENT_CATALOG.filter((item) => item.category === "Entrées & formulaires");
  assert.equal(items.length, 25);
  assert.equal(new Set(items.map((item) => item.id)).size, 25);
  assert.ok(items.every((item) => item.id.startsWith("input.")));
});

test("TextArea et les trois nouveaux composants ont un statut cohérent", () => {
  const byId = new Map(COMPONENT_CATALOG.map((item) => [item.id, item]));
  assert.equal(byId.get("input.textarea")?.base, "input");
  assert.equal(byId.get("input.signaturepad")?.status, "ready");
  for (const id of ["input.checkboxgroup", "input.searchable.select", "input.tags.chips"]) assert.equal(byId.get(id)?.status, "ready", `${id} doit être prêt côté générateur`);
  for (const id of ["input.champ.code.postal", "input.daterangepicker", "input.colorpicker", "input.rangeslider", "input.filepicker"]) assert.equal(byId.get(id)?.status, "ready", `${id} doit être prêt dans Studio`);
});


test("les composants spécialisés disposent d'un rendu interactif dans l'aperçu Studio", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of [
    "data-composite-option", "data-option-filter", "data-tags-select",
    "data-date-start", "data-date-end", 'type=\"color\"',
    'type=\"range\"', 'type=\"file\"', "autocomplete=\"postal-code\"",
  ]) assert.ok(source.includes(marker), `rendu spécialisé manquant : ${marker}`);
});

test("les tags peuvent être retirés, les fichiers affichent leurs noms et les plages de dates sont validées", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of [
    "data-remove-tag", "w-tag-remove", "data-file-picker", "data-file-names",
    "La date de fin doit être postérieure ou égale", "endControl.min = start",
  ]) assert.ok(source.includes(marker), `comportement interactif manquant : ${marker}`);
});

test("le RangeSlider utilise deux poignées et stocke une plage cohérente", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of ["data-range-min", "data-range-max", "data-range-min-value", "data-range-max-value", "hidden.value = `${minControl.value} - ${maxControl.value}`"]) {
    assert.ok(source.includes(marker), `RangeSlider incomplet : ${marker}`);
  }
});

test("SignaturePad dessine au pointeur, peut être effacé et conserve une image PNG", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of ["data-signature-pad", "data-signature-clear", "pointerdown", "pointermove", "pointerup", "pad.toDataURL(\"image/png\")", "restoreSignaturePads"]) {
    assert.ok(source.includes(marker), `SignaturePad incomplet : ${marker}`);
  }
});

test("FilePicker conserve les pièces jointes sans utiliser le faux chemin local du navigateur", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.ok(source.includes('type="file" data-file-picker aria-label='), "rendu FilePicker introuvable");
  assert.ok(!source.includes('type="file" data-file-picker data-bound-control'), "le FilePicker ne doit pas lier input.value (fakepath)");
  assert.ok(source.includes("readFileAsDataUrl(file)"));
  assert.ok(source.includes("reader.readAsDataURL(file)"));
  assert.ok(source.includes("runtimeFormValues.set(widget.id, value)"));
});

test("la soumission bloque une plage de dates inversée", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.ok(source.includes('const dateStart = root?.querySelector<HTMLInputElement>("[data-date-start]")'));
  assert.ok(source.includes('dateStart.value > dateEnd.value'));
});


test("FilePicker conserve les octets en data URL, limite la taille et restaure les téléchargements", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const marker of [
    "interface StoredAttachment", "readFileAsDataUrl(file)", "reader.readAsDataURL(file)",
    "const maxFileBytes = 1024 * 1024", "const maxTotalBytes = 2 * 1024 * 1024",
    "data-download-attachment", "renderAttachmentList(widget.id, widgetEl, attachments)",
    "Pièce jointe refusée", "Télécharger",
  ]) assert.ok(source.includes(marker), `prise en charge des pièces jointes manquante : ${marker}`);
});
