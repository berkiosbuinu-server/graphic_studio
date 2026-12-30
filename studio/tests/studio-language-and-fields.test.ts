import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("le Studio expose un sélecteur de langue persistant indépendant du projet", () => {
  for (const marker of ["studio-language-select", "STUDIO_LANGUAGE_KEY", "localStorage.setItem(STUDIO_LANGUAGE_KEY", '"fr", "en", "es", "sw", "ar"', "applyStudioLanguage()", 'document.documentElement.dir = studioLanguage === "ar" ? "rtl" : "ltr"']) {
    assert.ok(source.includes(marker), `prise en charge multilingue manquante : ${marker}`);
  }
});

test("la catégorie des champs est visible par défaut et tous les 25 champs restent dans le catalogue", () => {
  assert.match(source, /new Set<string>\(\["Entrées & formulaires"\]\)/);
  const fields = COMPONENT_CATALOG.filter((item) => item.category === "Entrées & formulaires");
  assert.equal(fields.length, 25);
  assert.ok(fields.every((item) => item.id.startsWith("input.")));
  assert.match(source, /catalog-available-only/);
});

test("les traductions couvrent les principales catégories du catalogue", () => {
  for (const marker of ["Inputs & forms", "Entradas y formularios", "Ingizo na fomu", "المدخلات والنماذج", "All categories", "Expand all"]) {
    assert.ok(source.includes(marker), `traduction manquante : ${marker}`);
  }
});
