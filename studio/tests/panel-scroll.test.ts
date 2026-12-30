import { test } from "node:test";
import assert from "node:assert/strict";
import { adoptChildren, overflowCss } from "../src/model/panel-scroll.ts";

test("le panneau rattache les composants posés sur lui", () => {
  const panel = { id: "p", type: "panel", x: 0, y: 0, width: 200, height: 400 };
  const inside: any = { id: "a", type: "button", x: 10, y: 20 };
  const outside: any = { id: "b", type: "button", x: 300, y: 20 };
  adoptChildren(panel as any, [panel as any, inside, outside]);
  assert.equal(inside.hostId, "p");
  assert.equal(outside.hostId, undefined);
});

test("chaque sens n'ouvre que son axe", () => {
  assert.match(overflowCss("vertical"), /overflow-x:hidden;overflow-y:auto/);
  assert.match(overflowCss("horizontal"), /overflow-x:auto;overflow-y:hidden/);
});
