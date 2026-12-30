// Exemple examples/application/media/lecteur-video.berkios.json : projet valide, bibliothèque embarquée, scripts sans diagnostic, session simulée.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { isEmbeddedVideo, isVideoRef, newVideoState, readVideoProp, reduceVideo, videoPropOf } from "../src/model/video.ts";

const raw = readFileSync(new URL("../../examples/application/media/lecteur-video.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

test("lecteur-video : projet valide avec un composant vidéo intégrant la démonstration", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  const video = project.widgets.find((w: any) => w.type === "video");
  assert.ok(video, "aucun composant video");
  assert.equal(isEmbeddedVideo(video.videoSrc), true);
  assert.match(video.videoSrc, /^data:video\/webm;base64,/);
  assert.equal(video.videoControls, false);
  assert.deepEqual(project.libraries.map((l: any) => l.id), ["video"]);
});

test("lecteur-video : chaque script s'analyse sans diagnostic une fois la bibliothèque active", () => {
  setActiveLibraries(project.libraries, isBuiltin);
  try {
    let scripts = 0;
    for (const w of project.widgets) {
      if (!w.script?.source) continue;
      scripts++;
      assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id);
    }
    assert.ok(scripts >= 15, `scripts : ${scripts}`);
  } finally { clearActiveLibraries(); }
});

test("lecteur-video : session simulée (chargement, minuterie, boutons, clavier, curseur)", () => {
  setActiveLibraries(project.libraries, isBuiltin);
  try {
    const demo = project.widgets.find((w: any) => w.type === "video").videoSrc;
    let st = newVideoState();
    const values = new Map<string, string>([["curseur", "50"]]);
    const host: ScriptHost = {
      has: (r) => r.startsWith("$") || isVideoRef(r) || values.has(r) || project.widgets.some((w: any) => w.id === r),
      get: (r) => (isVideoRef(r) ? readVideoProp(st, videoPropOf(r)!) : values.get(r) ?? ""),
      set: (r, v) => { values.set(r, v); }, visibility: () => {}, notify: () => {}, open: () => {},
      video: (a, v) => { st = reduceVideo(st, a as never, a === "source" ? demo : v); },
    };
    const src = (id: string) => project.widgets.find((w: any) => w.id === id).script.source as string;
    const ev = (id: string, event: Parameters<typeof runComponentScriptSource>[1]) => assert.deepEqual(runComponentScriptSource(src(id), event, host), { ok: true }, `${id}/${event}`);
    ev("rafraichir", "load");
    assert.equal(st.status, "stopped"); assert.equal(st.volume, 80);
    ev("b_lecture", "click"); assert.equal(st.status, "playing");
    st = { ...st, duration: 8, time: 2 };
    const timer = parseComponentScript(src("rafraichir")).timers[0];
    assert.equal(timer.ms, 250);
    ev("b_avance", "click"); assert.equal(st.time, 8); // +10 s est borné à la durée
    ev("b_recul", "click"); assert.equal(st.time, 0);
    ev("curseur", "change"); assert.equal(st.time, 4);
    ev("b_vol_moins", "click"); assert.equal(st.volume, 70);
    ev("b_rapide", "click"); assert.equal(st.speed, 1.25);
    ev("b_normale", "click"); assert.equal(st.speed, 1);
    ev("b_boucle", "click"); assert.equal(st.loop, true);
    ev("b_muet", "click"); assert.equal(st.muted, true);
    ev("b_stop", "click"); assert.deepEqual([st.status, st.time], ["stopped", 0]);
    // Une passe de la minuterie : on rejoue ses commandes (les mêmes que celles de la bibliothèque) sur un état connu.
    st = { ...st, status: "playing", time: 65, duration: 200 };
    assert.ok(timer.statements.length >= 5);
    const tickSource = "quand clic\n" + timer.statements.map((x) => "  " + [x.command, ...x.args.map((t, i) => (x.quoted[i] ? JSON.stringify(t) : t))].join(" ")).join("\n");
    assert.deepEqual(runComponentScriptSource(tickSource, "click", host), { ok: true });
    assert.equal(values.get("temps"), "1:05 / 3:20");
    assert.equal(values.get("etat"), "En lecture");
    assert.equal(values.get("barre"), "32.5");
    assert.match(values.get("piste") ?? "", /^🎞 /);
    assert.match(values.get("volume") ?? "", /^🔊 0 %/); // muet : volume affiché 0
    const keys = parseComponentScript(src("rafraichir")).keys;
    assert.deepEqual(Object.keys(keys).sort(), [" ", "arrowleft", "arrowright"]);
  } finally { clearActiveLibraries(); }
});
