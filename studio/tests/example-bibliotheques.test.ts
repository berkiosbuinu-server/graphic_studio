// Les exemples avec bibliothèques doivent s'ouvrir, et chaque script doit s'analyser sans diagnostic une fois les bibliothèques actives.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, resolveScriptCommand } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";

const dir = new URL("../../examples/Library/", import.meta.url);
// Un sous-dossier par bibliothèque ; les exemples numérotés « 0x- » sont les applications complètes.
const files = (readdirSync(dir, { recursive: true }) as string[]).map((f) => f.replaceAll("\\", "/")).filter((f) => /(^|\/)0\d-[^/]+\.berkios\.json$/.test(f));

test("il existe au moins un exemple avec bibliothèque", () => assert.ok(files.length >= 1));

for (const file of files) {
  test(`${file} : projet valide, bibliothèques embarquées, scripts sans diagnostic`, () => {
    const parsed: any = parseProject(JSON.parse(readFileSync(new URL(file, dir), "utf8")));
    assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
    const project = parsed.project;
    assert.ok(project.libraries?.length >= 1, "aucune bibliothèque embarquée");
    setActiveLibraries(project.libraries, (n) => resolveScriptCommand(n) !== undefined);
    try {
      let scripts = 0;
      for (const w of project.widgets) {
        if (!w.script?.source) continue;
        scripts++;
        assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], `${w.id}`);
      }
      // Un exemple de composant natif autonome (ex. lecteur PDF) peut légitimement ne pas embarquer de script BERKIOS CODE.
      assert.ok(scripts >= 1 || project.widgets.some((w: any) => w.type === "pdfreader"), "aucun script ni composant PDF natif");
    } finally { clearActiveLibraries(); }
  });
}

test("le bloc-notes développe les commandes de la bibliothèque systeme en commandes intégrées", () => {
  const project: any = (parseProject(JSON.parse(readFileSync(new URL("systeme/01-bloc-notes-systeme.berkios.json", dir), "utf8"))) as any).project;
  setActiveLibraries(project.libraries, (n) => resolveScriptCommand(n) !== undefined);
  try {
    const steps = (id: string) => Object.values(parseComponentScript(project.widgets.find((w: any) => w.id === id).script.source).handlers).flat().map((s: any) => [s.command, ...s.args]);
    assert.deepEqual(steps("sauvegarder")[0], ["store", "bloc-note", "note"]);
    assert.deepEqual(steps("restaurer")[0], ["recall", "bloc-note", "note", "Aucune note mémorisée"]);
    assert.deepEqual(steps("copier")[0], ["clipboardcopy", "note"]);
    assert.deepEqual(steps("exporter")[1], ["download", "bloc-note.txt", "note"]);
    assert.deepEqual(steps("titre")[0], ["recall", "bloc-note", "note", "Ma première note"]);
  } finally { clearActiveLibraries(); }
});

// ───── exécution réelle de l'exemple 02 (datetime + systeme) ─────
import { runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

const pad2 = (n: number) => String(n).padStart(2, "0");
const isoPlus = (days: number) => { const n = new Date(); const d = new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate() + days)); return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; };

function openExample02() {
  const project: any = (parseProject(JSON.parse(readFileSync(new URL("datetime/02-echeances-datetime.berkios.json", dir), "utf8"))) as any).project;
  setActiveLibraries(project.libraries, (n) => resolveScriptCommand(n) !== undefined);
  const values = new Map<string, string>(project.widgets.filter((w: any) => w.type === "input").map((w: any) => [w.id, ""]));
  const store: Record<string, string> = {};
  const copied: string[] = [];
  const messages: string[] = [];
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || values.has(r), get: (r) => values.get(r) ?? "", set: (r, v) => { values.set(r, v); },
    visibility: () => {}, notify: (m) => { messages.push(m); }, open: () => {},
    store: (k, v) => { store[k] = v; }, recall: (k) => store[k], clipboard: async (t) => { copied.push(t); },
  };
  const press = (id: string, event: "click" | "load" = "click") => runComponentScriptSource(project.widgets.find((w: any) => w.id === id).script.source, event, host);
  return { values, store, copied, messages, press };
}

test("exemple 02 : au chargement, l'heure, le jour et l'échéance à 30 jours sont remplis", () => {
  const app = openExample02();
  try {
    assert.equal(app.press("titre", "load").ok, true);
    assert.match(app.values.get("maintenant")!, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    assert.ok(["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].includes(app.values.get("jour")!.toLowerCase()));
    assert.equal(app.values.get("echeance"), isoPlus(30));
  } finally { clearActiveLibraries(); }
});

test("exemple 02 : Calculer, puis Copier le résumé (bibliothèque systeme)", async () => {
  const app = openExample02();
  try {
    app.values.set("echeance", isoPlus(10));
    assert.equal(app.press("calculer").ok, true);
    assert.equal(app.values.get("reste"), "10");
    assert.equal(app.values.get("etat"), "false");
    const r = app.press("copier");
    assert.equal(r.ok, true, r.error);
    await (r as any).pending;
    const [y, m, d] = isoPlus(10).split("-");
    assert.equal(app.values.get("resume"), `Échéance le ${d}/${m}/${y} — 10 jour(s)`);
    assert.deepEqual(app.copied, [app.values.get("resume")]);
    assert.equal(app.values.get("echeance"), isoPlus(10), "le champ date n'est pas reformaté");
    app.values.set("echeance", isoPlus(-2));
    app.press("calculer");
    assert.equal(app.values.get("reste"), "-2");
    assert.equal(app.values.get("etat"), "true");
  } finally { clearActiveLibraries(); }
});

test("exemple 02 : le chronomètre mémorise puis affiche une durée HH:MM:SS", () => {
  const app = openExample02();
  try {
    assert.equal(app.press("lire").ok, false, "lecture sans démarrage refusée");
    assert.equal(app.press("demarrer").ok, true);
    assert.ok(app.store["chrono-exemple"], "horodatage mémorisé");
    app.store["chrono-exemple"] = String(Math.floor(Date.now() / 1000) - 3725);
    assert.equal(app.press("lire").ok, true);
    assert.match(app.values.get("duree")!, /^01:02:0[5-9]$/);
  } finally { clearActiveLibraries(); }
});
