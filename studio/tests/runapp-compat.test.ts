import test from "node:test";
import assert from "node:assert/strict";
import { compatSummaryLines, fetchCompatReport, type CompatReport } from "../src/runapp.ts";

const report: CompatReport = {
  ready: false,
  summary: { procedures: 3, ok: 1, partial: 1, unsupported: 1, formula_functions_unsupported: 1 },
  procedures: [
    { module: "M1", name: "A", status: "ok", issues: [] },
    { module: "M1", name: "B", status: "partial", issues: [{ severity: "warning", code: "COSMETIC_IGNORED", message: "propriété ignorée" }] },
    { module: "M2", name: "C", status: "unsupported", issues: [{ severity: "error", code: "SANDBOX_FORBIDDEN", message: "Shell interdit" }, { severity: "error", code: "X", message: "autre" }] },
  ],
  formulas: { unsupported: [{ function: "BESSELJ", count: 2 }] },
};

test("le résumé place les procédures non prises en charge en premier", () => {
  const { headline, lines } = compatSummaryLines(report);
  assert.match(headline, /1 procédure\(s\) non prise\(s\) en charge/);
  assert.match(lines[0], /^✗ M2\.C — Shell interdit \(\+1\)/);
  assert.match(lines[1], /^△ M1\.B/);
  assert.match(lines[2], /BESSELJ/);
});

test("fetchCompatReport renvoie null si le Bridge refuse ou échoue", async () => {
  assert.equal(await fetchCompatReport(async () => ({ ok: false, data: {} }), {}), null);
  assert.equal(await fetchCompatReport(async () => { throw new Error("x"); }, {}), null);
  assert.deepEqual(await fetchCompatReport(async () => ({ ok: true, data: report as any }), {}), report);
});
