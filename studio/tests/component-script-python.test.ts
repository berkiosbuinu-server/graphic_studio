import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runScriptStatements, type ScriptHost } from "../src/model/component-script.ts";

test("un bloc python conserve le code Python indenté sans le parser comme commandes BERKIOS", () => {
  const parsed = parseComponentScript(`quand clic:\n    python :\n        from PIL import Image\n        image = Image.open("photo.jpg")\n        image.convert("L").save("photo-gris.jpg")\n    set "$termine" "oui"`);
  assert.deepEqual(parsed.diagnostics, []);
  const statements = parsed.handlers.click || [];
  assert.equal(statements[0]?.command, "python");
  assert.match(statements[0]?.args[0] || "", /from PIL import Image/);
  assert.match(statements[0]?.args[0] || "", /image\.convert\("L"\)/);
  assert.equal(statements[1]?.command, "set");
});

test("un bloc python appelle le Bridge et expose ses sorties aux variables BERKIOS", async () => {
  const parsed = parseComponentScript(`quand clic:\n    python:\n        print("image traitée")`);
  assert.deepEqual(parsed.diagnostics, []);
  const values = new Map<string, string>();
  let received = "";
  const host: ScriptHost = {
    has: (name) => values.has(name),
    get: (name) => values.get(name) || "",
    set: (name, value) => { values.set(name, value); },
    notify: () => {},
    open: () => {},
    python: async (code) => { received = code; return { ok:true, stdout:"image traitée\n", stderr:"" }; },
  };
  const result = runScriptStatements(parsed.handlers.click || [], host);
  assert.ok(result.pending);
  const completed = await result.pending;
  assert.equal(completed.ok, true);
  assert.equal(received.trim(), 'print("image traitée")');
  assert.equal(values.get("$python_sortie"), "image traitée\n");
  assert.equal(values.get("$python_ok"), "true");
});

test("un bloc python signale clairement l'absence du moteur", () => {
  const parsed = parseComponentScript(`quand clic:\n    python:\n        print("test")`);
  const host: ScriptHost = { has:()=>false, get:()=>"", set:()=>{}, notify:()=>{}, open:()=>{} };
  const result = runScriptStatements(parsed.handlers.click || [], host);
  assert.equal(result.ok, false);
  assert.match(result.error || "", /Exécution Python indisponible/);
});


test("les références de propriétés BERKIOS sont injectées comme littéraux sûrs dans Python", async () => {
  const parsed = parseComponentScript(`quand clic:
    python:
        image_path = {{berkios.image_path}}
        print(image_path)`);
  assert.deepEqual(parsed.diagnostics, []);
  const values = new Map<string, string>([["image_path", "C:\\Images\\photo.jpg"]]);
  let received = "";
  const host: ScriptHost = {
    has: (name) => values.has(name),
    get: (name) => values.get(name) || "",
    set: (name, value) => { values.set(name, value); },
    notify: () => {},
    open: () => {},
    python: async (code) => { received = code; return { ok:true, stdout:"", stderr:"" }; },
  };
  const result = runScriptStatements(parsed.handlers.click || [], host);
  assert.ok(result.pending);
  await result.pending;
  assert.equal(received.split("\n")[0], `image_path = ${JSON.stringify("C:\\Images\\photo.jpg")}`);
  assert.equal(received.split("\n")[1], "print(image_path)");
});


test("print Python affiche un message visible par défaut", async () => {
  const parsed = parseComponentScript(`quand clic:
    python:
        print("Bonjour depuis Python")`);
  const values = new Map<string, string>();
  const messages: string[] = [];
  const host: ScriptHost = {
    has: (name) => values.has(name),
    get: (name) => values.get(name) || "",
    set: (name, value) => { values.set(name, value); },
    notify: (message) => { messages.push(message); },
    open: () => {},
    python: async () => ({ ok:true, stdout:"Bonjour depuis Python\n", stderr:"", widget_outputs:[] } as any),
  };
  const result = runScriptStatements(parsed.handlers.click || [], host);
  assert.ok(result.pending);
  await result.pending;
  assert.deepEqual(messages, ["Bonjour depuis Python"]);
});

test("print Python peut mettre à jour directement un composant BERKIOS", async () => {
  const parsed = parseComponentScript(`quand clic:
    python:
        print("Calcul terminé", target="result")`);
  const values = new Map<string, string>();
  const messages: string[] = [];
  const host: ScriptHost = {
    has: (name) => values.has(name),
    get: (name) => values.get(name) || "",
    set: (name, value) => { values.set(name, value); },
    notify: (message) => { messages.push(message); },
    open: () => {},
    python: async () => ({ ok:true, stdout:"", stderr:"", widget_outputs:[{target:"result",text:"Calcul terminé\n"},{target:"result",text:"Ligne 2\n"}] } as any),
  };
  const result = runScriptStatements(parsed.handlers.click || [], host);
  assert.ok(result.pending);
  await result.pending;
  assert.equal(values.get("result"), "Calcul terminé\nLigne 2\n");
  assert.deepEqual(messages, []);
});
