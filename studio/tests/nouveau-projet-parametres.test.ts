// « Nouveau projet » (menu Fichier, Ctrl+N) ouvre « Paramètres du projet » ; l'accueil propose « Créer un site web ».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWebsiteProject } from "../src/model/project.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const welcome = readFileSync(new URL("../src/welcome.ts", import.meta.url), "utf8");

test("le bouton « Nouveau projet » ouvre les paramètres du projet au lieu de créer un projet vide", () => {
  const handler = main.slice(main.indexOf('$("#btn-new").addEventListener'), main.indexOf("const isZipName"));
  assert.match(handler, /openProjectSettings\(startMode\)/);
  assert.doesNotMatch(handler, /loadProject\(createEmptyProject/);
});

test("Ctrl+N déclenche « Nouveau projet »", () => {
  assert.match(main, /mod && key === "n" && !e\.shiftKey && !e\.altKey/);
  assert.match(main, /id="menu-new" type="button" title="Nouveau projet \(Ctrl\+N\)"/);
});

test("« Nouveau projet vierge » de l'accueil ouvre aussi les paramètres du projet", () => {
  assert.match(main, /case "new": if \(!requireAccount\(\)\) return; openProjectSettings\("standalone"\)/);
});

test("l'accueil propose de créer un site web (barre latérale et actions rapides)", () => {
  assert.match(welcome, /export type StartMode = "excel" \| "standalone" \| "client-server" \| "website"/);
  assert.equal((welcome.match(/data-start="website"/g) ?? []).length, 2);
  assert.match(welcome, /Créer un site web/);
});

test("le mode site web a ses paramètres et sa création dédiés", () => {
  assert.match(main, /NOUVEAU PROJET · SITE WEB/);
  assert.match(main, /mode === "website" \? createWebsiteProject\(\)/);
});

test("un projet de site web cible le Web et contient une page d'accueil", () => {
  const p = createWebsiteProject();
  assert.deepEqual(p.targets, ["web"]);
  assert.equal(p.mode, "standalone");
  assert.equal(p.interfaces?.[0]?.name, "Accueil");
  assert.equal(p.interfaces?.[0]?.kind, "page");
  assert.ok(p.widgets.length >= 2);
});

test("un projet site web est marqué « site-web » avec des propriétés PWA par défaut désactivées", async () => {
  const { isWebsiteProject, normalizeWebsiteSettings, parseProject, serializeProject } = await import("../src/model/project.ts");
  const p = createWebsiteProject();
  assert.equal(isWebsiteProject(p), true);
  assert.equal(p.website?.pwa.enabled, false);
  const again = parseProject(JSON.parse(serializeProject(p)));
  assert.equal(again.ok && again.project.architecture, "site-web");
  assert.equal(again.ok && again.project.website?.pwa.display, "standalone");
  assert.deepEqual(normalizeWebsiteSettings({ siteUrl: "javascript:x", pwa: { themeColor: "red", display: "x", enabled: true } }).pwa, { enabled: true, shortName: "", display: "standalone", orientation: "any", themeColor: "#1f6feb", backgroundColor: "#ffffff", offline: true });
});

test("les propriétés du projet d'un site web n'affichent que le site et la PWA", () => {
  const panel = main.slice(main.indexOf("function websiteProjectPanel()"), main.indexOf("function projectPanel()"));
  for (const keep of ["web:siteUrl", "pwa:enabled", "pwa:themeColor", "pwa:offline", 'data-p="mainInterfaceId"', 'data-p="primaryLanguage"']) assert.ok(panel.includes(keep), keep);
  for (const drop of ["androidPackageId", "splashScreen", "codeLanguage", "appVersion", "CAPACITÉS DE VOTRE COMPTE"]) assert.ok(!panel.includes(drop), drop);
  assert.match(main, /if \(isWebsiteProject\(project\)\) return websiteProjectPanel\(\)/);
});
