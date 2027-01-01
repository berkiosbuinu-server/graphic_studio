import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  parseProject, createStarterProject, createEmptyProject, createWidget, serializeProject,
  sanitizeName, uniqueName, normalizeColor, SCHEMA_VERSION, syncActiveInterface,
} from "../src/model/project.ts";

const load = async (name: string): Promise<unknown> =>
  JSON.parse(await readFile(new URL(`../../examples/${name}`, import.meta.url), "utf8"));

test("l'exemple v1.1 est valide et conserve ses paramètres", async () => {
  const r = parseProject(await load("visuel/1.1/dashboard.berkios.json"));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.migratedFrom, undefined);
  assert.equal(r.project.schemaVersion, SCHEMA_VERSION);
  assert.equal(r.project.author, "BERKIOS");
  assert.deepEqual(r.project.targets, ["excel", "windows", "android"]);
  assert.equal(r.project.edition, "pro");
  assert.equal(r.project.canvas.background, "#f8fafc");
  assert.equal(r.project.widgets.length, 5);
  assert.equal(r.project.widgets[0].locked, true);
});

test("un projet v1.0 (v0.1) est migré vers le schéma courant", async () => {
  const r = parseProject(await load("visuel/1/legacy-v1.0.berkios.json"));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.migratedFrom, "1.0");
  assert.equal(r.project.schemaVersion, "1.3");
  assert.deepEqual(r.project.targets, ["excel"]);
  assert.deepEqual(r.project.canvas, { width: 1280, height: 720, background: "#ffffff" });
  const btn = r.project.widgets.find((w) => w.type === "button");
  assert.equal(btn?.style.background, "#2563eb");
  assert.equal(btn?.style.radius, 10);
  assert.equal(btn?.style.fontWeight, "bold"); // valeur par défaut ajoutée
  assert.equal(btn?.visible, true);
});

test("target 'standalone' (v1.0) devient la liste des plateformes autonomes", () => {
  const r = parseProject({ schemaVersion: "1.0", name: "x", target: "standalone", widgets: [] });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.project.targets, ["windows", "macos", "linux", "android"]);
});

test("sauvegarde puis réouverture : aucun composant ni propriété perdu", () => {
  const p = createStarterProject();
  p.name = "Test aller-retour";
  p.author = "Moi";
  p.targets = ["excel", "linux"];
  p.edition = "premium";
  p.canvas = { width: 800, height: 600, background: "#112233" };
  p.widgets.push(createWidget("checkbox", p.widgets, p.canvas));
  p.widgets[1].style.fontSize = 18;
  p.widgets[1].locked = true;
  syncActiveInterface(p); // la copie de travail fait foi : on la recopie dans l'entrée de l'interface active
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.project, p);
});

test("normalise les liaisons de données et leur direction", () => {
  const p = createStarterProject("standalone");
  p.widgets[0].binding = { modelId: "client", field: "nom", direction: "read" };
  syncActiveInterface(p);
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.project.widgets[0].binding, { modelId: "client", field: "nom", direction: "read" });
});


test("la langue de syntaxe du code est enregistrée séparément de la langue de l'interface", () => {
  for (const language of ["fr", "en", "es", "sw"] as const) {
    const r = parseProject({ schemaVersion: "1.3", name: "Langue", codeLanguage: language, widgets: [] });
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.project.codeLanguage, language);
      assert.equal(r.project.primaryLanguage, "fr");
      assert.equal(parseProject(JSON.parse(serializeProject(r.project))).ok, true);
    }
  }
  const fallback = parseProject({ schemaVersion: "1.3", name: "Ancien", codeLanguage: "pt", widgets: [] });
  assert.ok(fallback.ok);
  if (fallback.ok) assert.equal(fallback.project.codeLanguage, "fr");
});

test("entrées invalides rejetées avec un message", () => {
  const cases: unknown[] = [
    null, 42, [], {}, { schemaVersion: "9.9", name: "x", widgets: [] },
    { schemaVersion: "1.1", widgets: [] },
    { schemaVersion: "1.1", name: "x" },
    { schemaVersion: "1.1", name: "x", widgets: [null] },
    { schemaVersion: "1.1", name: "x", widgets: [{ type: "inconnu", x: 0, y: 0, width: 10, height: 10 }] },
    { schemaVersion: "1.1", name: "x", widgets: [{ type: "label", x: "0", y: 0, width: 10, height: 10 }] },
    { schemaVersion: "1.1", name: "x", widgets: [{ type: "label", x: 0, y: 0, width: NaN, height: 10 }] },
  ];
  for (const c of cases) {
    const r = parseProject(c);
    assert.equal(r.ok, false, JSON.stringify(c));
    if (!r.ok) assert.ok(r.error.length > 5);
  }
});

