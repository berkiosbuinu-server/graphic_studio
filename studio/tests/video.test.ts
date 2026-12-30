// Lecteur vidéo v0.7.290 : noyau pur, commande « video », composant « video », bibliothèque « video » (libraries-repo/libraries/video.bkl).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import { createEmptyProject, createWidget, defaultStyle, parseProject, serializeProject, WIDGET_TYPES } from "../src/model/project.ts";
import {
  VideoError, formatVideoTime, isEmbeddedVideo, isPlayableVideoSource, isVideoRef, isVideoUrl, isWidgetVideoSource, newVideoState, parseVideoFlag,
  parseVideoPosition, parseVideoSkip, parseVideoSpeed, parseVideoVolume, readVideoProp, reduceVideo, resolveVideoAction, videoPropOf, videoTitleOf,
} from "../src/model/video.ts";

const lib = validateLibrary(JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/video.bkl", import.meta.url), "utf8")));
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;
const TINY = "data:video/mp4;base64,AAAAIGZ0eXBpc29t";

/** Hôte factice : un vrai état vidéo piloté par le réducteur du noyau. */
function run(source: string, opts: { libraries?: boolean; start?: string; duration?: number } = {}) {
  if (opts.libraries) setActiveLibraries([lib.library!], isBuiltin); else clearActiveLibraries();
  let st = opts.start ? reduceVideo(newVideoState(), "source", opts.start) : newVideoState();
  if (opts.duration) st = { ...st, duration: opts.duration };
  const values = new Map<string, string>();
  const calls: string[] = [];
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || isVideoRef(r) || values.has(r),
    get: (r) => (isVideoRef(r) ? readVideoProp(st, videoPropOf(r)!) : values.get(r) ?? ""),
    set: (r, v) => { values.set(r, v); }, visibility: () => {}, notify: () => {}, open: () => {},
    video: (a, v) => { calls.push(`${a}|${v}`); st = reduceVideo(st, a as never, v); },
  };
  const result = runComponentScriptSource(source, "click", host);
  return { result, calls, values, get state() { return st; } };
}

test("la bibliothèque video est valide, déclare la permission video et ne crée aucun conflit", () => {
  assert.equal(lib.ok, true, lib.errors.join("; "));
  assert.deepEqual(lib.library!.permissions, ["video"]);
  assert.deepEqual(setActiveLibraries([lib.library!], isBuiltin), []);
  clearActiveLibraries();
  for (const c of lib.library!.commands) assert.deepEqual(inferPermissions(c.body), ["video"].filter(() => c.body.some((l) => /^video\s/.test(l))), c.id);
});

test("actions : alias français, anglais, espagnol et swahili, avec ou sans accent", () => {
  for (const [w, a] of [["jouer", "play"], ["Pause", "pause"], ["arrêter", "stop"], ["plein-écran", "fullscreen"], ["REWIND", "back"], ["bucle", "loop"], ["nyamazisha", "mute"], ["fuente", "source"]] as const) {
    assert.equal(resolveVideoAction(w), a, w);
  }
  assert.equal(resolveVideoAction("danser"), undefined);
});

test("valeurs : volume, vitesse, position, saut et booléens", () => {
  assert.equal(parseVideoVolume("40", 10), 40);
  assert.equal(parseVideoVolume("+30", 80), 100);
  assert.equal(parseVideoVolume("-30", 10), 0);
  assert.throws(() => parseVideoVolume("fort", 10), VideoError);
  assert.equal(parseVideoSpeed("normal", 2), 1);
  assert.equal(parseVideoSpeed("9", 1), 4);
  assert.equal(parseVideoSpeed("+0,25", 1), 1.25);
  assert.equal(parseVideoPosition("1:30", 0), 90);
  assert.equal(parseVideoPosition("1:00:05", 0), 3605);
  assert.equal(parseVideoPosition("50%", 200), 100);
  assert.equal(parseVideoPosition("999", 120), 120);
  assert.throws(() => parseVideoPosition("50%", 0), VideoError);
  assert.throws(() => parseVideoPosition("1:xx", 0), VideoError);
  assert.equal(parseVideoSkip(""), 10);
  assert.throws(() => parseVideoSkip("-5"), VideoError);
  assert.equal(parseVideoFlag("Oui"), true);
  assert.equal(parseVideoFlag("non"), false);
  assert.equal(parseVideoFlag("basculer"), null);
  assert.throws(() => parseVideoFlag("peut-etre"), VideoError);
  assert.equal(formatVideoTime(65), "1:05");
  assert.equal(formatVideoTime(3725.9), "1:02:05");
  assert.equal(formatVideoTime(Number.NaN), "0:00");
});

