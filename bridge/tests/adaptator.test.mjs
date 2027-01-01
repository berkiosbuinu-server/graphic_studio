import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADAPT_CSS, isWideCell } from "../adaptator/site.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("les copies de l'adaptateur Dart sont identiques à la source", () => {
  const source = read("../adaptator/berkios_adaptator.dart");
  for (const copy of ["../../berkios-installer/berkios_installer/client/berkios_adaptator.dart", "../../runtime_flutter/berkios_client/lib/src/berkios_adaptator.dart"]) {
    assert.equal(read(copy), source, copy);
  }
});

test("site : les petits composants restent côte à côte", () => {
  assert.equal(isWideCell(120, false), false);
  assert.equal(isWideCell(300, false), true);
  assert.equal(isWideCell(100, true), true);
  assert.ok(ADAPT_CSS.includes(".cell.wide{flex-basis:100%"));
});