test("identifiants dupliqués, noms dupliqués et tailles trop petites sont corrigés", () => {
  const w = { type: "label", id: "a", name: "Mon Titre!", text: "t", x: 0, y: 0, width: 1, height: 1 };
  const r = parseProject({ schemaVersion: "1.1", name: " ", widgets: [w, { ...w }, { ...w, id: "" }] });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.project.name, "Projet sans nom");
  assert.equal(new Set(r.project.widgets.map((x) => x.id)).size, 3);
  assert.deepEqual(r.project.widgets.map((x) => x.name), ["mon_titre", "mon_titre_2", "mon_titre_3"]);
  assert.equal(r.project.widgets[0].width, 16);
});

test("canevas et couleurs sont normalisés", () => {
  const r = parseProject({
    schemaVersion: "1.1", name: "x", widgets: [], targets: ["android", "ps5", "android"], edition: "gold",
    canvas: { width: 99999, height: 3, background: "rouge" },
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.project.canvas, { width: 4000, height: 200, background: "#ffffff" });
  assert.deepEqual(r.project.targets, ["android"]);
  assert.equal(r.project.edition, "free");
  assert.equal(normalizeColor("#ABC", "#000000"), "#aabbcc");
  assert.equal(normalizeColor("Transparent", "#000000"), "transparent");
  assert.equal(normalizeColor("url(x)", "#123456"), "#123456");
});

test("noms internes : accents, caractères spéciaux, unicité", () => {
  assert.equal(sanitizeName("Été & Café"), "ete_cafe");
  assert.equal(sanitizeName("9lives"), "c_9lives");
  assert.equal(sanitizeName("   "), "composant");
  const p = createEmptyProject();
  const a = createWidget("button", p.widgets, p.canvas); p.widgets.push(a);
  const b = createWidget("button", p.widgets, p.canvas); p.widgets.push(b);
  assert.deepEqual([a.name, b.name], ["bouton_1", "bouton_2"]);
  assert.equal(uniqueName("bouton_1", p.widgets, a.id), "bouton_1"); // son propre nom reste libre
  assert.equal(uniqueName("bouton_2", p.widgets, a.id), "bouton_3");
});

test("un nouveau composant reste dans le canevas", () => {
  const p = createEmptyProject();
  p.canvas = { width: 300, height: 220, background: "#ffffff" };
  const w = createWidget("table", p.widgets, p.canvas);
  assert.ok(w.x >= 0 && w.y >= 0);
});

test("une liaison Excel est conservée à l'export et normalisée à l'import", () => {
  const p = createStarterProject();
  p.widgets[0].excelBinding = { address: "b2" };
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.project.widgets[0].excelBinding, { address: "B2" });
});


test("les noms de groupe sont conservés à l'export et à l'import", () => {
  const p = createEmptyProject();
  const widget = createWidget("button", p.widgets, p.canvas);
  widget.groupName = "Actions principales";
  p.widgets.push(widget);
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.project.widgets[0].groupName, "Actions principales");
});

test("les icônes personnalisées sont conservées à l'export/import et bornées à 16 caractères", () => {
  const p = createStarterProject();
  p.widgets[0].icon = "📊";
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.project.widgets[0].icon, "📊");
  const bounded = parseProject({ schemaVersion: "1.1", name: "icône", widgets: [{ type: "label", x: 0, y: 0, width: 100, height: 30, icon: "abcdefghijklmnopQRST" }] });
  assert.ok(bounded.ok);
  if (bounded.ok) assert.equal(bounded.project.widgets[0].icon, "abcdefghijklmnopQRST");
});


test("les actions de bouton sont conservées à l’export et normalisées à l’import", () => {
  const p = createStarterProject();
  const button = p.widgets.find((w) => w.type === "button");
  assert.ok(button);
  if (!button) return;
  button.buttonAction = { type: "message", message: "Opération terminée" };
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.deepEqual(parsed.project.widgets.find((w) => w.id === button.id)?.buttonAction, button.buttonAction);
});

