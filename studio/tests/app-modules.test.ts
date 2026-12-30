import test from "node:test";
import assert from "node:assert/strict";
import {
  APPLICATION_TEMPLATE, addAppModule, appModuleFiles, canAddAppModule, compilerManifest, deleteAppModule, deleteApplication, ensureApplication,
  moduleIdFromName, renameAppModule, sanitizeAppModules, setAppModuleSettings, setAppModuleSource, MAX_APP_MODULES,
} from "../src/model/app-modules.ts";
import { APPLICATION_ID, checkAppModules, checkModuleSource } from "../src/model/app-modules-check.ts";
import { createStarterProject, parseProject, serializeProject } from "../src/model/project.ts";

const project = () => createStarterProject("standalone");

test("identifiants : dérivés du nom, valides, uniques", () => {
  assert.equal(moduleIdFromName("Gestionnaire de chemins"), "gestionnaire_de_chemins");
  assert.equal(moduleIdFromName("Réseau & état !"), "reseau_etat");
  assert.equal(moduleIdFromName("2e module"), "m_2e_module");
  assert.equal(moduleIdFromName("???"), "module");
  const p = project();
  assert.deepEqual([addAppModule(p, "Sync").id, addAppModule(p, "Sync").id, addAppModule(p, "Sync").id], ["sync", "sync_2", "sync_3"]);
});

test("un nouveau module a du code valide (un module est toujours un fichier de code) ; CetteApplication aussi", () => {
  const p = project();
  const m = addAppModule(p, "Connection manager");
  assert.match(m.source, /^module "ConnectionManager"/);
  ensureApplication(p);
  assert.equal(p.application?.source, APPLICATION_TEMPLATE);
  assert.deepEqual(checkAppModules(p), []);
  assert.deepEqual(checkModuleSource(m.source, m.id, p), []);
});

test("modules et CetteApplication sont facultatifs : un projet vierge n'en a pas et n'a aucun problème", () => {
  const p = project();
  assert.equal(p.appModules, undefined); assert.equal(p.application, undefined);
  assert.deepEqual(checkAppModules(p), []);
  assert.deepEqual(appModuleFiles(p), {});
  assert.deepEqual(compilerManifest(p), { modules: [] });
  assert.ok(!serializeProject(p).includes("appModules"));
});

test("aller-retour serialize → parse ; données invalides écartées à la lecture", () => {
  const p = project();
  const a = addAppModule(p, "Chemins"); const b = addAppModule(p, "Réseau");
  setAppModuleSettings(p, b.id, { dependencies: [a.id, "fantome", b.id], target: "client", events: { "reseau:change": "surReseau" }, tasks: [{ function: "verifier", everyMs: 5000 }] });
  assert.deepEqual(p.appModules![1].dependencies, [a.id], "dépendance inconnue ou à soi-même ignorée");
  ensureApplication(p);
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (back.ok) { assert.deepEqual(back.project.appModules, p.appModules); assert.deepEqual(back.project.application, p.application); }
  const dirty = sanitizeAppModules([{ id: "ok", name: "Ok", source: "x" }, { id: "Pas Valide" }, { id: "ok" }, 42, { id: "x1", target: "mars", dependencies: [1, "ok"], events: { a: 1, b: "f" }, tasks: [{ function: "f", everyMs: "abc" }, { function: "g", everyMs: 250.4 }] }]);
  assert.deepEqual(dirty.map((m) => m.id), ["ok", "x1"]);
  assert.equal(dirty[1].target, "les-deux"); assert.deepEqual(dirty[1].dependencies, ["ok"]); assert.deepEqual(dirty[1].events, { b: "f" }); assert.deepEqual(dirty[1].tasks, [{ function: "g", everyMs: 250 }]);
});

test("renommer garde l'identifiant ; supprimer nettoie les dépendances ; limite du nombre de modules", () => {
  const p = project();
  const a = addAppModule(p, "Chemins"); const b = addAppModule(p, "Réseau");
  setAppModuleSettings(p, b.id, { dependencies: [a.id], target: "client", events: {}, tasks: [] });
  assert.ok(renameAppModule(p, a.id, "  Dossiers  ")); assert.equal(p.appModules![0].name, "Dossiers"); assert.equal(p.appModules![0].id, "chemins");
  assert.equal(renameAppModule(p, a.id, "  "), false);
  assert.ok(deleteAppModule(p, a.id)); assert.deepEqual(p.appModules![0].dependencies, []);
  assert.ok(deleteAppModule(p, b.id)); assert.equal(p.appModules, undefined, "plus aucun module : le champ disparaît");
  assert.equal(deleteAppModule(p, "x"), false);
  assert.ok(ensureApplication(p) && deleteApplication(p) && !deleteApplication(p));
  for (let i = 0; i < MAX_APP_MODULES; i++) addAppModule(p, `M${i}`);
  assert.equal(canAddAppModule(p).ok, false);
});

