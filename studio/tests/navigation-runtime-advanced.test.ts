import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("navigation précédente et suivante sont des composants catalogués", () => {
  assert.match(catalog, /"id": "navigation\.back"/);
  assert.match(catalog, /"id": "navigation\.forward"/);
  assert.match(main, /button\.componentId === "navigation\.back"/);
  assert.match(main, /button\.componentId === "navigation\.forward"/);
});

test("les composants de navigation rendent des destinations d’interfaces interactives", () => {
  assert.match(main, /data-nav-interface=/);
  assert.match(main, /function navigateRuntimeToInterface/);
  assert.match(main, /function navigateRuntimeHistory/);
  assert.match(main, /navigation\.breadcrumb\.trail/);
  assert.match(main, /navigation\.tabbar/);
});

test("styles dédiés aux onglets, fil d’Ariane et menu latéral présents", () => {
  assert.match(css, /\.w-navigation-sidebar/);
  assert.match(css, /\.w-breadcrumb/);
  assert.match(css, /\.w-navigation-items/);
});