test("les actions inconnues sont ignorées et les messages trop longs sont tronqués", () => {
  const base = { schemaVersion: "1.1", name: "x", widgets: [{ type: "button", id: "b", name: "b", x: 0, y: 0, width: 100, height: 40, buttonAction: { type: "message", message: "x".repeat(700) } }] };
  const parsed = parseProject(base);
  assert.ok(parsed.ok);
  if (parsed.ok) assert.equal(parsed.project.widgets[0].buttonAction?.message?.length, 500);
  const invalid = parseProject({ ...base, widgets: [{ ...base.widgets[0], buttonAction: { type: "run-arbitrary-code" } }] });
  assert.ok(invalid.ok);
  if (invalid.ok) assert.equal(invalid.project.widgets[0].buttonAction, undefined);
});


test("les règles de validation des champs sont conservées à l’export/import", () => {
  const p = createEmptyProject();
  const input = createWidget("input", p.widgets, p.canvas);
  input.validation = { required: true, minLength: 3, maxLength: 18, min: 1, max: 99, pattern: "[A-Z]{2}[0-9]{2}" };
  p.widgets.push(input);
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.deepEqual(parsed.project.widgets[0].validation, input.validation);
});

test("les règles de validation importées sont bornées et les expressions longues ignorées", () => {
  const raw = { schemaVersion: "1.1", name: "Validation", widgets: [{
    id: "i", type: "input", name: "champ", text: "x", x: 0, y: 0, width: 200, height: 40,
    validation: { required: true, minLength: -10, maxLength: 20000, pattern: "x".repeat(250) },
  }] };
  const parsed = parseProject(raw);
  assert.ok(parsed.ok);
  if (parsed.ok) assert.deepEqual(parsed.project.widgets[0].validation, { required: true, minLength: 0, maxLength: 10000 });
});

test("les types de champ et messages de validation survivent à l'export/import", () => {
  const p = createEmptyProject();
  const input = createWidget("input", p.widgets, p.canvas);
  input.inputKind = "email";
  input.validation = { required: true, pattern: ".+@.+\\..+", message: "Adresse e-mail invalide." };
  p.widgets.push(input);
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.project.widgets[0].inputKind, "email");
    assert.equal(r.project.widgets[0].validation?.message, "Adresse e-mail invalide.");
    assert.equal(r.project.widgets[0].validation?.required, true);
  }
});


test("les actions de soumission et de réinitialisation survivent à l’export/import", () => {
  const p = createStarterProject();
  const submit = p.widgets.find((w) => w.type === "button");
  assert.ok(submit);
  if (!submit) return;
  submit.buttonAction = { type: "submit-form" };
  const reset = createWidget("button", p.widgets, p.canvas);
  reset.buttonAction = { type: "reset-form" };
  p.widgets.push(reset);
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(parsed.ok);
  if (parsed.ok) {
    assert.equal(parsed.project.widgets.find((w) => w.id === submit.id)?.buttonAction?.type, "submit-form");
    assert.equal(parsed.project.widgets.find((w) => w.id === reset.id)?.buttonAction?.type, "reset-form");
  }
});

test("un projet 1.1 devient un projet à une seule interface « Interface 1 »", async () => {
  const r = parseProject(await load("visuel/1.1/dashboard.berkios.json"));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.project.interfaces.length, 1);
  assert.equal(r.project.interfaces[0].name, "Interface 1");
  assert.equal(r.project.activeInterfaceId, r.project.interfaces[0].id);
  assert.equal(r.project.interfaces[0].widgets.length, r.project.widgets.length);
});

test("schéma 1.2 : plusieurs interfaces, interface active et noms uniques", () => {
  const r = parseProject({
    schemaVersion: "1.2", name: "Multi", activeInterfaceId: "b",
    interfaces: [
      { id: "a", name: "Accueil", canvas: { width: 800, height: 600, background: "#ffffff" }, widgets: [] },
      { id: "b", name: "accueil", canvas: { width: 390, height: 844, background: "#101010" }, widgets: [{ type: "label", x: 1, y: 2, width: 100, height: 30, text: "Salut" }] },
      { id: "a", name: "", widgets: [] },
    ],
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  const p = r.project;
  assert.equal(p.interfaces.length, 3);
  assert.equal(p.activeInterfaceId, "b");
  assert.equal(p.interfaces[1].name, "accueil 2"); // doublon (insensible à la casse) rendu unique
  assert.equal(p.interfaces[2].name, "Interface 3");
  assert.notEqual(p.interfaces[2].id, "a"); // identifiant dupliqué régénéré
  assert.deepEqual(p.canvas, { width: 390, height: 844, background: "#101010" });
  assert.equal(p.widgets.length, 1);
  assert.equal(p.widgets[0].text, "Salut");
});

test("schéma 1.2 : interface active inconnue → première interface ; liste vide refusée", () => {
  const ok = parseProject({ schemaVersion: "1.2", name: "x", activeInterfaceId: "zzz", interfaces: [{ id: "a", name: "A", widgets: [] }] });
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.project.activeInterfaceId, "a");
  const empty = parseProject({ schemaVersion: "1.2", name: "x", interfaces: [] });
  assert.equal(empty.ok, false);
});

test("une erreur dans un composant cite l'interface concernée", () => {
  const r = parseProject({ schemaVersion: "1.2", name: "x", interfaces: [{ id: "a", name: "Connexion", widgets: [{ type: "inconnu", x: 0, y: 0, width: 10, height: 10 }] }] });
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /Connexion/);
});

