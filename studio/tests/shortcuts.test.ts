import { test } from "node:test";
import assert from "node:assert/strict";
import { cloneItems, isBrowserShortcut } from "../src/shortcuts.ts";

const keys = (key: string, extra = {}) => ({ key, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...extra });

test("bloque les raccourcis du navigateur sans gêner la saisie", () => {
  for (const k of ["s", "p", "f", "d", "+", "0"]) assert.ok(isBrowserShortcut(keys(k), false), k);
  assert.ok(isBrowserShortcut(keys("a"), false));
  assert.equal(isBrowserShortcut(keys("a"), true), false);
  assert.equal(isBrowserShortcut(keys("v"), false), false);
});

test("copie : nouveaux identifiants et hébergement conservé", () => {
  const base = { x: 0, y: 0, width: 10, height: 10, style: {} };
  const items: any[] = [{ ...base, id: "p", name: "p" }, { ...base, id: "c", name: "c", hostId: "p" }];
  let n = 0;
  const [p, c] = cloneItems(items, items, 16, { width: 100, height: 100 }, () => `n${++n}`, (name) => `${name}2`);
  assert.equal(c.hostId, p.id);
  assert.equal(p.x, 16);
});
