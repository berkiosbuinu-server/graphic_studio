import { fileURLToPath } from 'node:url';
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseProject } from "../src/model/project.ts";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const model = readFileSync(new URL("../src/model/project.ts", import.meta.url), "utf8");

test("l’inspecteur expose une configuration JSON des événements", () => {
  assert.match(source, /data-f="eventsJson"/);
  assert.match(source, /case "eventsJson"/);
  assert.match(source, /JSON\.parse\(t\.value \|\| "\[\]"\)/);
});

test("les événements configurés sont déclenchés depuis les interactions de l’aperçu", () => {
  assert.match(source, /async function runWidgetEvents\(widget: BerkiosWidget \| undefined, eventName:/);
  assert.match(source, /runWidgetEvents\(getWidget\(eventRoot\.dataset\.widget \|\| null\), "click"\)/);
  assert.match(source, /runWidgetEvents\(getWidget\(changedRoot\.dataset\.widget \|\| null\), "change"\)/);
  assert.match(source, /runWidgetEvents\(getWidget\(root\.dataset\.widget \|\| null\), "focus"\)/);
  assert.match(source, /runWidgetEvents\(getWidget\(root\.dataset\.widget \|\| null\), "blur"\)/);
  assert.match(model, /export interface WidgetEvent/);
});

test("les actions d’événement sont limitées à une liste autorisée", () => {
  assert.match(source, /const allowed = new Set\(\["message", "open-link", "open-interface"/);
  assert.match(source, /Action d’événement non prise en charge/);
});


test("les événements acceptent les conditions et les actions de formulaire", () => {
  assert.match(source, /function eventConditionMatches\(condition: unknown\)/);
  assert.match(source, /action\.when !== undefined && !eventConditionMatches\(action\.when\)/);
  assert.match(source, /"set-value", "increment-value", "decrement-value", "calculate", "reset-form", "submit-form", "save-form-local", "restore-form-local"/);
  assert.match(source, /if \(action\.type === "set-value"\)/);
});


test("les événements prennent en charge les messages localisés et les actions de calcul", () => {
  assert.match(source, /action\.messages/);
  assert.match(source, /messages\[language\] \?\? messages\["fr"\]/);
  assert.match(source, /action\.type === "increment-value"/);
  assert.match(source, /action\.type === "calculate"/);
  assert.match(model, /messages\?: Partial<Record<"fr" \| "en" \| "es" \| "sw" \| "ar", string>>/);
});


test("les dix exemples d’événements sont importables et fournissent cinq langues", () => {
  const folder = resolve(fileURLToPath(new URL("../../examples/visuel/1.3/evenements/", import.meta.url)));
  const files = readdirSync(folder).filter((name: string) => name.endsWith(".berkios.json"));
  assert.equal(files.length, 10);
  for (const file of files) {
    const project = JSON.parse(readFileSync(resolve(folder, file), "utf8"));
    assert.equal(project.schemaVersion, "1.3");
    const parsed = parseProject(project);
    assert.equal(parsed.ok, true, `${file} doit être accepté par le modèle de projet`);
    assert.ok(project.widgets.some((widget: any) => widget.events?.length));
    const actions = project.widgets.flatMap((widget: any) => widget.events.flatMap((event: any) => event.actions));
    const localized = actions.find((action: any) => action.messages);
    assert.ok(localized, `${file} doit inclure un message traduit`);
    for (const lang of ["fr", "en", "es", "sw", "ar"]) assert.equal(typeof localized.messages[lang], "string");
  }
});

test("les événements acceptent une syntaxe de programmation localisée", () => {
  assert.match(source, /function normalizeLocalizedEventObject\(value: unknown\)/);
  assert.match(source, /operateur: "operator"/);
  assert.match(source, /champGauche: "leftWidgetId"/);
  assert.match(source, /multiplier: "multiply"/);
  assert.match(source, /clic: "click"/);
  assert.match(source, /normalizeLocalizedEventObject\(rawAction\)/);
});

test("les calculs acceptent les symboles mathématiques et ne retombent pas sur l’addition", () => {
  assert.ok(source.includes('"*": "multiply"'));
  assert.ok(source.includes('"×": "multiply"'));
  assert.ok(source.includes('op === "multiply" ? a * b'));
  assert.ok(source.includes(': NaN;'));
  const generator = readFileSync(new URL("../../bridge/generator.mjs", import.meta.url), "utf8");
  assert.ok(generator.includes("'*':'multiply'"));
  assert.ok(generator.includes("op == 'multiply' ? a * b"));
});


test("chaque bouton de la calculatrice scientifique contient du code BERKIOS CODE exécuté par le Studio", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/calculatrice-scientifique.berkios.json", import.meta.url), "utf8"));
  const widgets = project.interfaces[0].widgets;
  assert.equal(widgets.find((widget: any) => widget.id === "ecran")?.type, "label");
  const buttons = widgets.filter((widget: any) => widget.type === "button");
  assert.ok(buttons.length >= 25);
  for (const button of buttons) {
    assert.ok(button.script?.source?.includes("quand clic"), `Le bouton ${button.text} doit contenir un script`);
    assert.match(button.script.source, /"ecran"/);
  }
  const parsed = parseProject(project);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.match(parsed.project.widgets.find((widget: any) => widget.id === "key8")?.script?.source || "", /ajouter "ecran" "9"/);
  assert.match(source, /function runComponentScript\(widget: BerkiosWidget \| undefined, eventName/);
  assert.match(source, /runComponentScriptSource\(source, eventName, createScriptHost\(\), interfaceCode\(\)\)/);
  assert.match(source, /function evaluateCalculatorExpression\(source/);
});



test("l’inspecteur fournit un éditeur visuel pour ajouter et supprimer des actions", () => {
  assert.match(source, /function eventBuilderMarkup\(w: BerkiosWidget\): string/);
  assert.match(source, /data-event-kind/);
  assert.match(source, /data-event-action/);
  assert.match(source, /data-event-add/);
  assert.match(source, /data-event-remove/);
  assert.match(source, /widget\.events\.push\(\{ event: eventName/);
  assert.match(source, /action = \{ type: actionType, command: value, args: \[\] \}/);
});

test("l’éditeur visuel configure les conditions et les actions ciblant un composant", () => {
  assert.match(source, /data-event-condition-enabled/);
  assert.match(source, /data-event-condition-widget/);
  assert.match(source, /data-event-condition-operator/);
  assert.match(source, /data-event-condition-value/);
  assert.match(source, /data-event-target/);
  assert.match(source, /action\.when = \{ widgetId, operator, value: conditionValue \}/);
  assert.match(source, /targetWidgetId, \.\.\.\(actionType === "set-value"/);
});