test("sources : seules les adresses http(s) et les vidéos intégrées sont acceptées", () => {
  assert.equal(isVideoUrl("https://exemple.org/a/demo.mp4"), true);
  for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "ftp://x/y.mp4", "https://user:pw@x.org/v.mp4", "https://x.org/a b.mp4", "//x.org/v.mp4", "demo.mp4"]) assert.equal(isVideoUrl(bad), false, bad);
  assert.equal(isEmbeddedVideo(TINY), true);
  assert.equal(isEmbeddedVideo("data:text/html;base64,PHNjcmlwdD4="), false);
  assert.equal(isWidgetVideoSource("blob:http://localhost/abc"), false);
  assert.equal(isPlayableVideoSource("blob:http://localhost/abc"), true);
  assert.equal(videoTitleOf("https://exemple.org/films/Mon%20film.mp4"), "Mon film");
});

test("réducteur : lecture, pause, bascule, arrêt, fin et position", () => {
  assert.throws(() => reduceVideo(newVideoState(), "play"), /Aucune vidéo/);
  let s = reduceVideo(newVideoState(), "source", "https://exemple.org/demo.mp4");
  assert.equal(s.status, "stopped"); assert.equal(s.title, "demo");
  s = reduceVideo(s, "play"); assert.equal(s.status, "playing");
  s = reduceVideo(s, "toggle"); assert.equal(s.status, "paused");
  s = { ...s, duration: 100, time: 95 };
  s = reduceVideo(s, "forward", "10"); assert.equal(s.time, 100);
  s = reduceVideo(s, "back", "30"); assert.equal(s.time, 70);
  s = reduceVideo(s, "stop"); assert.deepEqual([s.status, s.time], ["stopped", 0]);
  s = reduceVideo(s, "mute", "oui"); assert.equal(readVideoProp(s, "volume"), "0");
  s = reduceVideo(s, "volume", "55"); assert.deepEqual([s.muted, s.volume], [false, 55]);
  assert.throws(() => reduceVideo(s, "source", "javascript:alert(1)"), /refusée/);
});

test("BERKIOS CODE : la commande video pilote l'hôte et expose {video.*}", () => {
  const r = run('quand clic\n  video jouer\n  video volume -30\n  video position 1:30\n  video vitesse +0.5\n  video plein-écran\n  set "$t" "{video.temps}|{video.etat}|{video.volume}|{video.vitesse}|{video.titre}"', { start: "https://exemple.org/demo.mp4" });
  assert.deepEqual(r.result, { ok: true });
  assert.deepEqual(r.calls, ["play|", "volume|-30", "seek|1:30", "speed|+0.5", "fullscreen|"]);
  assert.equal(r.values.get("$t"), "1:30|En lecture|50|1.5|demo");
});

