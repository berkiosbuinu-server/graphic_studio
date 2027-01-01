// Exemple examples/berkios-code/1.3/jeux/puzzle-taquin.berkios.json : projet valide, scripts sans diagnostic, parties simulées.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/jeux/puzzle-taquin.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const iface = project.interfaces[0];
const code: string = iface.script.source;

function makeGame(memory = new Map<string, string>()) {
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", visible: w.visible !== false }]));
  const vars = new Map<string, string>(); const colors: Record<string, string> = {}; const errors: string[] = [];
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => r.startsWith("$") || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: (r: string, how: string) => { const s = need(r); s.visible = how === "show" ? true : how === "hide" ? false : !s.visible; },
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); }, open: () => {},
    store: (k: string, v: string) => { memory.set(k, v); }, recall: (k: string) => memory.get(k) ?? null, forget: (k: string) => { memory.delete(k); },
    style: (r: string, p: string, v: string) => { colors[`${r}:${p}`] = v; }, beep: () => {},
  } as unknown as ScriptHost;
  const run = (src: string, ev: "click" | "load" = "click") => { const r = runComponentScriptSource(src, ev, host, code); if (!r.ok) errors.push(r.error ?? "erreur"); return r; };
  const g = {
    vars, state, colors, errors, memory, host,
    etat: () => vars.get("$etat")!.split(",").map(Number),
    setEtat: (a: number[]) => { vars.set("$etat", a.join(",")); g.call("dessiner"); },
    text: (id: string) => String(state.get(id).text), visible: (id: string) => state.get(id).visible as boolean,
    click: (id: string) => run(iface.widgets.find((w: any) => w.id === id).script.source),
    call: (name: string) => run(`quand clic\n  ${name}`),
    key: (name: string) => run(`quand clic\n  fleche_${name}`),
    start: () => { const r = runInterfaceScript(code, host); if (!r.ok) errors.push(r.error ?? "erreur"); run(iface.widgets.find((w: any) => w.id === "p_init").script.source, "load"); return g; },
  };
  return g;
}
/** Un taquin 4×4 est résoluble si (inversions + ligne de la case vide en partant du bas) est impair. */
function solvable(a: number[]): boolean {
  const t = a.filter((x) => x !== 0); let inv = 0;
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i] > t[j]) inv++;
  const rowFromBottom = 4 - Math.floor(a.indexOf(0) / 4);
  return (inv + rowFromBottom) % 2 === 1;
}
const SOLVED = [...Array.from({ length: 15 }, (_, i) => i + 1), 0];

test("taquin : projet valide et scripts sans diagnostic", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.deepEqual(parseComponentScript(code, { scope: "interface" }).diagnostics, []);
  for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], w.id);
  assert.equal(iface.widgets.filter((w: any) => /^p_\d+$/.test(w.id)).length, 16);
});

test("taquin : le mélange est une permutation résoluble, jamais déjà résolue, affichée sur le plateau", () => {
  for (let i = 0; i < 25; i++) {
    const g = makeGame().start(); const e = g.etat();
    assert.deepEqual([...e].sort((a, b) => a - b), Array.from({ length: 16 }, (_, k) => k));
    assert.equal(solvable(e), true, e.join());
    assert.notDeepEqual(e, SOLVED);
    e.forEach((v, k) => { assert.equal(g.visible(`p_${k + 1}`), v !== 0); if (v) assert.equal(g.text(`p_${k + 1}`), String(v)); });
    assert.equal(g.vars.get("$coups"), "0"); assert.equal(g.vars.get("$actif"), "1"); assert.deepEqual(g.errors, []);
  }
});

