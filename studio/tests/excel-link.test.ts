import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject, serializeProject, sanitizeExcelLink } from "../src/model/project.ts";

test("sanitizeExcelLink : valeurs par défaut sûres", () => {
  assert.deepEqual(sanitizeExcelLink({ path: "C:\\a\\b.xlsx" }), { path: "C:\\a\\b.xlsx", transport: "auto", allowWrite: false });
  assert.equal(sanitizeExcelLink({ path: "" }), undefined);
  assert.equal(sanitizeExcelLink("x"), undefined);
  assert.equal(sanitizeExcelLink({ path: "a.xlsx", transport: "bizarre", allowWrite: "oui" })?.transport, "auto");
  assert.equal(sanitizeExcelLink({ path: "a.xlsx", allowWrite: "oui" })?.allowWrite, false);
});

test("le classeur lié survit à la sauvegarde et au rechargement du projet", () => {
  const p = createEmptyProject("excel");
  p.excelLink = { path: "C:\\Classeurs\\ventes.xlsx", transport: "file", allowWrite: true, verifiedAt: "2026-11-16T10:00:00.000Z" };
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (back.ok) assert.deepEqual(back.project.excelLink, p.excelLink);
});
