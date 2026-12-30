import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { recalculateWorkbook } from "../../excel_engine/src/formula-runtime.mjs";
import { translateFormula } from "../../excel_engine/src/formula-translator.mjs";
const root = resolve(import.meta.dirname, "..");

test("le Studio n'a plus de moteur de formules ni de table de traduction propres", () => {
  const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
  assert.match(main, /import \{ recalculateWorkbook \} from "\.\.\/\.\.\/excel_engine\/src\/formula-runtime\.mjs"/);
  assert.doesNotMatch(main, /Fonction \$\{fn\[1\]\} non prise en charge/);
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /import \{ translateFormula \} from "\.\.\/\.\.\/excel_engine\/src\/formula-translator\.mjs"/);
  assert.doesNotMatch(importer, /const known: Record<string, string>/);
});

test("le recalcul du Studio exécute les fonctions que le traducteur annonce (SUMIF, VLOOKUP, dates, texte)", () => {
  const cell = (value: unknown) => ({ value, type: typeof value === "number" ? "n" : "s" });
  const f = (formula: string) => ({ value: { value: null, formula }, type: "n" });
  const sheets = [{ name: "S", cells: { A1: cell("x"), A2: cell("y"), B1: cell(3), B2: cell(4),
    D1: f('=SUMIF(A1:A2,"y",B1:B2)'), D2: f('=VLOOKUP("x",A1:B2,2,FALSE)'), D3: f("=DATE(2024,3,15)"), D4: f('=UPPER(TRIM("  ab "))') } }];
  assert.deepEqual(recalculateWorkbook(sheets), []);
  const v = (a: string) => ((sheets[0].cells as Record<string, { value: { calculatedValue: unknown } }>)[a]).value.calculatedValue;
  assert.deepEqual([v("D1"), v("D2"), v("D3"), v("D4")], [4, 3, 45366, "AB"]);
  assert.equal(translateFormula('=SUMIF(A1:A2,"y",B1:B2)').executable, true);
  assert.equal(translateFormula("=FILTER(A1:A2,A1:A2>1)").executable, false);
});