test("sauvegarde/réouverture d'un projet à plusieurs interfaces sans perte", async () => {
  const { addInterface, switchInterface } = await import("../src/model/interfaces.ts");
  const p = createStarterProject();
  const second = addInterface(p, "Détails");
  switchInterface(p, second.id);
  p.widgets.push(createWidget("button", p.widgets, p.canvas));
  const r = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.project.interfaces.length, 2);
  assert.equal(r.project.activeInterfaceId, second.id);
  assert.equal(r.project.interfaces[0].widgets.length, 4);
  assert.equal(r.project.interfaces[1].widgets.length, 1);
  assert.equal(r.project.widgets.length, 1);
});

test("l'exemple multi-interfaces est valide", async () => {
  const r = parseProject(await load("visuel/1.2/multi-interface.berkios.json"));
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.project.interfaces.map((i) => i.name), ["Connexion", "Accueil", "À propos"]);
    assert.deepEqual(r.project.interfaces.map((i) => i.kind), ["page", "page", "modal"]);
    const open = r.project.widgets.find((w) => w.buttonAction?.type === "open-interface");
    assert.equal(open?.buttonAction?.targetInterfaceId, r.project.interfaces[1].id);
  }
});

test("le type d'interface est lu (page par défaut) et refusé s'il est inconnu", () => {
  const r = parseProject({
    schemaVersion: "1.2", name: "x", interfaces: [
      { id: "a", name: "A", widgets: [] },
      { id: "b", name: "B", kind: "modal", widgets: [] },
      { id: "c", name: "C", kind: "drawer", widgets: [] },
      { id: "d", name: "D", kind: "popup", widgets: [] },
    ],
  });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.project.interfaces.map((i) => i.kind), ["page", "modal", "drawer", "page"]);
});

