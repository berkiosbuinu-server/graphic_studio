// Exemple examples/berkios-code/1.3/progression/atelier-progression.berkios.json : projet valide, scripts sans diagnostic, scénarios simulés.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import { PROGRESS_STYLES, defaultProgressStyleFor, renderProgress } from "../src/model/progress-styles.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/progression/atelier-progression.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const face = (id: string) => project.interfaces.find((i: any) => i.id === id);
const styleOf = (w: any) => w.progressStyle ?? defaultProgressStyleFor(w.componentId);
const isProgress = (w: any) => /progress|gauge/.test(w.componentId ?? "");

function run(ifaceId: string) {
  const iface = face(ifaceId); const code: string = iface.script.source;
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", visible: w.visible !== false }]));
  const vars = new Map<string, string>(); const errors: string[] = []; const beeps: number[] = []; const opened: string[] = [];
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => /^\$[\p{L}_][\p{L}\p{N}_]*$/u.test(r) || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: (r: string, how: string) => { const s = need(r); s.visible = how === "show" ? true : how === "hide" ? false : !s.visible; },
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); }, open: (t: string) => { opened.push(t); },
    store: () => {}, recall: () => null, forget: () => {}, style: () => {}, beep: (f: number) => { beeps.push(f); },
  } as unknown as ScriptHost;
  const exec = (src: string, ev: "click" | "load" = "click") => { const r = runComponentScriptSource(src, ev, host, code); if (!r.ok) errors.push(r.error ?? "erreur"); return r; };
  const g = {
    vars, state, errors, beeps, opened,
    text: (id: string) => String(state.get(id).text), visible: (id: string) => state.get(id).visible as boolean,
    click: (id: string) => exec(iface.widgets.find((w: any) => w.id === id).script.source),
    call: (name: string) => exec(`quand clic\n  ${name}`),
    start: () => { const r = runInterfaceScript(code, host); if (!r.ok) errors.push(r.error ?? "erreur"); exec(iface.widgets.find((w: any) => w.id.endsWith("_init")).script.source, "load"); return g; },
  };
  return g;
}

test("projet valide : 4 interfaces, navigation et scripts sans diagnostic", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.deepEqual(project.interfaces.map((i: any) => i.name), ["Galerie", "Chargements", "Installation", "Minuteur"]);
  const names = project.interfaces.map((i: any) => i.name);
  for (const iface of project.interfaces) {
    if (iface.script?.source) assert.deepEqual(parseComponentScript(iface.script.source, { scope: "interface" }).diagnostics, [], iface.id);
    for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: iface.script?.source }).diagnostics, [], `${iface.id}/${w.id}`);
    const navs = iface.widgets.filter((w: any) => w.id.startsWith("nav_"));
    assert.equal(navs.length, 4);
    for (const n of navs) assert.ok(names.some((name: string) => n.script.source.includes(`aller "${name}"`)), n.id);
  }
  const ids = project.interfaces.flatMap((i: any) => i.widgets.map((w: any) => w.id));
  assert.equal(new Set(ids).size, ids.length, "identifiants de composants uniques dans tout le projet");
});

test("les 12 styles sont utilisés dans la galerie et les chargements ; chaque composant se rend sans erreur", () => {
  for (const id of ["galerie", "chargements"]) {
    const styles = face(id).widgets.filter(isProgress).map(styleOf).sort();
    assert.deepEqual(styles, PROGRESS_STYLES.map((s) => s.id).sort(), id);
  }
  assert.ok(face("chargements").widgets.filter(isProgress).every((w: any) => w.progressIndeterminate === true));
  for (const iface of project.interfaces) for (const w of iface.widgets.filter(isProgress)) {
    const r = renderProgress({ style: styleOf(w), percent: w.progressValue ?? 0, indeterminate: w.progressIndeterminate, count: w.progressCount, color: w.progressColor, uid: w.id });
    assert.match(r.html, /role="progressbar"/, `${iface.id}/${w.id}`);
  }
  const used = new Set(project.interfaces.flatMap((i: any) => i.widgets.filter(isProgress).map((w: any) => w.progressStyle)));
  assert.ok(used.has("clock") && used.has("snake") && used.has("playstore"));
});