test("vérification : erreur de syntaxe localisée, module vide, dépendance inconnue, cycle, événement, tâche, cibles", () => {
  const p = project();
  const a = addAppModule(p, "Alpha"); const b = addAppModule(p, "Beta");
  setAppModuleSource(p, a.id, 'module "Alpha"\nfonction demarrer() -> Vide\n  soit x = \n');
  const syntax = checkAppModules(p).find((i) => i.moduleId === a.id);
  assert.equal(syntax?.level, "error"); assert.ok(typeof syntax?.line === "number" && syntax.line >= 1);
  setAppModuleSource(p, a.id, 'module "Alpha"\nfonction f() -> Vide\n  etat_notifier("a", 1)\n');
  setAppModuleSource(p, b.id, "   ");
  assert.match(checkAppModules(p).map((i) => i.message).join("|"), /n'a pas de code/);
  setAppModuleSource(p, b.id, 'module "Beta"\nfonction g() -> Vide\n  etat_notifier("b", 1)\n');
  assert.deepEqual(checkAppModules(p), []);

  p.appModules![0].dependencies = ["fantome"];
  assert.match(checkAppModules(p)[0].message, /module inconnu « fantome »/);
  p.appModules![0].dependencies = [b.id]; p.appModules![1].dependencies = [a.id];
  assert.match(checkAppModules(p).map((i) => i.message).join("|"), /circulaire/);
  p.appModules![0].dependencies = []; p.appModules![1].dependencies = [];
  p.appModules![0].events = { "reseau:change": "absente" };
  p.appModules![1].tasks = [{ function: "g", everyMs: 50 }, { function: "nope", everyMs: 1000 }];
  const msgs = checkAppModules(p).map((i) => i.message).join("|");
  assert.match(msgs, /n'a pas de fonction « absente »/); assert.match(msgs, /au moins 100 ms/); assert.match(msgs, /« nope » n'existe pas/);
  p.appModules![0].events = {}; p.appModules![1].tasks = [];
  p.appModules![0].target = "client"; p.appModules![1].target = "serveur"; p.appModules![1].dependencies = [a.id];
  assert.match(checkAppModules(p)[0].message, /ne tournent jamais ensemble/);
});

test("les modules peuvent s'importer par identifiant ; l'API publique est celle du compilateur", () => {
  const p = project();
  const chemins = addAppModule(p, "Chemins", 'module "Chemins"\npublique fonction racine() -> Texte\n  retourner "AppData"\nfonction aide() -> Texte\n  retourner "x"\n');
  const rapports = addAppModule(p, "Rapports", 'module "Rapports"\nimporter "./chemins.bk" comme C\npublique fonction dossier() -> Texte\n  retourner C.racine()\n');
  assert.deepEqual(checkAppModules(p), []);
  setAppModuleSource(p, rapports.id, 'module "Rapports"\nimporter "./inconnu.bk" comme C\nfonction f() -> Texte\n  retourner "x"\n');
  const issue = checkAppModules(p).find((i) => i.moduleId === rapports.id);
  assert.equal(issue?.level, "error");
  assert.ok(chemins.id);
});

test("CetteApplication : erreurs de code et avertissement sans procédure reconnue", () => {
  const p = project();
  p.application = { source: 'module "CetteApplication"\nfonction autreChose() -> Vide\n  etat_notifier("a", 1)\n' };
  const warn = checkAppModules(p);
  assert.equal(warn.length, 1); assert.equal(warn[0].moduleId, APPLICATION_ID); assert.equal(warn[0].level, "warning");
  p.application = { source: 'module "CetteApplication"\nfonction auDemarrage() -> Vide\n  soit = \n' };
  assert.equal(checkAppModules(p)[0].level, "error");
  p.application = { source: 'module "CetteApplication"\nfonction onStart() -> Vide\n  etat_notifier("a", 1)\n' };
  assert.deepEqual(checkAppModules(p), [], "les noms anglais sont reconnus");
});

test("fichiers et déclaration pour le compilateur", () => {
  const p = project();
  const a = addAppModule(p, "Sync manager"); ensureApplication(p);
  setAppModuleSettings(p, a.id, { dependencies: [], target: "client", events: { "reseau:change": "surReseau" }, tasks: [{ function: "synchroniser", everyMs: 15000 }] });
  assert.deepEqual(Object.keys(appModuleFiles(p)), ["modules/sync_manager.bk", "CetteApplication.bk"]);
  assert.deepEqual(compilerManifest(p), { application: { entry: "CetteApplication.bk" }, modules: [{ id: "sync_manager", entry: "modules/sync_manager.bk", dependencies: [], target: "client", events: { "reseau:change": "surReseau" }, tasks: [{ function: "synchroniser", everyMs: 15000 }] }] });
});
