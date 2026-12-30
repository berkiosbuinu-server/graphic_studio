import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("les composants de navigation reçoivent une action configurable à leur création", () => {
  const defaults = source.slice(source.indexOf("const componentActionDefaults"), source.indexOf("const defaultAction", source.indexOf("const componentActionDefaults")));
  for (const id of [
    '"layout.navbar": { type: "open-interface"',
    '"layout.sidebarmenu": { type: "open-interface"',
    '"layout.sidebar.navigation": { type: "open-interface"',
    '"navigation.tabbar": { type: "open-interface"',
    '"navigation.breadcrumb.trail": { type: "open-interface"',
    '"layout.lien.hypertexte.cliquable": { type: "open-link"',
  ]) assert.ok(defaults.includes(id), `action manquante : ${id}`);
});

test("les composants de formulaire et de fenêtre ont des actions par défaut utiles", () => {
  assert.ok(source.includes('"layout.bouton.reinitialisation.formulaire": { type: "reset-form"'));
  assert.ok(source.includes('"layout.valider.annuler": { type: "submit-form"'));
  assert.ok(source.includes('"layout.closebutton": { type: "close-interface"'));
});

test("les actions par défaut sont conservées dans le modèle du composant", () => {
  assert.match(source, /w\.buttonAction = \{ type: defaultAction\.type/);
  assert.match(source, /firstOtherInterface/);
});

test("les composants export, impression et actualisation déclenchent des actions natives", () => {
  assert.ok(source.includes('"layout.bouton.exportation.donnees": { type: "write-file"'));
  assert.ok(source.includes('"layout.bouton.impression.directe": { type: "print-page"'));
  assert.ok(source.includes('"layout.refreshbutton": { type: "refresh-data"'));
  assert.ok(source.includes('await refreshBoundWidgets(true)'));
  assert.ok(source.includes('window.print()'));
});

test("les nouvelles actions sont reconnues par le modèle de projet", () => {
  const model = readFileSync(new URL("../src/model/project.ts", import.meta.url), "utf8");
  assert.match(model, /"open-interface", "navigate-content", "toggle-sidebar", "open-link", "close-interface"/);
  assert.match(model, /linkUrl\?: string/);
  assert.ok(source.includes('["refresh-data", "Actualiser les données liées"]'));
  assert.ok(source.includes('["print-page", "Imprimer l’interface"]'));
  assert.ok(source.includes('["open-link", "Ouvrir un lien externe"]'));
  assert.ok(source.includes('url.protocol.toLowerCase()'));
});


test("les liens externes valident les protocoles autorisés et refusent les autres", () => {
  assert.ok(source.includes('["http:", "https:", "mailto:", "tel:"]'));
  assert.ok(source.includes('Protocole de lien refusé'));
  assert.ok(source.includes('window.open(url.href, "_blank", "noopener,noreferrer")'));
});
