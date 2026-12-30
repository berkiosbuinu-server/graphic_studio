// Accueil obligatoire au démarrage, accueil style Android Studio, pied du Studio et onglet Design.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RIBBON_TABS, normalizeLayout } from "../src/model/layout.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const welcome = readFileSync(new URL("../src/welcome.ts", import.meta.url), "utf8");

test("l'accueil s'affiche toujours au démarrage, sans mémoriser qu'il a été fermé", () => {
  assert.doesNotMatch(main, /WELCOME_KEY/);
  assert.match(main, /function showWelcome\(\) \{\s*setWelcomeVisible\(true\);\s*\}/);
  assert.match(main, /addWelcomeScreen\(\);\s*showWelcome\(\);/);
});

test("l'accueil place les modes de programmation dans une barre latérale et les projets récents à droite", () => {
  assert.match(welcome, /<aside class="hm-side"[\s\S]*data-start="excel"[\s\S]*data-start="standalone"[\s\S]*data-start="client-server"[\s\S]*data-hm="code"[\s\S]*<\/aside>/);
  assert.match(welcome, /<div class="hm-content">[\s\S]*data-hm="new"[\s\S]*data-hm="open-folder"[\s\S]*data-hm="import"[\s\S]*id="hm-recent-list"/);
});

test("la barre de titre du Studio n'affiche plus le logo BERKIOS GRAPHIC", () => {
  const titlebar = main.slice(main.indexOf('<header class="titlebar">'), main.indexOf("</header>", main.indexOf('<header class="titlebar">')));
  assert.doesNotMatch(titlebar, /brand-mark|class="brand"/);
  assert.doesNotMatch(titlebar, /id="save-state"/);
});

test("l'état de sauvegarde est dans le pied du Studio", () => {
  const footer = main.slice(main.indexOf('<footer class="studio-footer"'), main.indexOf("</footer>", main.indexOf('<footer class="studio-footer"')));
  assert.match(footer, /id="save-state"/);
});

test("le ruban possède un onglet Design et la disposition l'accepte", () => {
  assert.ok(RIBBON_TABS.includes("design"));
  assert.match(main, /data-ribbon="design"[^>]*>Design</);
  assert.match(main, /data-panel="design"/);
  assert.equal(normalizeLayout({ ribbonTab: "design" }).ribbonTab, "design");
});

test("le ruban possède un onglet Aide qui affiche docs.berkios.online dans le Studio", () => {
  assert.ok(RIBBON_TABS.includes("help"));
  assert.match(main, /data-ribbon="help"[^>]*>Aide</);
  assert.match(main, /data-panel="help"/);
  assert.match(main, /const DOCS_URL = "https:\/\/docs\.berkios\.online"/);
  assert.match(main, /<iframe id="help-frame"/);
  assert.equal(normalizeLayout({ ribbonTab: "help" }).ribbonTab, "home", "l'onglet Aide n'est pas restauré au démarrage");
});

test("la version du Studio est celle du projet", async () => {
  const { readFileSync } = await import("node:fs");
  const root = new URL("../../", import.meta.url);
  const version = readFileSync(new URL("VERSION.txt", root), "utf8").trim();
  assert.equal(JSON.parse(readFileSync(new URL("studio/package.json", root), "utf8")).version, version);
  assert.match(main, new RegExp(`const STUDIO_VERSION = "${version.replace(/\./g, "\\.")}"`));
});
