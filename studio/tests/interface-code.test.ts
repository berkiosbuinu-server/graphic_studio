import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { duplicateInterface } from "../src/model/interfaces.ts";
import { parseProject, createEmptyProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";

function host() {
  const values = new Map<string, string>();
  const messages: string[] = [];
  const h = {
    has: (r: string) => r.startsWith("$") || r === "Total",
    get: (r: string) => values.get(r) ?? "",
    set: (r: string, v: string) => { values.set(r, v); },
    notify: (m: string) => { messages.push(m); },
  } as unknown as ScriptHost;
  return { host: h, values, messages };
}

test("le modèle proposé dans l'éditeur du code d'interface est valide et définit ses variables", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  const template = /const INTERFACE_CODE_TEMPLATE = `([\s\S]*?)`;/.exec(main)![1];
  assert.deepEqual(parseComponentScript(template, { scope: "interface" }).diagnostics, []);
  const { host: h, values } = host();
  assert.equal(runInterfaceScript(template, h).ok, true);
  assert.equal(values.get("$devise"), "CDF");
  assert.equal(values.get("$total"), "0");
  const widget = 'quand clic\n  $p = ttc 100\n  set "$prix" "{$p}"';
  assert.equal(runComponentScriptSource(widget, "click", h, template).ok, true);
  assert.equal(values.get("$prix"), "116");
  assert.equal(values.get("$taux"), "", "la variable locale $taux est restaurée après l'appel");
});

test("le code d'une interface est enregistré, relu, plafonné et copié avec l'interface", () => {
  const project = createEmptyProject("standalone");
  project.interfaces[0].script = { language: "fr", source: "$total = 0\n" };
  const parsed = parseProject(JSON.parse(JSON.stringify(project)));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.project.interfaces[0].script?.source, "$total = 0\n");
  const copy = duplicateInterface(parsed.project, parsed.project.interfaces[0].id)!;
  assert.equal(copy.script?.source, "$total = 0\n");
  copy.script!.source = "autre";
  assert.equal(parsed.project.interfaces[0].script?.source, "$total = 0\n");
  const empty = JSON.parse(JSON.stringify(project));
  empty.interfaces[0].script = { language: "fr", source: "   " };
  const reread = parseProject(empty);
  assert.equal(reread.ok && reread.project.interfaces[0].script, undefined);
});

test("l'exemple 15 (code d'interface) calcule le TTC avec la fonction et les variables globales de l'interface", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/code-composants/15-code-interface-variables-globales.berkios.json", import.meta.url), "utf8"));
  assert.equal(parseProject(project).ok, true);
  const iface = project.interfaces[0];
  const compute = iface.widgets.find((w: any) => w.id === "compute");
  const values = new Map<string, string>([["Prix unitaire", "12,5"], ["Quantité", "4"]]);
  const messages: string[] = [];
  const h = {
    has: (r: string) => r.startsWith("$") || values.has(r) || r === "Total de ligne",
    get: (r: string) => values.get(r) ?? "",
    set: (r: string, v: string) => { values.set(r, v); },
    notify: (m: string) => { messages.push(m); },
  } as unknown as ScriptHost;
  assert.deepEqual(parseComponentScript(iface.script.source, { scope: "interface" }).diagnostics, []);
  assert.deepEqual(parseComponentScript(compute.script.source, { interfaceSource: iface.script.source }).diagnostics, []);
  assert.equal(runInterfaceScript(iface.script.source, h).ok, true);
  assert.equal(runComponentScriptSource(compute.script.source, "click", h, iface.script.source).ok, true);
  assert.equal(values.get("Total de ligne"), "58 CDF");
  assert.equal(values.get("$lignes"), "1");
  assert.equal(values.get("$part"), "", "la variable locale $part n'est pas visible hors de la fonction");
});
