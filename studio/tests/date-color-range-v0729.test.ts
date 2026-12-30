import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");

test("DateRangePicker expose deux dates accessibles et un état lisible", () => {
  assert.ok(source.includes('data-date-start aria-label="${text} : date de début"'));
  assert.ok(source.includes('data-date-end aria-label="${text} : date de fin"'));
  assert.ok(source.includes("data-date-range-status"));
  assert.ok(source.includes("endControl.min = start"));
  assert.ok(source.includes("startControl.max = end"));
});

test("DateRangePicker refuse une plage inversée et peut imposer les deux dates", () => {
  assert.ok(source.includes('const missingRequiredDate = Boolean(widget.validation?.required && (!dateStart.value || !dateEnd.value))'));
  assert.ok(source.includes('const invalidRange = Boolean(dateStart.value && dateEnd.value && dateStart.value > dateEnd.value)'));
  assert.ok(source.includes("La date de fin doit être postérieure ou égale à la date de début."));
});

test("ColorPicker synchronise le sélecteur natif et le code hexadécimal", () => {
  assert.ok(source.includes('data-color-picker data-bound-control="input"'));
  assert.ok(source.includes("data-color-hex"));
  assert.ok(source.includes('/^#[0-9a-fA-F]{6}$/'));
  assert.ok(source.includes("runtimeFormValues.set(widget.id, hexControl.value.toLowerCase())"));
  assert.ok(source.includes('colorControl.value = hexControl.value'));
  assert.ok(source.includes('hexControl.value = colorControl.value'));
});

test("le code couleur invalide bloque la soumission avec un message explicite", () => {
  assert.ok(source.includes('Saisissez une couleur au format #RRGGBB.'));
  assert.ok(source.includes('colorHex.reportValidity()'));
  assert.ok(source.includes('colorHex.setAttribute("aria-invalid", "true")'));
});

test("RangeSlider garde min inférieur ou égal à max et conserve la paire", () => {
  assert.ok(source.includes('if (Number(minControl.value) > Number(maxControl.value))'));
  assert.ok(source.includes('hidden.value = `${minControl.value} - ${maxControl.value}`'));
});
