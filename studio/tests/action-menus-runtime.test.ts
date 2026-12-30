import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("le menu déroulant est un bouton et ouvre les options en aperçu", () => {
  assert.match(catalog, /"name": "Menu déroulant d'actions groupées \(DropdownButton\)"[\s\S]*?"base": "button"/);
  assert.match(main, /button\?\.componentId === "layout\.dropdownbutton"/);
  assert.match(main, /openActionMenu\(button, element\)/);
});

test("le menu contextuel est déclenché au clic droit et bloque le menu du navigateur", () => {
  assert.match(main, /canvasEl\.addEventListener\("contextmenu"/);
  assert.match(main, /event\.preventDefault\(\);\s*openActionMenu\(widget, element!/);
});

test("les options de menu gèrent les URL, composants cibles et interfaces", () => {
  assert.match(main, /target\.startsWith\("#"\)/);
  assert.match(main, /target\.startsWith\("@"\)/);
  assert.match(main, /new URL\(target\)/);
  assert.match(main, /data-action-menu-item/);
});

test("les menus ont un style accessible et une variante sombre", () => {
  assert.match(css, /\.runtime-action-menu/);
  assert.match(css, /#canvas\.runtime-theme-dark \.runtime-action-menu/);
});
