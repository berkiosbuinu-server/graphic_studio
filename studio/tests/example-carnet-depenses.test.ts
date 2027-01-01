import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

const here = dirname(fileURLToPath(import.meta.url));
const project = JSON.parse(readFileSync(resolve(here, "../../examples/berkios-code/1.3/code-composants/11-carnet-depenses-100-commandes.berkios.json"), "utf8"));
const widgets: any[] = project.interfaces[0].widgets;

/** Simule le Studio : composants retrouvés par id, nom ou libellé ; variables « $nom » en mémoire. */
function createApp(answers: { confirm?: boolean } = {}) {
  const values = new Map<string, string>(); const messages: { message: string; kind?: string }[] = [];
  const colors = new Map<string, string>(); const downloads: { name: string; content: string }[] = []; const calls: string[] = [];
  const find = (ref: string) => widgets.find((w) => w.id === ref || w.name === ref || (w.text || "").trim().toLowerCase() === ref.trim().toLowerCase());
  const key = (ref: string) => (ref.startsWith("$") ? ref : find(ref)!.id);
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || Boolean(find(ref)),
    get: (ref) => values.get(key(ref)) ?? "",
    set: (ref, v) => { values.set(key(ref), v); },
    visibility: () => {}, open: () => {},
    notify: (message, kind) => { messages.push({ message, kind }); },
    focus: (ref) => { calls.push(`focus:${key(ref)}`); },
    style: (ref, prop, value) => { colors.set(`${key(ref)}.${prop}`, value); },
    animate: (ref, kind) => { calls.push(`animate:${key(ref)}:${kind}`); },
    download: (name, content) => { downloads.push({ name, content }); },
    beep: () => { calls.push("beep"); },
    confirm: async () => answers.confirm ?? true,
  };
  const fire = async (id: string, event: "click" | "load" = "click") => {
    const before = messages.length;
    const result = runComponentScriptSource(widgets.find((w) => w.id === id).script.source, event, host);
    await (result as { pending?: Promise<unknown> }).pending;
    return { ok: result.ok, error: result.error, messages: messages.slice(before) };
  };
  const fill = (name: string, value: string) => values.set(key(name), value);
  return { values, fire, fill, colors, downloads, calls, get: (n: string) => values.get(key(n)) ?? "" };
}

test("tous les scripts de l'exemple sont valides (aucun diagnostic) et utilisent les nouvelles commandes", () => {
  const scripted = widgets.filter((w) => w.script?.source);
  assert.equal(scripted.length, 6);
  for (const w of scripted) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id);
  assert.match(widgets.find((w) => w.id === "ajouter").script.source, /obligatoire[\s\S]*verifier[\s\S]*est-date[\s\S]*liste-ajouter/);
});

test("Ajouter : valide la saisie, alimente la liste, calcule total, moyenne et échéance", async () => {
  const app = createApp();
  app.fill("libelle", "loyer octobre"); app.fill("montant", "450.5"); app.fill("date", "2026-10-21");
  const first = await app.fire("ajouter");
  assert.equal(first.ok, true, first.error);
  assert.equal(app.get("depenses"), "Loyer Octobre (2026-10-21)");
  assert.equal(app.get("total"), "450,50"); assert.equal(app.get("moyenne"), "450.5"); assert.equal(app.get("echeance"), "2026-11-21");
  assert.equal(app.get("libelle"), ""); assert.equal(app.get("montant"), "");
  assert.deepEqual(first.messages.map((m) => m.message), ["Dépense ajoutée : Loyer Octobre"]);
  assert.ok(app.calls.includes("focus:libelle"));

  app.fill("libelle", "courses"); app.fill("montant", "49,5"); app.fill("date", "2026-10-22");
  assert.equal((await app.fire("ajouter")).ok, true);
  assert.equal(app.get("depenses"), "Loyer Octobre (2026-10-21), Courses (2026-10-22)");
  assert.equal(app.get("total"), "500,00"); assert.equal(app.get("moyenne"), "250");
});

test("Ajouter refuse les saisies invalides avec un message clair et ne modifie rien", async () => {
  const app = createApp();
  app.fill("libelle", "x"); app.fill("date", "2026-10-21");
  let r = await app.fire("ajouter"); assert.equal(r.ok, false); assert.match(r.error!, /« montant » est obligatoire/);
  app.fill("montant", "-5");
  r = await app.fire("ajouter"); assert.equal(r.ok, false); assert.match(r.error!, /montant doit être positif/);
  app.fill("montant", "5"); app.fill("date", "2026-02-30");
  r = await app.fire("ajouter"); assert.equal(r.ok, false); assert.match(r.error!, /date n'est pas valide/);
  assert.equal(app.get("depenses"), ""); assert.equal(app.get("total"), "");
});

test("Trier, exporter, vérifier l'échéance et effacer", async () => {
  const app = createApp();
  assert.match((await app.fire("exporter")).error!, /Aucune dépense à exporter/);
  for (const [l, m, d] of [["loyer", "450.5", "2026-10-21"], ["courses", "49.5", "2026-10-22"], ["courses", "10", "2026-10-22"]]) { app.fill("libelle", l); app.fill("montant", m); app.fill("date", d); await app.fire("ajouter"); }
  await app.fire("trier");
  assert.equal(app.get("depenses"), "Courses (2026-10-22), Loyer (2026-10-21)");
  const exp = await app.fire("exporter"); assert.equal(exp.ok, true, exp.error);
  assert.deepEqual(app.downloads, [{ name: "depenses.txt", content: "Courses (2026-10-22) | Loyer (2026-10-21) — Total : 510,00" }]);
  // Échéance dans le passé → « En retard » en rouge ; dans le futur → vert.
  app.fill("echeance", "2020-01-01");
  assert.equal((await app.fire("rappel")).ok, true);
  assert.equal(app.get("statut"), "En retard"); assert.equal(app.colors.get("statut.color"), "#d32f2f");
  app.fill("echeance", "2999-01-01"); await app.fire("rappel");
  assert.equal(app.get("statut"), "Dans les temps"); assert.equal(app.colors.get("statut.color"), "#2e7d32");
  assert.ok(app.calls.includes("animate:statut:pulse"));
  // Effacer : refusé puis accepté.
  const refused = createApp({ confirm: false }); refused.fill("depenses", "A (2026-01-01)"); refused.fill("total", "5");
  assert.deepEqual((await refused.fire("effacer")).messages.map((m) => m.message), ["Rien n'a été effacé."]); assert.equal(refused.get("total"), "5");
  const r = await app.fire("effacer");
  assert.deepEqual(r.messages.map((m) => m.message), ["Carnet vidé."]); assert.equal(app.get("depenses"), ""); assert.equal(app.get("total"), "");
});

test("Au chargement, la date du jour est préremplie", async () => {
  const app = createApp();
  assert.equal((await app.fire("titre", "load")).ok, true);
  assert.match(app.get("date"), /^\d{4}-\d{2}-\d{2}$/);
});
