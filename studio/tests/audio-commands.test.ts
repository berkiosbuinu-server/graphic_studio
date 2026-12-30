// v0.7.298 — catégorie « Audio » : moteur de notes et 20 commandes (dire et bip regroupés).
import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import * as au from "../src/model/audio-engine.ts";

const CATEGORY = "Audio";
type Call = [string, string[]];

function run(lines: string | string[], opts: { audio?: boolean; workbook?: boolean; initial?: Record<string, string>; answers?: Record<string, string> } = {}) {
  const values = new Map<string, string>(Object.entries(opts.initial ?? {}));
  const calls: Call[] = [], workbookCalls: Call[] = [], beeps: [number, number][] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    beep: (f, ms) => { beeps.push([f, ms]); },
    ...(opts.audio === false ? {} : { sound: (action: string, args: string[]) => { calls.push([action, args]); return opts.answers?.[action]; } }),
    ...(opts.workbook ? { workbook: (action: string, args: string[]) => { workbookCalls.push([action, args]); } } : {}),
  };
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values, calls, workbookCalls, beeps };
}
function fails(line: string | string[], pattern: RegExp, opts: Parameters<typeof run>[1] = {}) {
  const r = run(line, opts);
  assert.equal(r.result.ok, false, "la commande aurait dû échouer");
  assert.match(r.result.error ?? "", pattern);
  return r;
}

// ───────────────────────── moteur ─────────────────────────
test("noteFrequency : La4 = 440 Hz, noms français et anglais, altérations, octaves", () => {
  assert.equal(au.noteFrequency("La4"), 440);
  assert.equal(au.noteFrequency("A4"), 440);
  assert.equal(au.noteFrequency("a"), 440, "octave 4 par défaut");
  assert.equal(au.formatFrequency(au.noteFrequency("do4")), "261.6256");
  assert.equal(au.formatFrequency(au.noteFrequency("C4")), "261.6256");
  assert.equal(au.noteFrequency("La5"), 880);
  assert.equal(au.noteFrequency("la3"), 220);
  assert.ok(Math.abs(au.noteFrequency("Sol#4") - au.noteFrequency("Lab4")) < 1e-9);
  assert.ok(Math.abs(au.noteFrequency("Sib3") - au.noteFrequency("A#3")) < 1e-9);
  assert.ok(Math.abs(au.noteFrequency("B3") - au.noteFrequency("si3")) < 1e-9);
  assert.ok(Math.abs(au.noteFrequency("réb4") - au.noteFrequency("do#4")) < 1e-9);
  assert.equal(au.noteFrequency("1000"), 1000);
  assert.equal(au.noteFrequency("261,5"), 261.5);
  assert.throws(() => au.noteFrequency("H4"), /Note inconnue/);
  assert.throws(() => au.noteFrequency(""), /vide/);
  assert.throws(() => au.noteFrequency("10"), /hors limites/);
  assert.throws(() => au.noteFrequency("do11"), /hors limites/);
});

test("parseMelody : durées, silences, limites", () => {
  assert.deepEqual(au.parseMelody("La4:200, silence:100, A5"), [{ frequency: 440, ms: 200 }, { frequency: null, ms: 100 }, { frequency: 880, ms: 250 }]);
  assert.deepEqual(au.parseMelody("440:50; -:20").map((s) => s.ms), [50, 20]);
  assert.throws(() => au.parseMelody(" , "), /vide/);
  assert.throws(() => au.parseMelody("la4:5"), /durée/);
  assert.throws(() => au.parseMelody("la4:100:3"), /mal écrite/);
  assert.throws(() => au.parseMelody(Array(300).fill("la4:20").join(",")), /256 notes/);
  assert.throws(() => au.parseMelody(Array(7).fill("la4:10000").join(",")), /60 secondes/);
});

test("formes d'onde et volume", () => {
  assert.equal(au.parseWaveform(undefined), "sine");
  assert.equal(au.parseWaveform("Carré"), "square");
  assert.equal(au.parseWaveform("dent-de-scie"), "sawtooth");
  assert.throws(() => au.parseWaveform("bruit"), /inconnue/);
  assert.equal(au.parseVolume("50"), 0.5);
  assert.equal(au.parseVolume("25%"), 0.25);
  assert.throws(() => au.parseVolume("101"), /entre 0 et 100/);
  assert.throws(() => au.parseVolume("fort"), /entre 0 et 100/);
});

// ───────────────────────── commandes ─────────────────────────
test("dire : dans la catégorie Audio, plus dans Classeur Excel ; alias FR et EN", () => {
  const dire = EXTRA_COMMANDS.find((c) => c.names.includes("dire"))!;
  assert.equal(dire.category, CATEGORY);
  assert.ok(dire.names.includes("speak"));
  const bip = EXTRA_COMMANDS.find((c) => c.names.includes("bip"))!;
  assert.equal(bip.category, CATEGORY, "bip rejoint l'audio");
  assert.ok(!EXTRA_COMMANDS.some((c) => c.category === "Classeur Excel" && c.names.includes("dire")));
});

test("dire : hôte audio, paramètres, et repli sur le classeur Excel importé", () => {
  assert.deepEqual(run('dire "Bonjour"').calls, [["speak", ["Bonjour", "", "1"]]]);
  assert.deepEqual(run('speak "Hello" "en-US" 1.5').calls, [["speak", ["Hello", "en-US", "1.5"]]]);
  assert.deepEqual(run('dire "Total : {$t}"', { initial: { $t: "42" } }).calls[0][1][0], "Total : 42");
  const legacy = run('dire "Bonjour"', { audio: false, workbook: true });
  assert.deepEqual(legacy.workbookCalls, [["app.speak", ["Bonjour"]]], "l'ancien chemin (classeur Excel) reste servi");
  fails('dire "x"', /pris? en charge|prise en charge/, { audio: false });
  fails('dire "x" "français!"', /Langue attendue/);
  fails('dire "x" "fr" 9', /vitesse/);
});