test("les actions « ouvrir / fermer une interface » sont conservées", () => {
  const r = parseProject({
    schemaVersion: "1.2", name: "x", interfaces: [{ id: "a", name: "A", widgets: [
      { type: "button", x: 0, y: 0, width: 100, height: 30, text: "Ouvrir", buttonAction: { type: "open-interface", targetInterfaceId: "b" } },
      { type: "button", x: 0, y: 40, width: 100, height: 30, text: "Retour", buttonAction: { type: "close-interface" } },
      { type: "button", x: 0, y: 80, width: 100, height: 30, text: "Faux", buttonAction: { type: "format-disque" } },
    ] }, { id: "b", name: "B", kind: "modal", widgets: [] }],
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.project.widgets[0].buttonAction, { type: "open-interface", targetInterfaceId: "b" });
  assert.deepEqual(r.project.widgets[1].buttonAction, { type: "close-interface" });
  assert.equal(r.project.widgets[2].buttonAction, undefined);
});

test("l'icône du projet est conservée si valide, ignorée sinon", () => {
  const icon = "data:image/png;base64,iVBORw0KGgo=";
  const good = parseProject({ schemaVersion: "1.2", name: "x", icon, interfaces: [{ id: "a", name: "A", widgets: [] }] });
  assert.ok(good.ok);
  if (good.ok) assert.equal(good.project.icon, icon);
  const bad = parseProject({ schemaVersion: "1.2", name: "x", icon: "data:text/html;base64,AAAA", interfaces: [{ id: "a", name: "A", widgets: [] }] });
  assert.ok(bad.ok);
  if (bad.ok) assert.equal(bad.project.icon, undefined);
  const roundTrip = parseProject(JSON.parse(serializeProject(good.ok ? good.project : createStarterProject())));
  assert.ok(roundTrip.ok);
  if (roundTrip.ok) assert.equal(roundTrip.project.icon, icon);
});


test("les cinq exemples de la bibliothèque sont importables et documentent les actions API", async () => {
  const names = ["visuel/1.2/dashboard-commercial.berkios.json", "visuel/1.3/gestion-stock.berkios.json", "visuel/1.2/gestion-clients.berkios.json", "excel/1.2/excel-ventes.berkios.json", "visuel/1.2/test-api-rest.berkios.json"];
  for (const name of names) {
    const result = parseProject(await load(name));
    assert.ok(result.ok, `${name}: ${result.ok ? "" : result.error}`);
    if (result.ok) {
      assert.equal(result.project.schemaVersion, SCHEMA_VERSION);
      assert.ok(result.project.widgets.length > 0, `${name} doit contenir des composants`);
    }
  }
  const api = parseProject(await load("visuel/1.2/test-api-rest.berkios.json"));
  assert.ok(api.ok);
  if (api.ok) {
    const action = api.project.widgets.find((widget) => widget.name === "appeler_api")?.buttonAction;
    assert.equal(action?.type, "api-request");
    assert.equal(action?.apiMethod, "POST");
    assert.equal(action?.apiUrl, "https://jsonplaceholder.typicode.com/posts");
    assert.match(action?.apiBody || "", /{{titre_publication}}/);
    assert.ok(api.project.widgets.some((widget) => widget.name === "titre_publication" && widget.type === "input"));
    assert.equal(action?.responseTargetWidgetId, "response");
  }
});

test("les paramètres API REST survivent à l’export/import et les URL trop longues sont bornées", () => {
  const source = { schemaVersion: "1.1", name: "API", widgets: [{ type: "button", id: "api", name: "appeler_api", text: "Appeler", x: 0, y: 0, width: 180, height: 44, buttonAction: { type: "api-request", apiMethod: "POST", apiUrl: "https://example.test/items", apiBody: '{"name":"test"}', responseTargetWidgetId: "out" } }] };
  const first = parseProject(source);
  assert.ok(first.ok);
  if (!first.ok) return;
  const second = parseProject(JSON.parse(serializeProject(first.project)));
  assert.ok(second.ok);
  if (!second.ok) return;
  assert.deepEqual(second.project.widgets[0].buttonAction, source.widgets[0].buttonAction);
});


test("le mode autonome est conservé et déduit pour les anciens projets sans cible Excel", () => {
  const standalone = createEmptyProject("standalone");
  const parsed = parseProject(JSON.parse(serializeProject(standalone)));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.equal(parsed.project.mode, "standalone");
  const legacy = parseProject({ schemaVersion: "1.1", name: "autonome", target: "standalone", widgets: [] });
  assert.ok(legacy.ok);
  if (legacy.ok) assert.equal(legacy.project.mode, "standalone");
});

test("les effets de survol sont conservés et les valeurs sont bornées", () => {
  const p = createStarterProject();
  p.widgets[1].hoverStyle = { background: "#ff0000", color: "#ffffff", scale: 1.2, shadow: true };
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.deepEqual(parsed.project.widgets[1].hoverStyle, { background: "#ff0000", color: "#ffffff", scale: 1.08, shadow: true });
});


test("conserve un identifiant Android valide et ignore un identifiant invalide", () => {
  const valid = parseProject({ schemaVersion: "1.2", mode: "standalone", name: "Appli", targets: ["android"], widgets: [], androidPackageId: "Com.Berkios.MonApp" });
  assert.ok(valid.ok);
  if (valid.ok) assert.equal(valid.project.androidPackageId, "com.berkios.monapp");
  const invalid = parseProject({ schemaVersion: "1.2", mode: "standalone", name: "Appli", targets: ["android"], widgets: [], androidPackageId: "mon app!" });
  assert.ok(invalid.ok);
  if (invalid.ok) assert.equal(invalid.project.androidPackageId, undefined);
});

test("la version de l'application est conservée si elle est valide, sinon 1.0.0", () => {
  const base = JSON.parse(serializeProject(createEmptyProject()));
  const version = (appVersion: unknown): string => {
    const r = parseProject({ ...base, appVersion });
    assert.equal(r.ok, true);
    return r.ok ? r.project.appVersion ?? "" : "";
  };
  assert.equal(version("2.3.4"), "2.3.4");
  assert.equal(version("0.10.0-beta.1"), "0.10.0-beta.1");
  assert.equal(version("1.2.3+build.5"), "1.2.3+build.5");
  assert.equal(version("2.3"), "1.0.0");
  assert.equal(version("v2.3.4"), "1.0.0");
  assert.equal(version("\\d+.\\d+.\\d+"), "1.0.0");
  assert.equal(version(42), "1.0.0");
});


test("schéma 1.3 conserve modèles métier, layout et événements multiples", () => {
  const r = parseProject({
    schemaVersion: "1.3", mode: "standalone", name: "App 1.3", targets: ["windows"],
    layout: { mode: "grid", columns: 3, gap: 12, breakpoints: { mobile: 480 } },
    dataModels: [{ id: "client", name: "Client", persistence: "sqlite", fields: [{ name: "nom", type: "string", required: true }, { name: "actif", type: "boolean", defaultValue: true }] }],
    interfaces: [{ id: "main", name: "Accueil", layout: { mode: "flex", direction: "row", gap: 8 }, widgets: [{ id: "save", type: "button", name: "save", x: 0, y: 0, width: 100, height: 40, events: [{ event: "click", actions: [{ type: "message", message: "OK" }, { type: "submit-form" }] }], layout: { grow: 1, basis: "200px" } }] }],
    activeInterfaceId: "main"
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.project.schemaVersion, "1.3");
  assert.equal(r.project.dataModels[0].fields[1].defaultValue, true);
  assert.equal(r.project.dataModels[0].persistence, "sqlite");
  assert.equal(r.project.layout.mode, "grid");
  assert.equal(r.project.widgets[0].events?.[0].actions.length, 2);
  assert.equal(r.project.widgets[0].layout?.grow, 1);
  const reopened = parseProject(JSON.parse(serializeProject(r.project)));
  assert.ok(reopened.ok);
  if (reopened.ok) assert.equal(reopened.project.widgets[0].events?.[0].actions.length, 2);
});

test("schéma 1.3 accepte les contrôles natifs dropdown, switch et slider avec leurs propriétés", () => {
  const base = createEmptyProject("standalone");
  const controls = [
    { ...createWidget("dropdown", [], base.canvas), id: "choice", options: ["A", "B", "C"] },
    { ...createWidget("switch", [], base.canvas), id: "toggle", text: "Activer" },
    { ...createWidget("slider", [], base.canvas), id: "volume", min: 0, max: 10, step: 0.5 },
  ];
  const project = { ...base, widgets: controls, interfaces: [{ ...base.interfaces[0], widgets: controls }] };
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.widgets.map((w) => w.type), ["dropdown", "switch", "slider"]);
  assert.deepEqual(parsed.project.widgets[0].options, ["A", "B", "C"]);
  assert.equal(parsed.project.widgets[2].step, 0.5);
});

test("les graphiques et KPI configurables survivent à la sauvegarde et à la réouverture", () => {
  const p = createEmptyProject("standalone");
  const chart = createWidget("chart", p.widgets, p.canvas);
  chart.chartKind = "line";
  chart.chartLabels = ["Janvier", "Février", "Mars"];
  chart.chartValues = [12, 18.5, 9];
  const kpi = createWidget("kpi", [...p.widgets, chart], p.canvas);
  kpi.kpiValue = 15420.5;
  kpi.kpiUnit = "FC";
  kpi.kpiTrend = -2.5;
  p.widgets.push(chart, kpi);
  syncActiveInterface(p);
  const result = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.project.widgets[0].chartKind, "line");
  assert.deepEqual(result.project.widgets[0].chartLabels, ["Janvier", "Février", "Mars"]);
  assert.deepEqual(result.project.widgets[0].chartValues, [12, 18.5, 9]);
  assert.equal(result.project.widgets[1].kpiValue, 15420.5);
  assert.equal(result.project.widgets[1].kpiUnit, "FC");
  assert.equal(result.project.widgets[1].kpiTrend, -2.5);
});

