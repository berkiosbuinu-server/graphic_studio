import test from "node:test";
import assert from "node:assert/strict";
import { componentStylePreset } from "../src/model/component-style.ts";
import { DEFAULT_DESIGN_THEME } from "../src/model/design-tokens.ts";
import { createStarterProject, parseProject, serializeProject } from "../src/model/project.ts";

test("préréglage principal utilise les jetons du thème pour un bouton", () => {
  const style = componentStylePreset("button", DEFAULT_DESIGN_THEME, "primary");
  assert.equal(style.background, DEFAULT_DESIGN_THEME.color.primary);
  assert.equal(style.color, DEFAULT_DESIGN_THEME.color.onPrimary);
  assert.equal(style.radius, DEFAULT_DESIGN_THEME.spacing.radius);
});
test("préréglage contour garde le fond transparent et utilise la couleur principale", () => {
  const style = componentStylePreset("panel", DEFAULT_DESIGN_THEME, "outline");
  assert.equal(style.background, "transparent");
  assert.equal(style.color, DEFAULT_DESIGN_THEME.color.primary);
  assert.equal(style.borderColor, DEFAULT_DESIGN_THEME.color.primary);
  assert.equal(style.borderWidth, 1);
});
test("préréglage danger utilise la palette sombre lorsque le thème est sombre", () => {
  const theme = { ...DEFAULT_DESIGN_THEME, mode: "dark" as const };
  const style = componentStylePreset("button", theme, "danger");
  assert.equal(style.background, theme.colorDark.danger);
});
test("réinitialisation retourne au style historique du type", () => {
  const style = componentStylePreset("button", DEFAULT_DESIGN_THEME, "default");
  assert.equal(style.background, "#2563eb");
  assert.equal(style.color, "#ffffff");
});


test("la bibliothèque de styles est conservée à l’export et à l’import du projet", () => {
  const project = createStarterProject("standalone");
  project.styleLibrary = [{
    id: "style-main", name: "Bouton principal",
    style: { color: "#ffffff", background: "#2563eb", fontSize: 16, fontWeight: "bold", align: "center", radius: 10, borderColor: "#2563eb", borderWidth: 0 },
    hoverStyle: { background: "#1d4ed8", color: "#ffffff", scale: 1.04, shadow: true },
  }];
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.styleLibrary, project.styleLibrary);
});

test("la bibliothèque de styles limite les valeurs importées non sûres", () => {
  const project = createStarterProject("standalone");
  const parsed = parseProject({
    ...project,
    styleLibrary: [{ id: "bad", name: "Style", style: { color: "red; background:url(x)", background: "transparent;position:fixed", fontSize: 999, fontWeight: "heavy", align: "sideways", radius: -9, borderColor: "#fff", borderWidth: 200 } }],
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const style = parsed.project.styleLibrary?.[0]?.style;
  assert.equal(style?.color, "#182230");
  assert.equal(style?.background, "transparent");
  assert.equal(style?.fontSize, 200);
  assert.equal(style?.fontWeight, "normal");
  assert.equal(style?.align, "left");
  assert.equal(style?.radius, 0);
  assert.equal(style?.borderWidth, 20);
});

test("la bibliothèque de composants réutilisables est conservée et les instances restent liées", () => {
  const project = createStarterProject("standalone");
  const source = project.widgets[0]!;
  source.reusableComponentId = "component-title";
  project.reusableComponents = [{
    id: "component-title", name: "Titre de page",
    template: { ...JSON.parse(JSON.stringify(source)), id: "template-title", x: 0, y: 0, reusableComponentId: undefined },
  }];
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.project.reusableComponents?.length, 1);
  assert.equal(parsed.project.reusableComponents?.[0]?.name, "Titre de page");
  assert.equal(parsed.project.widgets[0]?.reusableComponentId, "component-title");
  assert.equal(parsed.project.reusableComponents?.[0]?.template.text, source.text);
});

test("la bibliothèque de composants rejette les types invalides et les noms en double", () => {
  const project = createStarterProject("standalone");
  const template = { ...project.widgets[0]!, id: "template", x: 0, y: 0 };
  const parsed = parseProject({ ...project, reusableComponents: [
    { id: "one", name: "Titre", template },
    { id: "two", name: "titre", template },
    { id: "bad", name: "Mauvais", template: { ...template, type: "unknown" } },
  ] });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.reusableComponents?.map((entry) => entry.name), ["Titre"]);
});


test("les composants composites conservent leurs enfants et leurs positions relatives après sérialisation", () => {
  const project = createStarterProject("standalone");
  const first = { ...project.widgets[0]!, id: "template-composite-1", x: 0, y: 0, reusableComponentId: undefined, reusableComponentChildIndex: undefined };
  const second = { ...project.widgets[0]!, id: "template-composite-2", name: "sous-titre", text: "Sous-titre", x: 36, y: 52, reusableComponentId: undefined, reusableComponentChildIndex: undefined };
  project.reusableComponents = [{ id: "composite-card", name: "Carte de statistiques", template: first, children: [first, second] }];
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const composite = parsed.project.reusableComponents?.[0];
  assert.equal(composite?.name, "Carte de statistiques");
  assert.equal(composite?.children?.length, 2);
  assert.equal(composite?.children?.[0]?.x, 0);
  assert.equal(composite?.children?.[1]?.x, 36);
  assert.equal(composite?.children?.[1]?.y, 52);
});

test("les propriétés exposées des composants composites survivent à l’export/import", () => {
  const project = createStarterProject("standalone");
  const first = { ...project.widgets[0]!, id: "prop-template-1", x: 0, y: 0, reusableComponentId: undefined, reusableComponentChildIndex: undefined };
  const second = { ...project.widgets[0]!, id: "prop-template-2", name: "label", text: "Titre par défaut", x: 0, y: 44, reusableComponentId: undefined, reusableComponentChildIndex: undefined };
  project.reusableComponents = [{
    id: "card-props", name: "Carte configurable", template: first, children: [first, second],
    properties: [{ key: "title", label: "Titre", defaultValue: "Statistiques", childIndex: 1, field: "text" }],
  }];
  const parsed = parseProject(JSON.parse(serializeProject(project)));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.reusableComponents?.[0]?.properties, [{ key: "title", label: "Titre", defaultValue: "Statistiques", childIndex: 1, field: "text" }]);
});

test("les propriétés exposées invalides sont écartées à l’import", () => {
  const project = createStarterProject("standalone");
  const template = { ...project.widgets[0]!, id: "property-template", x: 0, y: 0 };
  const parsed = parseProject({ ...project, reusableComponents: [{
    id: "safe-component", name: "Composant sûr", template,
    properties: [
      { key: "title", label: "Titre", defaultValue: "OK", childIndex: 0, field: "text" },
      { key: "bad", label: "Champ interdit", defaultValue: "x", childIndex: 0, field: "script.source" },
      { key: "orphan", label: "Enfant absent", defaultValue: "x", childIndex: 4, field: "text" },
    ],
  }] });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.project.reusableComponents?.[0]?.properties?.map((property) => property.key), ["title"]);
});
