import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/model/component-catalog.ts", import.meta.url), "utf8");

test("les barres et menus latéraux ouvrent les options configurées", () => {
  assert.match(main, /button\?\.componentId === "layout\.navbar"/);
  assert.match(main, /button\?\.componentId === "layout\.sidebarmenu"/);
  assert.match(main, /runtime-action-menu-horizontal/);
  assert.match(main, /runtime-action-menu-sidebar/);
});

test("les panneaux peuvent être réduits puis restaurés", () => {
  assert.match(main, /button\?\.componentId === "layout\.minimize"/);
  assert.match(main, /runtime-minimized/);
  assert.match(css, /\.widget\.runtime-minimized/);
});

test("un composant peut basculer entre taille normale et plein écran", () => {
  assert.match(main, /button\?\.componentId === "layout\.maximize"/);
  assert.match(main, /runtime-maximized/);
  assert.match(css, /\.widget\.runtime-maximized/);
});


test("les menus de navigation reçoivent les interfaces et exposent leurs options dans l’inspecteur", () => {
  assert.match(main, /w\.options = project\.interfaces\.map\(\(iface\) => `\$\{iface\.name\}\|@\$\{iface\.id\}`\)/);
  assert.match(main, /OPTIONS DU MENU/);
  assert.match(main, /data-f="optionsText"/);
  assert.match(catalog, /"id": "layout\.navbar"/);
  assert.match(catalog, /"id": "layout\.sidebarmenu"/);
});
