import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseComponentScript, runComponentScriptSource, type BuiltWidget, type ScriptHost } from "../src/model/component-script.ts";

const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/utilisateurs-cartes-par-code.berkios.json", import.meta.url), "utf8"));
const interfaceSource: string = project.interfaces[0].script.source;
const FIXED = new Set<string>(project.widgets.map((w: { id: string }) => w.id));

/** Hôte factice : composants du projet (FIXED), variables « $x », mémoire clé/valeur, composants créés par code. */
function makeHost() {
  const values = new Map<string, string>();
  const store = new Map<string, string>();
  const spawned = new Map<string, BuiltWidget>();
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || FIXED.has(ref) || values.has(ref) || spawned.has(ref),
    get: (ref) => values.get(ref) ?? spawned.get(ref)?.text ?? "",
    set: (ref, v) => { const w = spawned.get(ref); if (w) w.text = v; else values.set(ref, v); },
    visibility: () => {},
    notify: () => {},
    open: () => {},
    spawn: (w) => { if (FIXED.has(w.name)) throw new Error(`« ${w.name} » existe déjà dans le projet`); spawned.set(w.name, w); },
    despawn: ({ group, name }) => { let n = 0; for (const [k, w] of [...spawned]) if ((group !== undefined && w.dynamicGroup === group) || (name !== undefined && k === name)) { spawned.delete(k); n++; } return n; },
    spawnCommit: () => {},
    focus: () => {},
  };
  return { host, values, spawned };
}
const call = (code: string, host: ScriptHost) => runComponentScriptSource(`quand clic\n${code.split("\n").map((l) => `  ${l}`).join("\n")}`, "click", host, interfaceSource);

test("l'exemple Utilisateurs n'a plus aucun composant de carte dessiné à la main et son code s'analyse sans diagnostic", () => {
  assert.equal(project.widgets.length, 11, "il ne reste que le formulaire, le compteur et le message « vide »");
  assert.equal(project.interfaces[0].widgets.length, 11);
  assert.ok(!project.widgets.some((w: { id: string }) => /^c\d+_/.test(w.id)));
  const parsed = parseComponentScript(interfaceSource);
  assert.deepEqual(parsed.diagnostics, []);
  assert.match(interfaceSource, /\n  cartes "usr" pour "\$i" de 1 a "\$total" colonnes 4/);
  assert.ok(interfaceSource.split("\n").length < 140, "le code a fondu : 567 lignes avec les cartes écrites à la main, une centaine avec la boucle");
});

test("actualiser_liste crée une carte complète par utilisateur, en grille de 4 colonnes", () => {
  const { host, values, spawned } = makeHost();
  const r = call('$noms = "Ana,Bob,Cy,Di,Eve"\n$emails = "a@x.fr,b@x.fr,c@x.fr,d@x.fr,e@x.fr"\n$roles = "Éditeur,Utilisateur,Utilisateur,Administrateur,Utilisateur"\n$statuts = "Actif,Inactif,Actif,Actif,Actif"\nactualiser_liste', host);
  assert.equal(r.ok, true, r.error);
  assert.equal(values.get("compteur"), "Utilisateurs (5)");
  assert.equal(spawned.size, 40, "5 cartes × 8 composants");
  const w = (n: string) => spawned.get(n)!;
  assert.equal(w("usr_1_nom").text, "Ana");
  assert.equal(w("usr_4_role").text, "Administrateur");
  assert.deepEqual([w("usr_1_fond").x, w("usr_1_fond").y], [40, 262]);
  assert.deepEqual([w("usr_4_fond").x, w("usr_4_fond").y], [40 + 3 * 285, 262]);
  assert.deepEqual([w("usr_5_fond").x, w("usr_5_fond").y], [40, 262 + 210], "la 5e carte passe à la ligne");
  // Pastille : verte pour Actif, orangée pour Inactif.
  assert.deepEqual([w("usr_1_statut").style.color, w("usr_1_statut").style.background], ["#12805c", "#e3f6ee"]);
  assert.deepEqual([w("usr_2_statut").style.color, w("usr_2_statut").style.background], ["#8a5a00", "#fff1d6"]);
  // Boutons : chaque clic appelle la fonction de l'interface avec le numéro de SA carte.
  assert.match(w("usr_3_mod").script!.source, /u_editer "3"/);
  assert.match(w("usr_4_stat").script!.source, /u_statut "4"/);
  assert.match(w("usr_5_sup").script!.source, /u_supprimer "5"/);
});

test("liste vide : aucune carte ; la liste rétrécit : les cartes en trop disparaissent", () => {
  const { host, spawned } = makeHost();
  assert.equal(call('$noms = ""\nactualiser_liste', host).ok, true);
  assert.equal(spawned.size, 0);
  call('$noms = "A,B,C"\n$emails = "a,b,c"\n$roles = "r,r,r"\n$statuts = "Actif,Actif,Actif"\nactualiser_liste', host);
  assert.equal(spawned.size, 24);
  call('$noms = "A"\n$emails = "a"\n$roles = "r"\n$statuts = "Actif"\nactualiser_liste', host);
  assert.equal(spawned.size, 8);
  assert.ok(spawned.has("usr_1_nom") && !spawned.has("usr_2_nom"));
});

test("le bouton « Modifier » d'une carte exécute u_editer avec le bon numéro (le code du composant est rejouable)", () => {
  const { host, values, spawned } = makeHost();
  call('$noms = "Ana,Bob"\n$emails = "a@x.fr,b@x.fr"\n$roles = "Éditeur,Utilisateur"\n$statuts = "Actif,Actif"\nactualiser_liste', host);
  const source = spawned.get("usr_2_mod")!.script!.source;
  const r = runComponentScriptSource(source, "click", host, interfaceSource);
  assert.equal(r.ok, true, r.error);
  assert.equal(values.get("f_nom"), "Bob");
  assert.equal(values.get("f_email"), "b@x.fr");
  assert.equal(values.get("form_titre"), "Modifier l'utilisateur");
});

test("le Studio range les composants créés par code à part du projet : jamais dans project.widgets, jamais enregistrés", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  const start = main.indexOf("// Composants créés par code : voir component-ui-commands.ts.");
  const end = main.indexOf("spawnCommit:", start);
  assert.ok(start > 0 && end > start);
  const block = main.slice(start, end);
  assert.match(block, /spawn:/);
  assert.match(block, /despawn:/);
  assert.match(main, /spawnCommit: \(\) => \{ if \(!builtDirty\) return; builtDirty = false; if \(mode === "preview"\) renderCanvas\(\); \}/);
  assert.doesNotMatch(block, /project\.widgets\.(push|splice|unshift)|saveProject|markDirty|pushHistory/, "aucune écriture dans le projet depuis spawn / despawn");
  assert.match(main, /\? \[\.\.\.project\.widgets, \.\.\.builtWidgetsOfActive\(\)\] : project\.widgets;/, "affichés en aperçu uniquement");
  assert.match(main, /runtimeBuiltWidgets\.clear\(\)/, "l'arrêt de l'aperçu efface les cartes");
});