test("commandes de parole : arrêt, voix, état", () => {
  assert.deepEqual(run("dire-arreter").calls, [["speak.stop", []]]);
  assert.deepEqual(run('voix-choisir "Hortense"').calls, [["voice", ["Hortense"]]]);
  assert.equal(run('voix-liste "$v"', { answers: { voices: "Hortense, Paul" } }).values.get("$v"), "Hortense, Paul");
  assert.equal(run('dire-en-cours "$e"', { answers: { speaking: "true" } }).values.get("$e"), "true");
});

test("notes et mélodies : l'hôte reçoit des fréquences et durées validées", () => {
  assert.deepEqual(run('note-jouer "La4" 500 carre').calls, [["tone", ["440", "500", "square"]]]);
  assert.deepEqual(run('note-play "A4"').calls, [["tone", ["440", "250", "sine"]]]);
  const m = run('melodie-jouer "do4:100, silence:50, la4:100" triangle');
  assert.equal(m.calls[0][0], "melody"); assert.equal(m.calls[0][1][1], "triangle");
  assert.deepEqual(JSON.parse(m.calls[0][1][0]).map((s: { ms: number }) => s.ms), [100, 50, 100]);
  fails('note-jouer "La4" 5', /durée/);
  fails('note-jouer "Zz"', /Note inconnue/);
  fails('melodie-jouer ""', /vide/);
  fails('note-jouer "La4" 100 bruit', /Forme d'onde/);
});

test("note-frequence : pur, sans hôte audio", () => {
  assert.equal(run('note-frequence "$f" "La4"', { audio: false }).values.get("$f"), "440");
  assert.equal(run('note-frequency "$f" "do4"', { audio: false }).values.get("$f"), "261.6256");
  fails('note-frequence "$f" "xx"', /Note inconnue/, { audio: false });
});

test("volume, sons : arguments validés et actions transmises", () => {
  assert.deepEqual(run("volume-son 40").calls, [["volume", ["0.4"]]]);
  fails("volume-son 200", /entre 0 et 100/);
  assert.deepEqual(run('son-jouer "alarme.mp3" vrai').calls, [["play", ["alarme.mp3", "true"]]]);
  assert.deepEqual(run('sound-play "a.wav"').calls, [["play", ["a.wav", "false"]]]);
  assert.deepEqual(run("son-pause").calls, [["pause", []]]);
  assert.deepEqual(run("son-reprendre").calls, [["resume", []]]);
  assert.deepEqual(run("son-arreter").calls, [["stop", []]]);
  assert.deepEqual(run("sons-arreter").calls, [["stop-all", []]]);
  assert.deepEqual(run("son-aller-a 12,5").calls, [["seek", ["12.5"]]]);
  assert.deepEqual(run("son-boucle faux").calls, [["loop", ["false"]]]);
  assert.equal(run('son-position "$p"', { answers: { position: "3.2" } }).values.get("$p"), "3.2");
  assert.equal(run('son-duree "$d"', { answers: { duration: "61" } }).values.get("$d"), "61");
  assert.equal(run('son-etat "$s"', { answers: { state: "En lecture" } }).values.get("$s"), "En lecture");
  fails('son-jouer ""', /Indiquez le son/);
  fails("son-aller-a -1", /position/);
  fails("son-boucle peut-etre", /vrai\/faux/);
  fails("son-pause", /pris? en charge|prise en charge/, { audio: false });
});

test("bip reste inchangé", () => {
  assert.deepEqual(run("bip 440 100").beeps, [[440, 100]]);
  fails("bip 10", /Fréquence/);
});

test("une erreur levée par l'hôte devient une erreur de script lisible", () => {
  const host: ScriptHost = { has: () => true, get: () => "", set: () => {}, visibility: () => {}, notify: () => {}, open: () => {}, sound: () => { throw new Error("Synthèse vocale indisponible"); } };
  const r = runComponentScriptSource('quand clic\n  dire "x"', "click", host);
  assert.equal(r.ok, false); assert.match(r.error ?? "", /Synthèse vocale indisponible/);
});

test("chacune des 20 commandes s'exécute avec des arguments valides (FR et EN)", () => {
  const SAMPLE: Record<string, string[]> = {
    "aud-speak": ['"Bonjour"'], "aud-speak-stop": [], "aud-speaking": ['"$r"'], "aud-voices": ['"$r"'], "aud-voice": ['"Paul"'], "aud-volume": ["80"], "beep": ["440", "50"],
    "aud-note": ['"La4"', "100"], "aud-melody": ['"do4:100, re4:100"'], "aud-frequency": ['"$r"', '"La4"'], "aud-stop-all": [], "aud-play": ['"a.mp3"'], "aud-pause": [], "aud-resume": [],
    "aud-stop": [], "aud-seek": ["2"], "aud-position": ['"$r"'], "aud-duration": ['"$r"'], "aud-loop": ["vrai"], "aud-state": ['"$r"'],
  };
  const list = EXTRA_COMMANDS.filter((c) => c.category === CATEGORY);
  assert.deepEqual(list.map((c) => c.id).sort(), Object.keys(SAMPLE).sort());
  for (const cmd of list) for (const name of cmd.names) {
    const r = run(`${name} ${SAMPLE[cmd.id].join(" ")}`.trim(), { answers: { voices: "A", speaking: "false", position: "0", duration: "0", state: "Arrêté" } });
    assert.ok(!r.result.error, `${name} : ${r.result.error}`);
  }
});
