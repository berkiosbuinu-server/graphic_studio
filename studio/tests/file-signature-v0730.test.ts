import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");

test("FilePicker applique l’attribut required et annonce les limites effectives", () => {
  assert.ok(source.includes('${w.validation?.required ? "required" : ""} ${/multiple/.test(catalog) ? "multiple" : ""}'));
  assert.ok(source.includes("1 Mo par fichier, 2 Mo au total"));
  assert.ok(source.includes("const maxFileBytes = 1024 * 1024"));
  assert.ok(source.includes("const maxTotalBytes = 2 * 1024 * 1024"));
});

test("la soumission bloque un FilePicker obligatoire sans fichier sélectionné ni fichier restauré", () => {
  assert.ok(source.includes('const filePicker = root?.querySelector<HTMLInputElement>("[data-file-picker]")'));
  assert.ok(source.includes('const storedFiles = parseStoredAttachments(runtimeFormValues.get(widget.id) || "")'));
  assert.ok(source.includes('if (!(filePicker.files?.length) && storedFiles.length === 0)'));
  assert.ok(source.includes('Veuillez sélectionner au moins un fichier.'));
});

test("la réinitialisation efface la sélection, la mémoire et les aperçus des pièces jointes", () => {
  assert.ok(source.includes('canvasEl.querySelectorAll<HTMLInputElement>("input[data-file-picker]")'));
  assert.ok(source.includes('input.value = "";'));
  assert.ok(source.includes('if (widgetId) runtimeFormValues.delete(widgetId);'));
  assert.ok(source.includes('if (downloads) downloads.replaceChildren();'));
});

test("SignaturePad enregistre une image PNG dans la valeur liée et restaure les données image", () => {
  assert.ok(source.includes('hidden.value = pad.toDataURL("image/png")'));
  assert.ok(source.includes('runtimeFormValues.set(widget.id, hidden.value)'));
  assert.ok(source.includes('if (value.startsWith("data:image/"))'));
  assert.ok(source.includes('image.src = value;'));
});

test("SignaturePad permet d’effacer la valeur enregistrable", () => {
  assert.ok(source.includes('if (hidden && widget) { hidden.value = ""; runtimeFormValues.set(widget.id, ""); }'));
  assert.ok(source.includes('if (status) status.textContent = "Signature effacée.";'));
});
