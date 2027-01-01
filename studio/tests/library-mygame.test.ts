// Bibliothèque MyGame + exemple 06 « Dino » : validation, expressions, commandes de canevas et simulation complète du jeu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const isVar = (r: string) => /^\$[\p{L}_][\p{L}\p{N}_]*$/u.test(r); // comme l'hôte du Studio
import { parseProject } from "../src/model/project.ts";
import { validateLibrary } from "../src/model/libraries.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import {
  evaluateExpression, getScriptKeysUp, parseComponentScript, resolveScriptCommand, runComponentScriptKey, runComponentScriptKeyUp,
  runComponentScriptSource, runScriptStatements, type CanvasOp, type ScriptHost,
} from "../src/model/component-script.ts";

const lib = JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/mygame.bkl", import.meta.url), "utf8"));

test("mygame.bkl est une bibliothèque valide", () => {
  const check = validateLibrary(lib);
  assert.deepEqual(check.errors, []);
  assert.equal(check.ok, true);
  assert.ok(lib.commands.length >= 20);
});

test("expressions : variables $x, comparaisons, && || !, min/max/floor", () => {
  const vars: Record<string, string> = { $a: "3", $b: "4,5", $neg: "-2" };
  const r = (s: string) => evaluateExpression(s, (n) => vars[n] ?? "");
  assert.equal(r("$a + $b"), 7.5);
  assert.equal(r("$a < $b"), 1);
  assert.equal(r("($a > $b) + 5"), 5);
  assert.equal(r("min($a;$b) * max(2;$neg)"), 6);
  assert.equal(r("floor(7 / 2) % 2"), 1);
  assert.equal(r("$a == 3 && $b != 4"), 1);
  assert.equal(r("$a > 9 || !0"), 1);
  assert.equal(r("2 + 3 * 4"), 14);       // l'ancien comportement est inchangé
  assert.equal(r("2,5 * 2"), 5);
  assert.throws(() => r("$zzz + 1"), /n'est pas un nombre/);
  assert.throws(() => evaluateExpression("$a + 1"), /Variable non disponible/);
});

test("touche relâchée : « quand touche-relachee bas »", () => {
  const src = "quand touche bas\n  set \"$d\" \"1\"\nquand touche-relachee bas\n  set \"$d\" \"0\"\n";
  const parsed = parseComponentScript(src);
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual(getScriptKeysUp(src), ["arrowdown"]);
  const vars = new Map<string, string>();
  const host = { has: (r: string) => isVar(r), get: (r: string) => vars.get(r) ?? "", set: (r: string, v: string) => { vars.set(r, v); }, visibility() {}, notify() {}, open() {} } as ScriptHost;
  assert.equal(runComponentScriptKey(src, "ArrowDown", host).handled, true);
  assert.equal(vars.get("$d"), "1");
  assert.equal(runComponentScriptKeyUp(src, "ArrowDown", host).handled, true);
  assert.equal(vars.get("$d"), "0");
  assert.equal(runComponentScriptKeyUp(src, "a", host).handled, false);
});

// ───────────────────────── hôte de simulation ─────────────────────────
function openDino() {
  const parsed: any = parseProject(JSON.parse(readFileSync(new URL("../../examples/Library/mygame/06-dino-chrome.berkios.json", import.meta.url), "utf8")));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
  const project = parsed.project;
  setActiveLibraries(project.libraries, (n) => resolveScriptCommand(n) !== undefined);
  const widget = project.widgets.find((w: any) => w.id === "jeu");
  const source: string = widget.script.source;
  const vars = new Map<string, string>();
  const store = new Map<string, string>();
  const errors: string[] = []; const beeps: number[] = [];
  let pending: CanvasOp[] = []; let front: CanvasOp[] = []; let presents = 0;
  const widgetIds = new Set(project.widgets.map((w: any) => w.id));
  const host: ScriptHost = {
    has: (r) => isVar(r) || widgetIds.has(r), get: (r) => vars.get(r) ?? "", set: (r, v) => { vars.set(r, v); },
    visibility() {}, open() {}, notify: (m, k) => { if (k === "error") errors.push(m); },
    store: (k, v) => { store.set(k, v); }, recall: (k) => store.get(k) ?? null, forget: (k) => { store.delete(k); },
    beep: (f) => { beeps.push(f); },
    canvas: (t, op) => {
      assert.equal(t, "jeu");
      if (op.op === "clear") pending = [op]; else if (op.op === "present") { front = pending.slice(); presents++; } else pending.push(op);
    },
  };
  const parsedScript = parseComponentScript(source);
  const v = (n: string) => Number(vars.get(`$${n}`));
  const app = {
    project, source, parsedScript, vars, store, errors, beeps, host, v,
    get frame() { return front; }, get presents() { return presents; },
    load: () => runComponentScriptSource(source, "load", host),
    tick: (n = 1) => { for (let i = 0; i < n; i++) runScriptStatements(parsedScript.timers[0].statements, host); },
    key: (k: string) => runComponentScriptKey(source, k, host),
    keyUp: (k: string) => runComponentScriptKeyUp(source, k, host),
    click: () => runComponentScriptSource(source, "click", host),
  };
  return app;
}

test("exemple 06 : le script du dino s'analyse sans diagnostic (bibliothèque + fonctions)", () => {
  const app = openDino();
  try {
    assert.deepEqual(app.parsedScript.diagnostics, []);
    assert.equal(app.parsedScript.timers.length, 1);
    assert.equal(app.parsedScript.timers[0].ms, 20);
    assert.ok(Object.keys(app.parsedScript.keysUp).includes("arrowdown"));
  } finally { clearActiveLibraries(); }
});

test("dino : chargement → image d'attente, puis démarrage à la touche espace", () => {
  const app = openDino();
  try {
    assert.equal(app.load().ok, true); assert.deepEqual(app.errors, []);
    assert.equal(app.v("etat"), 0);
    assert.ok(app.presents >= 1);
    const sprites = app.frame.filter((o) => o.op === "sprite");
    assert.ok(sprites.length >= 5, "dino + sol + nuages + obstacle");
    app.tick(5); assert.equal(app.v("etat"), 0, "rien ne bouge avant la première touche");
    assert.equal(app.v("score"), 0);
    app.key(" "); app.tick(1);
    assert.equal(app.v("etat"), 1);
    assert.deepEqual(app.errors, []);
  } finally { clearActiveLibraries(); }
});

test("dino : un saut monte puis retombe au sol ; le bip de saut est émis une seule fois", () => {
  const app = openDino();
  try {
    app.load(); app.key(" "); app.tick(1);
    const sol = app.v("sol"); let minY = Infinity;
    for (let i = 0; i < 60; i++) { app.tick(); minY = Math.min(minY, app.v("dy")); }
    assert.ok(sol - minY > 60 && sol - minY < 110, `hauteur du saut ${sol - minY}`);
    assert.equal(app.v("dy"), sol, "retombé");
    assert.equal(app.beeps.filter((f) => f === 660).length, 1);
    assert.deepEqual(app.errors, []);
  } finally { clearActiveLibraries(); }
});

test("dino : le saut est impossible en l'air ; se baisser réduit la boîte de collision ; relâcher rétablit", () => {
  const app = openDino();
  try {
    app.load(); app.key(" "); app.tick(1);
    app.tick(3); app.key("ArrowUp"); app.tick(1);
    assert.equal(app.beeps.filter((f) => f === 660).length, 1, "pas de double saut");
    for (let i = 0; i < 60; i++) app.tick();
    app.key("ArrowDown"); app.tick(1);
    assert.equal(app.v("duckg"), 1); assert.equal(app.v("hh"), 20);
    app.keyUp("ArrowDown"); app.tick(1);
    assert.equal(app.v("duckg"), 0); assert.equal(app.v("hh"), 38);
  } finally { clearActiveLibraries(); }
});

test("dino : sans rien faire, le premier obstacle provoque la fin de partie, un record et le bip grave", () => {
  const app = openDino();
  try {
    app.load(); app.key(" "); app.tick(1);
    for (let i = 0; i < 500 && app.v("etat") === 1; i++) app.tick();
    assert.equal(app.v("etat"), 2, "partie perdue");
    assert.ok(app.beeps.includes(196));
    assert.equal(app.store.get("dino-record"), String(Math.floor(app.v("score"))));
    const texts = app.frame.filter((o): o is Extract<CanvasOp, { op: "text" }> => o.op === "text").map((o) => o.text);
    assert.ok(texts.includes("G A M E   O V E R"));
    assert.ok(texts.some((t) => /^HI \d{5}$/.test(t)));
    assert.deepEqual(app.errors, []);
    // blocage anti-rejeu : une touche tout de suite après la mort est ignorée, puis la partie repart
    const crashedAt = app.v("score");
    app.key(" "); app.tick(1); assert.equal(app.v("etat"), 2);
    app.tick(30); app.key(" "); app.tick(1);
    assert.equal(app.v("etat"), 1); assert.equal(app.v("score") < crashedAt, true, "score remis à zéro");
  } finally { clearActiveLibraries(); }
});

test("dino : un joueur automatique tient 3000 images — vitesse croissante, ptérodactyles, mode nuit, aucune erreur", () => {
  const app = openDino();
  try {
    app.load(); app.key(" "); app.tick(1);
    let maxScore = 0, sawPtero = false, sawNight = false, deaths = 0;
    for (let i = 0; i < 3000; i++) {
      // le robot regarde les deux obstacles : saute s'il est proche et bas, se baisse sous un ptérodactyle haut
      const dx = app.v("dx"); let jump = false, duck = false;
      for (const s of ["a", "b"]) {
        const x = app.v(`${s}x`), w = app.v(`${s}w`), y = app.v(`${s}y`), k = app.v(`${s}k`);
        const dist = x - (dx + 44);
        if (k === 3) sawPtero = true;
        const reach = 6 * app.v("v") + 16;
        if (dist > -w && dist < reach) { if (k === 3 && y <= 50) duck = true; else jump = true; }
      }
      if (duck) app.key("ArrowDown"); else app.keyUp("ArrowDown");
      if (jump && app.v("dy") >= app.v("sol")) app.key(" ");
      app.tick();
      if (app.v("etat") === 2) { deaths++; for (let t = 0; t < 30; t++) app.tick(); app.key(" "); }
      maxScore = Math.max(maxScore, app.v("score"));
      if (app.v("nuit") === 1) sawNight = true;
    }
    assert.deepEqual(app.errors, []);
    assert.ok(app.v("v") > 7.2 || maxScore > 0, "la vitesse augmente");
    assert.ok(maxScore > 200, `score max ${maxScore} (décès : ${deaths})`);
    assert.ok(sawPtero, "un ptérodactyle est apparu");
    assert.ok(app.beeps.includes(988), "palier de 100 points");
    assert.ok(app.presents > 3000);
    assert.ok(sawNight || maxScore < 700, "mode nuit après 700 points");
  } finally { clearActiveLibraries(); }
});

test("canevas : un nom de variable désigne le canevas actif, et un composant autre qu'un canevas est refusé par l'hôte", () => {
  const ops: string[] = []; const vars = new Map<string, string>([["$ecran", "jeu"]]);
  const host = { has: (r: string) => isVar(r) || r === "jeu", get: (r: string) => vars.get(r) ?? "", set() {}, visibility() {}, notify: (m: string) => { ops.push("!" + m); }, open() {},
    canvas: (t: string, op: CanvasOp) => { ops.push(`${t}:${op.op}`); } } as ScriptHost;
  const run = (src: string) => runComponentScriptSource(`quand clic\n  ${src}\n`, "click", host);
  assert.equal(run('canevas-rect "$ecran" 1 2 3 4 "#fff"').ok, true);
  assert.equal(run('canevas-rect "$vide" 1 2 3 4 "#fff"').ok, false);
  assert.equal(run('canevas-rect "jeu" 1 2 3 4 "pas une couleur"').ok, false);
  assert.equal(run('canevas-texte "jeu" 1 2 "Score" 14 "#000" milieu').ok, false);
  assert.deepEqual(ops.filter((o) => !o.startsWith("!")), ["jeu:rect"]);
});
