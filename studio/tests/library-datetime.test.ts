// Bibliothèque « datetime » (libraries-repo/libraries/datetime.bkl) : validation, absence de conflit et comportement réel des macros.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const readLib = (file: string) => JSON.parse(readFileSync(new URL(`../../libraries-repo/libraries/${file}`, import.meta.url), "utf8"));
const datetime = validateLibrary(readLib("datetime.bkl")).library!;
const systeme = validateLibrary(readLib("systeme.bkl")).library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string | string[], initial: Record<string, string> = {}, store: Record<string, string> = {}) {
  setActiveLibraries([datetime], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const messages: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (m) => { messages.push(m); },
    open: () => {},
    store: (k, v) => { store[k] = v; },
    recall: (k) => store[k],
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
    return { result, values, messages, store };
  } finally { clearActiveLibraries(); }
}

// Date locale d'aujourd'hui décalée de n jours (même référence que les commandes aujourdhui / maintenant).
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
function isoPlus(days: number): string {
  const n = new Date();
  const d = new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate() + days));
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

test("la bibliothèque est valide, déclare exactement ses permissions et ne crée aucun conflit", () => {
  assert.equal(datetime.commands.length, 13);
  assert.deepEqual([...datetime.permissions].sort(), ["stockage"]);
  assert.deepEqual(inferPermissions(datetime.commands.flatMap((c) => c.body)).sort(), ["stockage"]);
  assert.deepEqual(setActiveLibraries([datetime, systeme], isBuiltin), []);
  clearActiveLibraries();
  for (const c of datetime.commands) assert.equal(c.names.length, 4, `${c.id} : fr, en, es, sw`);
});

test("date-et-heure, heure-courte : formats lisibles", () => {
  assert.match(run('date-et-heure "$r"').values.get("$r")!, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  assert.match(run('heure-courte "$r"').values.get("$r")!, /^\d{2}:\d{2}$/);
});

test("date-courte et date-iso convertissent dans les deux sens", () => {
  assert.equal(run('date-courte "d"', { d: "2026-10-24" }).values.get("d"), "24/10/2026");
  assert.equal(run('date-iso "d"', { d: "24/10/2026" }).values.get("d"), "2026-10-24");
  assert.equal(run('date-iso "d"', { d: "2026-10-24" }).values.get("d"), "2026-10-24");
});

test("jour-actuel donne un nom de jour français", () => {
  assert.ok(["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].includes(run('jour-actuel "$j"').values.get("$j")!.toLowerCase()));
});

test("dans-jours et dans-mois partent d'aujourd'hui (négatif accepté)", () => {
  assert.equal(run('dans-jours "d" 30', { d: "" }).values.get("d"), isoPlus(30));
  assert.equal(run('dans-jours "d" -1', { d: "" }).values.get("d"), isoPlus(-1));
  assert.equal(run('dans-mois "d" 0', { d: "" }).values.get("d"), isoPlus(0));
  assert.match(run('dans-mois "d" 3', { d: "" }).values.get("d")!, /^\d{4}-\d{2}-\d{2}$/);
});

test("jours-restants, jours-ecoules et est-passee", () => {
  assert.equal(run('jours-restants "d" "$r"', { d: isoPlus(10) }).values.get("$r"), "10");
  assert.equal(run('jours-restants "d" "$r"', { d: isoPlus(-3) }).values.get("$r"), "-3");
  assert.equal(run('jours-ecoules "d" "$r"', { d: isoPlus(-7) }).values.get("$r"), "7");
  assert.equal(run('est-passee "d" "$r"', { d: isoPlus(-1) }).values.get("$r"), "true");
  assert.equal(run('est-passee "d" "$r"', { d: isoPlus(0) }).values.get("$r"), "false");
  assert.equal(run('est-passee "d" "$r"', { d: isoPlus(1) }).values.get("$r"), "false");
});

test("les noms anglais, espagnols et swahilis fonctionnent comme les noms français", () => {
  assert.equal(run('days-left "d" "$r"', { d: isoPlus(5) }).values.get("$r"), "5");
  assert.equal(run('dias-restantes "d" "$r"', { d: isoPlus(5) }).values.get("$r"), "5");
  assert.equal(run('siku-zilizobaki "d" "$r"', { d: isoPlus(5) }).values.get("$r"), "5");
  assert.equal(run('datetime.days-left "d" "$r"', { d: isoPlus(5) }).values.get("$r"), "5");
});

test("formater-duree : HH:MM:SS, heures au-delà de 24, secondes décimales tronquées", () => {
  const f = (s: string) => run('formater-duree "s" "$r"', { s }).values.get("$r");
  assert.equal(f("0"), "00:00:00");
  assert.equal(f("59"), "00:00:59");
  assert.equal(f("60"), "00:01:00");
  assert.equal(f("3661"), "01:01:01");
  assert.equal(f("86399"), "23:59:59");
  assert.equal(f("90061"), "25:01:01");
  assert.equal(f("75.9"), "00:01:15");
});

test("formater-duree ne modifie pas la valeur source", () => {
  assert.equal(run('formater-duree "s" "$r"', { s: "3661" }).values.get("s"), "3661");
});

test("chronomètre : démarrer mémorise l'instant, lire donne les secondes écoulées", () => {
  const store: Record<string, string> = {};
  run('chrono-demarrer "essai"', {}, store);
  const started = Number(store.essai);
  assert.ok(Math.abs(started - Math.floor(Date.now() / 1000)) <= 2, "horodatage mémorisé");
  store.essai = String(Math.floor(Date.now() / 1000) - 90);
  const r = Number(run('chrono-lire "essai" "$s"', {}, store).values.get("$s"));
  assert.ok(r >= 90 && r <= 92, `secondes écoulées : ${r}`);
  const chain = run(['chrono-lire "essai" "$s"', 'formater-duree "$s" "$d"'], {}, store).values.get("$d")!;
  assert.match(chain, /^00:01:(3\d|4\d)$/);
});

test("chrono-lire sans démarrage : erreur claire", () => {
  const r = run('chrono-lire "jamais" "$s"', {}, {});
  assert.equal(r.result.ok, false);
  assert.match(r.result.error ?? "", /Chronomètre non démarré/);
});