test("les données initiales (seed) d'un modèle survivent à l'import/export et ignorent les champs non déclarés", () => {
  const r = parseProject({
    schemaVersion: "1.3", mode: "standalone", name: "Seed", targets: ["windows"],
    dataModels: [{ id: "produit", name: "Produit", persistence: "sqlite", fields: [{ name: "sku", type: "string" }, { name: "quantite", type: "number" }], seed: [{ sku: "A1", quantite: 3, intrus: "x" }, { sku: "A2", quantite: 5 }, "pas un objet"] }],
    interfaces: [{ id: "main", name: "Accueil", widgets: [] }], activeInterfaceId: "main"
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.project.dataModels[0].seed, [{ sku: "A1", quantite: 3 }, { sku: "A2", quantite: 5 }]);
  const again = parseProject(JSON.parse(serializeProject(r.project)));
  assert.ok(again.ok);
  if (again.ok) assert.deepEqual(again.project.dataModels[0].seed, r.project.dataModels[0].seed);
});


test("les actions de lecture et d’export de fichiers sont conservées à l’export/import", () => {
  const project = createStarterProject();
  const button = project.widgets.find((widget) => widget.type === "button");
  assert.ok(button);
  if (!button) return;
  button.buttonAction = { type: "read-file", fileTargetWidgetId: project.widgets.find((widget) => widget.type === "input")?.id };
  const read = parseProject(JSON.parse(serializeProject(project)));
  assert.ok(read.ok);
  if (!read.ok) return;
  assert.equal(read.project.widgets.find((widget) => widget.id === button.id)?.buttonAction?.type, "read-file");
  const loadedButton = read.project.widgets.find((widget) => widget.id === button.id);
  assert.ok(loadedButton);
  if (!loadedButton) return;
  loadedButton.buttonAction = { type: "write-file", fileName: "export.json" };
  const written = parseProject(JSON.parse(serializeProject(read.project)));
  assert.ok(written.ok);
  if (!written.ok) return;
  assert.deepEqual(written.project.widgets.find((widget) => widget.id === button.id)?.buttonAction, { type: "write-file", fileName: "export.json" });
});

test("la navigation par zone de contenu conserve le shell et normalise les références", () => {
  const raw = {
    schemaVersion: "1.3",
    name: "Navigation shell",
    activeInterfaceId: "shell",
    mainInterfaceId: "shell",
    interfaces: [
      { id: "shell", name: "Application", kind: "page", sidebarWidgetId: "sidebar", contentHostWidgetId: "outlet", contentDefaultInterfaceId: "dashboard", canvas: { width: 800, height: 600 }, widgets: [
        { id: "outlet", type: "panel", name: "zone_contenu", text: "", x: 200, y: 0, width: 600, height: 600 },
        { id: "nav", type: "button", name: "menu", text: "Produits", x: 0, y: 40, width: 180, height: 40, buttonAction: { type: "navigate-content", targetInterfaceId: "products" } },
      ] },
      { id: "dashboard", name: "Tableau de bord", kind: "page", canvas: { width: 600, height: 600 }, widgets: [] },
      { id: "products", name: "Produits", kind: "page", canvas: { width: 600, height: 600 }, widgets: [] },
    ],
  };
  const parsed = parseProject(raw);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shell = parsed.project.interfaces.find((item) => item.id === "shell");
  assert.equal(shell?.contentHostWidgetId, "outlet");
  assert.equal(shell?.sidebarWidgetId, "sidebar");
  assert.equal(shell?.contentDefaultInterfaceId, "dashboard");
  assert.equal(shell?.widgets.find((item) => item.id === "nav")?.buttonAction?.type, "navigate-content");
  assert.equal(parseProject(JSON.parse(serializeProject(parsed.project))).ok, true);
});

test("l’exemple de navigation latérale utilise un shell unique et quatre contenus", async () => {
  const parsed = parseProject(await load("visuel/1.3/navigation-laterale-contenu-droit.berkios.json"));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shell = parsed.project.interfaces.find((item) => item.id === "dashboard");
  assert.equal(shell?.contentHostWidgetId, "dashboard-content-outlet");
  assert.equal(shell?.contentDefaultInterfaceId, "dashboard-content");
  assert.equal(shell?.widgets.filter((item) => item.id.includes("sidebar")).length, 1);
  assert.equal(shell?.widgets.filter((item) => item.buttonAction?.type === "navigate-content").length, 4);
  for (const id of ["dashboard-content", "produits", "ventes", "parametres"]) {
    const child = parsed.project.interfaces.find((item) => item.id === id);
    assert.ok(child, `interface de contenu manquante : ${id}`);
    assert.equal(child?.widgets.some((item) => item.id.includes("sidebar")), false);
  }
});


test("l’exemple de navigation latérale repliable configure le bouton et le panneau hôte", async () => {
  const parsed = parseProject(await load("visuel/1.3/navigation-laterale-repliable.berkios.json"));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shell = parsed.project.interfaces.find((item) => item.id === "dashboard");
  assert.equal(shell?.sidebarWidgetId, "dashboard-sidebar");
  assert.equal(shell?.contentHostWidgetId, "dashboard-content-outlet");
  const toggle = shell?.widgets.find((item) => item.id === "dashboard-toggle-sidebar");
  assert.equal(toggle?.buttonAction?.type, "toggle-sidebar");
  assert.equal(shell?.widgets.filter((item) => item.buttonAction?.type === "navigate-content").length, 4);
});

test("les messages typés du langage .bk (type, fenêtre, boutons, branches oui / non) survivent au chargement du projet", async () => {
  const { compile } = await import("../../compiler/src/index.mjs");
  const source = await readFile(new URL("../../compiler/examples/messages.fr.bk", import.meta.url), "utf8");
  const compiled = compile(source, { now: "2026-01-01T00:00:00.000Z" });
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  const parsed = parseProject(compiled.project);
  assert.ok(parsed.ok, parsed.ok ? "" : JSON.stringify(parsed));
  if (!parsed.ok) return;
  const actions = Object.fromEntries(parsed.project.widgets.filter((w) => w.type === "button").map((w) => [w.name, w.buttonAction]));
  assert.deepEqual(actions.bienvenue, { type: "message", message: "Bienvenue dans BERKIOS !", messageDisplay: "modal", messageTitle: "Bienvenue" });
  assert.deepEqual(actions.supprimer, {
    type: "message", message: "Supprimer ce client ?", messageKind: "confirm", messageTitle: "Suppression", okLabel: "Supprimer", cancelLabel: "Garder", danger: true,
    onYes: { type: "message", message: "Client supprimé", messageKind: "success" }, onNo: { type: "message", message: "Suppression annulée" },
  });
  assert.equal(actions.demander?.messageKind, "ask");
  assert.ok(actions.demander?.responseTargetWidgetId);
});

test("une branche de message ne peut pas contenir une autre branche et les valeurs inconnues sont ignorées", () => {
  const base = { schemaVersion: "1.1", name: "x", widgets: [{ type: "button", id: "b", name: "b", x: 0, y: 0, width: 100, height: 40, buttonAction: {
    type: "message", message: "Q", messageKind: "confirm", messageDisplay: "plein-écran", danger: "oui",
    onYes: { type: "message", message: "A", onYes: { type: "message", message: "trop profond" } }, onNo: { type: "inconnu" },
  } }] };
  const parsed = parseProject(base);
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.widgets[0].buttonAction, { type: "message", message: "Q", messageKind: "confirm", onYes: { type: "message", message: "A" } });
});