test("BERKIOS CODE : erreurs claires (action inconnue, valeur invalide, hôte sans vidéo)", () => {
  assert.match(JSON.stringify(run("quand clic\n  video danser").result), /Action vidéo inconnue/);
  assert.match(JSON.stringify(run("quand clic\n  video volume fort", { start: TINY }).result), /volume doit être/);
  assert.match(JSON.stringify(run("quand clic\n  video").result), /video jouer/);
  const host: ScriptHost = { has: () => false, get: () => "", set: () => {}, visibility: () => {}, notify: () => {}, open: () => {} };
  clearActiveLibraries();
  assert.match(JSON.stringify(runComponentScriptSource("quand clic\n  video jouer", "click", host)), /non prise en charge/);
});

test("bibliothèque video : les macros pilotent le lecteur", () => {
  const r = run('quand clic\n  ouvrir-video "https://exemple.org/demo.mp4"\n  aller-a-video "0:20"\n  volume-plus-video\n  plus-rapide-video\n  boucle-video oui\n  temps-video "$t"\n  etat-video "$e"\n  progression-video "$p"', { libraries: true });
  assert.deepEqual(r.result, { ok: true });
  assert.deepEqual(r.calls, ["source|https://exemple.org/demo.mp4", "play|", "seek|0:20", "volume|+10", "speed|+0.25", "loop|oui"]);
  assert.equal(r.state.status, "playing");
  assert.equal(r.values.get("$t"), "0:20 / 0:00");
  assert.equal(r.values.get("$e"), "En lecture");
  assert.equal(r.values.get("$p"), "0");
  const r2 = run("quand clic\n  lecture-pause-video\n  muet-video\n  fin-video\n  plein-ecran-video\n  vitesse-normale-video", { libraries: true, start: TINY, duration: 100 });
  assert.deepEqual(r2.calls, ["toggle|", "mute|basculer", "seek|100%", "fullscreen|basculer", "speed|normal"]);
  const english = run("quand clic\n  open-video \"https://exemple.org/a.mp4\"\n  forward-10s-video", { libraries: true });
  assert.deepEqual(english.calls.slice(-1), ["forward|10"]);
  clearActiveLibraries();
});

function projectWith(widget: Record<string, unknown>) {
  const raw = JSON.parse(serializeProject(createEmptyProject("standalone")));
  raw.interfaces[0].widgets = [{ id: "v1", name: "lecteur", text: "Lecteur vidéo", x: 10, y: 10, width: 480, height: 270, visible: true, locked: false, style: defaultStyle("video"), type: "video", ...widget }];
  const r = parseProject(raw);
  assert.equal(r.ok, true);
  return (r as { ok: true; project: { widgets: Array<Record<string, unknown>> } }).project.widgets[0];
}

test("composant video : catalogue, création, validation des propriétés", () => {
  assert.ok((WIDGET_TYPES as readonly string[]).includes("video"));
  const entry = COMPONENT_CATALOG.find((c) => c.id === "media.video.player");
  assert.ok(entry); assert.equal(entry!.native, "video");
  assert.equal(createWidget("video", [], { width: 640, height: 360 }).type, "video");
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const ok = projectWith({ videoSrc: TINY, videoLoop: true, videoMuted: "oui", videoFit: "cover", videoPoster: PNG, videoControls: false });
  assert.equal(ok.videoSrc, TINY); assert.equal(ok.videoLoop, true); assert.equal(ok.videoFit, "cover");
  assert.equal(ok.videoPoster, PNG); assert.equal(ok.videoControls, false); assert.equal(ok.videoMuted, undefined);
  assert.equal(projectWith({ videoSrc: "https://exemple.org/v.webm" }).videoSrc, "https://exemple.org/v.webm");
  for (const bad of ["javascript:alert(1)", "file:///c:/v.mp4", "data:text/html;base64,PHNjcmlwdD4="]) assert.equal(projectWith({ videoSrc: bad }).videoSrc, undefined, bad);
  assert.equal(projectWith({ videoPoster: "javascript:x" }).videoPoster, undefined);
});

test("les propriétés vidéo ne s'appliquent qu'au composant video", () => {
  assert.equal(projectWith({ type: "label", videoSrc: TINY }).videoSrc, undefined);
});