test("galerie : une valeur pilote les 12 barres ; pause, ±10, vitesse et retour à 0", () => {
  const g = run("galerie").start();
  const bars = face("galerie").widgets.filter(isProgress).map((w: any) => w.id);
  assert.equal(bars.length, 12);
  for (let i = 0; i < 5; i++) g.call("tic");
  for (const id of bars) assert.equal(g.text(id), "5", id);
  assert.equal(g.text("g_val"), "Valeur : 5 %");
  g.click("g_vit"); assert.equal(g.vars.get("$pas"), "2"); assert.equal(g.text("g_vit"), "Vitesse ×2"); g.call("tic"); assert.equal(g.vars.get("$v"), "7");
  g.click("g_vit"); g.click("g_vit"); assert.equal(g.vars.get("$pas"), "1", "×4 puis retour à ×1");
  g.click("g_play"); assert.equal(g.vars.get("$actif"), "0"); assert.equal(g.text("g_play"), "▶ Lecture"); g.call("tic"); assert.equal(g.vars.get("$v"), "7", "en pause");
  g.click("g_play"); assert.equal(g.vars.get("$actif"), "1"); assert.equal(g.text("g_play"), "⏸ Pause");
  g.click("g_plus"); assert.equal(g.text("g_clock"), "17"); g.click("g_moins"); g.click("g_moins"); assert.equal(g.text("g_wave"), "0", "plancher à 0"); 
  for (let i = 0; i < 10; i++) g.click("g_plus"); assert.equal(g.text("g_gauge"), "100", "plafond à 100");
  g.call("tic"); assert.equal(g.vars.get("$v"), "0", "retour à 0 après 100");
  g.click("g_zero"); assert.equal(g.text("g_snake"), "0");
  assert.deepEqual(g.errors, []);
});

test("installation : connexion → téléchargement → vérification → installation → terminé, puis recommencer", () => {
  const g = run("installation").start();
  assert.equal(g.vars.get("$phase"), "0"); for (const id of ["in_ring_ind", "in_ring_det", "in_wave", "in_bar_ind", "in_bar"]) assert.equal(g.visible(id), false, id);
  g.click("in_btn"); assert.equal(g.vars.get("$phase"), "1");
  assert.equal(g.visible("in_ring_ind"), true); assert.equal(g.visible("in_bar_ind"), true); assert.equal(g.visible("in_bar"), false);
  for (let i = 0; i < 12; i++) g.call("tic");
  assert.equal(g.vars.get("$phase"), "2"); assert.equal(g.visible("in_ring_det"), true); assert.equal(g.visible("in_ring_ind"), false); assert.equal(g.text("in_steps"), "25");
  for (let i = 0; i < 25; i++) g.call("tic");
  assert.equal(g.text("in_bar"), "50"); assert.equal(g.text("in_ring_det"), "50"); assert.equal(g.text("in_mo"), "24 / 48 Mo");
  for (let i = 0; i < 25; i++) g.call("tic");
  assert.equal(g.vars.get("$phase"), "3"); assert.equal(g.text("in_mo"), "48 / 48 Mo"); assert.equal(g.text("in_steps"), "50"); assert.equal(g.visible("in_bar_ind"), true);
  for (let i = 0; i < 15; i++) g.call("tic");
  assert.equal(g.vars.get("$phase"), "4"); assert.equal(g.visible("in_wave"), true); assert.equal(g.text("in_steps"), "75");
  for (let i = 0; i < 25; i++) g.call("tic");
  assert.equal(g.vars.get("$phase"), "5"); assert.equal(g.text("in_steps"), "100"); assert.equal(g.text("in_statut"), "✅ Application installée"); assert.equal(g.text("in_btn"), "Recommencer"); assert.deepEqual(g.beeps, [880]);
  g.call("tic"); assert.equal(g.vars.get("$phase"), "5", "plus d'évolution une fois terminé");
  g.click("in_btn"); assert.equal(g.vars.get("$phase"), "0"); assert.equal(g.text("in_steps"), "0"); assert.equal(g.text("in_btn"), "Installer");
  assert.deepEqual(g.errors, []);
});

test("minuteur : décompte, horloge/anneau/segments synchronisés, pause, fin avec bip, préréglages", () => {
  const g = run("minuteur").start();
  assert.equal(g.text("m_reste"), "30 s"); assert.equal(g.text("m_horloge"), "0");
  g.call("tic"); assert.equal(g.vars.get("$reste"), "30", "arrêté tant que non démarré");
  g.click("m_p10"); assert.equal(g.vars.get("$total"), "10");
  g.click("m_play"); assert.equal(g.vars.get("$actif"), "1"); assert.equal(g.text("m_play"), "⏸ Pause");
  for (let i = 0; i < 5; i++) g.call("tic");
  assert.equal(g.text("m_reste"), "5 s"); assert.equal(g.text("m_horloge"), "50"); assert.equal(g.text("m_anneau"), "50"); assert.equal(g.text("m_segments"), "50");
  g.click("m_play"); g.call("tic"); assert.equal(g.vars.get("$reste"), "5", "en pause");
  g.click("m_play"); for (let i = 0; i < 5; i++) g.call("tic");
  assert.equal(g.text("m_horloge"), "100"); assert.equal(g.text("m_reste"), "⏰ Terminé !"); assert.equal(g.vars.get("$actif"), "0"); assert.deepEqual(g.beeps, [880]);
  g.click("m_play"); assert.equal(g.vars.get("$reste"), "10", "relance après la fin : réarmé"); assert.equal(g.vars.get("$actif"), "1");
  g.click("m_raz"); assert.equal(g.text("m_horloge"), "0"); assert.equal(g.vars.get("$actif"), "0");
  g.click("m_p60"); assert.equal(g.text("m_reste"), "60 s");
  assert.deepEqual(g.errors, []);
});