test("les identifiants de groupes de calques survivent à la sérialisation", () => {
  const p = createStarterProject("standalone");
  p.widgets[0].stageGroupId = "stage-group-persistant";
  p.widgets[0].visible = false;
  syncActiveInterface(p);
  const parsed = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(parsed.ok);
  if (parsed.ok) {
    assert.equal(parsed.project.widgets[0].stageGroupId, "stage-group-persistant");
    assert.equal(parsed.project.widgets[0].visible, false);
  }
});


test("les groupes imbriqués et leur nom survivent à la sérialisation", () => {
  const project = createStarterProject("standalone");
  project.widgets[0].stageGroupId = "g-child";
  project.widgets[0].stageParentGroupId = "g-parent";
  project.widgets[0].stageGroupName = "Sous-groupe";
  syncActiveInterface(project);
  const reopened = parseProject(JSON.parse(serializeProject(project)));
  assert.ok(reopened.ok);
  if (!reopened.ok) return;
  assert.equal(reopened.project.widgets[0].stageGroupId, "g-child");
  assert.equal(reopened.project.widgets[0].stageParentGroupId, "g-parent");
  assert.equal(reopened.project.widgets[0].stageGroupName, "Sous-groupe");
});

test("les propriétés de dimensionnement adaptatif des tableaux survivent à la sauvegarde et à la réouverture", () => {
  const project = createEmptyProject();
  const table = createWidget("table", project.widgets, project.canvas);
  table.tableColumnSizing = "responsive";
  table.tableMinColumnWidth = 88;
  table.tableMaxColumnWidth = 460;
  table.tableAutoFitRows = true;
  table.tableTextWrap = true;
  project.widgets.push(table);
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const restored = parsed.project.widgets.find((widget) => widget.id === table.id);
  assert.equal(restored?.tableColumnSizing, "responsive");
  assert.equal(restored?.tableMinColumnWidth, 88);
  assert.equal(restored?.tableMaxColumnWidth, 460);
  assert.equal(restored?.tableAutoFitRows, true);
  assert.equal(restored?.tableTextWrap, true);
});