test("taquin : seule une case voisine du vide glisse ; chaque glissement compte un coup", () => {
  const g = makeGame().start();
  g.setEtat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
  g.click("p_1"); assert.equal(g.vars.get("$coups"), "0", "case éloignée");
  g.click("p_8"); assert.equal(g.vars.get("$coups"), "0");
  g.click("p_11"); assert.equal(g.vars.get("$coups"), "1", "case au-dessus du vide");
  assert.deepEqual(g.etat(), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 12, 13, 14, 11, 15]);
  assert.equal(g.text("p_coups"), "Coups : 1"); assert.equal(g.visible("p_11"), false); assert.equal(g.text("p_15"), "11");
  assert.equal(g.colors["p_12:background"], "#16a34a", "bien placée = verte"); assert.equal(g.colors["p_15:background"], "#2563eb");
  assert.deepEqual(g.errors, []);
});

test("taquin : la dernière tuile gagne la partie, mémorise le meilleur score (le plus petit) et arrête le temps", () => {
  const memory = new Map<string, string>([["puzzle_meilleur", "30"]]);
  const g = makeGame(memory).start();
  g.setEtat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
  g.click("p_16");
  assert.deepEqual(g.etat(), SOLVED); assert.match(g.text("p_message"), /Bravo ! 1 coups/);
  assert.equal(memory.get("puzzle_meilleur"), "1"); assert.equal(g.text("p_meilleur"), "🏆 Meilleur : 1 coups"); assert.equal(g.vars.get("$actif"), "0");
  g.call("tic"); assert.equal(g.vars.get("$secondes"), "0", "le temps est arrêté");
  g.click("p_15"); assert.equal(g.vars.get("$coups"), "1", "plus de coup après la victoire");
  // Une partie plus longue ne remplace pas un meilleur score.
  const g2 = makeGame(new Map([["puzzle_meilleur", "1"]])).start();
  g2.setEtat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
  g2.vars.set("$coups", "9"); g2.click("p_16"); assert.equal(g2.memory.get("puzzle_meilleur"), "1");
  assert.deepEqual([...g.errors, ...g2.errors], []);
});

test("taquin : flèches du clavier, minuterie, recommencer et nouvelle partie", () => {
  const g = makeGame().start();
  g.setEtat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
  g.key("haut"); assert.equal(g.vars.get("$coups"), "0", "rien sous le vide à déplacer vers le haut (ligne du bas)");
  g.key("bas"); assert.equal(g.vars.get("$coups"), "1", "la tuile du dessus descend dans le vide");
  assert.deepEqual([g.etat()[10], g.etat()[14]], [0, 11]);
  g.setEtat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]); g.vars.set("$coups", "0");
  g.key("gauche"); assert.deepEqual(g.etat(), SOLVED, "la tuile de droite glisse vers la gauche");
  const h = makeGame().start(); const depart = h.vars.get("$depart")!;
  h.call("tic"); h.call("tic"); assert.equal(h.text("p_temps"), "⏱ 2 s");
  const e = h.etat(); const vide = e.indexOf(0) + 1; const voisin = h.vars.get("$table")!.split("|")[vide - 1].split(",")[0];
  h.click(`p_${voisin}`); assert.equal(h.vars.get("$coups"), "1");
  h.click("p_recommencer"); assert.equal(h.vars.get("$etat"), depart); assert.equal(h.vars.get("$coups"), "0"); assert.equal(h.text("p_temps"), "⏱ 0 s");
  h.click("p_nouvelle"); assert.ok(solvable(h.etat())); assert.notEqual(h.vars.get("$depart"), "");
  assert.deepEqual([...g.errors, ...h.errors], []);
});

test("taquin : 400 coups au hasard gardent une permutation résoluble", () => {
  const g = makeGame().start();
  for (let i = 0; i < 400; i++) { g.click(`p_${1 + Math.floor(Math.random() * 16)}`); if (g.vars.get("$actif") === "0") g.click("p_nouvelle"); }
  const e = g.etat(); assert.deepEqual([...e].sort((a, b) => a - b), Array.from({ length: 16 }, (_, k) => k)); assert.ok(solvable(e) || e.every((v, i) => v === SOLVED[i]));
  assert.deepEqual(g.errors, []);
});
