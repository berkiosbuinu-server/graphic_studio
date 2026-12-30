// DatePicker (v0.7.309) : les commandes « dp-* » exécutées par le vrai interpréteur BERKIOS CODE.
import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { DatePicker, runDatePickerOp } from "../src/model/datepicker.ts";

const TODAY = "2026-11-22"; // dimanche
const mk = (init: ConstructorParameters<typeof DatePicker>[0] = {}) => new DatePicker(init, () => TODAY);

function run(lines: string | string[], opts: { initial?: Record<string, string>; picker?: DatePicker; noHost?: boolean } = {}) {
  const values = new Map<string, string>(Object.entries(opts.initial ?? {}));
  const picker = opts.picker ?? mk();
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref) || ref === "Date",
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {}, beep: () => {},
    ...(opts.noHost ? {} : { datepicker: (_t: string, op: string, args: string[]) => runDatePickerOp(picker, op, args) }),
  };
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values, picker };
}
const ok = (lines: string | string[], opts: Parameters<typeof run>[1] = {}) => { const r = run(lines, opts); assert.equal(r.result.ok, true, r.result.error); return r; };
const fails = (lines: string | string[], re: RegExp, opts: Parameters<typeof run>[1] = {}) => { const r = run(lines, opts); assert.equal(r.result.ok, false); assert.match(r.result.error ?? "", re); return r; };

test("catalogue : 23 commandes, alias français dp-* et anglais datepicker-*, catégorie documentée", () => {
  const list = EXTRA_COMMANDS.filter((c) => c.category === "Sélecteur de date");
  assert.equal(list.length, 23);
  for (const c of list) { assert.ok(c.names[0].startsWith("dp-"), c.id); assert.ok(c.names.some((n) => n.startsWith("datepicker-")), c.id); assert.ok(c.summary.length > 20, c.id); assert.ok(c.usage.startsWith(c.names[0]), c.id); }
});

test("script : choisir, lire (formats), état, jour de la semaine, effacer", () => {
  const { values, picker } = ok([
    'dp-etat "Date" "$e0"', 'dp-rempli "Date" "$r0"',
    'dp-definir "Date" "25/12/2026"',
    'dp-lire "Date" "$iso"', 'dp-lire "Date" "$fr" affiche', 'dp-lire "Date" "$long" long', 'dp-lire "Date" "$jma" "JJ/MM/AAAA"',
    'dp-jour-semaine "Date" "$j1"', 'dp-jour-semaine "Date" "$j2" court', 'dp-jour-semaine "Date" "$j3" iso',
    'dp-etat "Date" "$e1"', 'dp-rempli "Date" "$r1"',
  ]);
  assert.equal(values.get("$e0"), "vide"); assert.equal(values.get("$r0"), "non");
  assert.equal(values.get("$iso"), "2026-12-25"); assert.equal(values.get("$fr"), "25/12/2026"); assert.equal(values.get("$long"), "vendredi 25 décembre 2026"); assert.equal(values.get("$jma"), "25/12/2026");
  assert.equal(values.get("$j1"), "vendredi"); assert.equal(values.get("$j2"), "ven."); assert.equal(values.get("$j3"), "5");
  assert.equal(values.get("$e1"), "date"); assert.equal(values.get("$r1"), "oui"); assert.equal(picker.start, "2026-12-25");
  ok(['dp-effacer "Date"', 'dp-lire "Date" "$v"'], { picker, initial: { $v: "x" } });
  assert.equal(picker.start, "");
});

test("script : mots-clés (aujourd'hui, demain, +N), déplacement, variables et interpolation", () => {
  const { values, picker } = ok([
    'dp-definir "Date" "demain"', 'dp-lire "Date" "$a"',
    'dp-aujourdhui "Date"', 'dp-lire "Date" "$b"',
    'dp-deplacer "Date" 1 mois', 'dp-lire "Date" "$c"',
    'dp-deplacer "Date" -10 jours', 'dp-lire "Date" "$d"',
    'dp-definir "Date" "$saisie"', 'dp-lire "Date" "$e"',
    'dp-definir "Date" "{$annee}-03-09"', 'dp-lire "Date" "$f"',
  ], { initial: { $saisie: "+7", $annee: "2027" } });
  assert.deepEqual(["$a", "$b", "$c", "$d", "$e", "$f"].map((k) => values.get(k)), ["2026-11-23", "2026-11-22", "2026-12-22", "2026-12-12", "2026-11-29", "2027-03-09"]);
  assert.equal(picker.start, "2027-03-09");
});

test("script : plage — mode, dates, début, fin, durées, état", () => {
  const { values } = ok([
    'dp-mode "Date" plage', 'dp-plage "Date" "2026-12-01" "2026-12-10"',
    'dp-debut "Date" "$d"', 'dp-fin "Date" "$f" "d MMM"', 'dp-lire "Date" "$tout"',
    'dp-duree "Date" "$j"', 'dp-duree "Date" "$n" nuits', 'dp-duree "Date" "$s" semaines', 'dp-etat "Date" "$e"',
    'dp-deplacer "Date" 1 semaine', 'dp-lire "Date" "$decale"',
  ]);
  assert.equal(values.get("$d"), "2026-12-01"); assert.equal(values.get("$f"), "10 déc."); assert.equal(values.get("$tout"), "2026-12-01 / 2026-12-10");
  assert.equal(values.get("$j"), "10"); assert.equal(values.get("$n"), "9"); assert.equal(values.get("$s"), "1"); assert.equal(values.get("$e"), "plage"); assert.equal(values.get("$decale"), "2026-12-08 / 2026-12-17");
  // en mode simple, début et fin valent la date choisie
  const s = ok(['dp-definir "Date" "2026-12-05"', 'dp-debut "Date" "$a"', 'dp-fin "Date" "$b"', 'dp-duree "Date" "$c"']);
  assert.deepEqual([s.values.get("$a"), s.values.get("$b"), s.values.get("$c")], ["2026-12-05", "2026-12-05", "1"]);
});

test("script : limites, jours et dates désactivés, refus sans modification", () => {
  const { picker } = ok([
    'dp-limites "Date" "2026-11-10" "2026-12-20"', 'dp-jours-desactives "Date" "samedi, dimanche"', 'dp-dates-desactivees "Date" "2026-11-25, 2026-12-01..2026-12-03"',
    'dp-definir "Date" "2026-11-24"',
  ]);
  assert.equal(picker.start, "2026-11-24");
  fails('dp-definir "Date" "2026-11-05"', /avant le 10\/11\/2026/, { picker });
  fails('dp-definir "Date" "2026-11-28"', /samedi/, { picker });
  fails('dp-definir "Date" "2026-12-02"', /jour désactivé/, { picker });
  fails('dp-deplacer "Date" 1 an', /après le 20\/12\/2026/, { picker });
  fails('dp-aujourdhui "Date"', /dimanche/, { picker });
  assert.equal(picker.start, "2026-11-24"); // jamais modifié par un refus
  ok(['dp-jours-desactives "Date" "aucun"', 'dp-limites "Date" "" ""', 'dp-definir "Date" "2027-01-01"'], { picker });
  assert.equal(picker.start, "2027-01-01");
});

test("script : repères, options, style, affichage du mois, ouvrir/fermer", () => {
  const { picker } = ok([
    'dp-style "Date" calendrier', 'dp-marquer "Date" "2026-12-25, 2026-12-31" "Fête" rouge', 'dp-marquer "Date" "2026-12-24" "Veille"',
    'dp-option "Date" format "d MMMM yyyy"', 'dp-option "Date" langue en-US', 'dp-option "Date" semaines vrai', 'dp-option "Date" accent violet', 'dp-option "Date" premier-jour samedi',
    'dp-afficher "Date" "2027-03-01"', 'dp-ouvrir "Date"', 'dp-fermer "Date"',
  ]);
  assert.equal(picker.options.style, "inline"); assert.equal(picker.marks.size, 3); assert.equal(picker.marks.get("2026-12-25")!.color, "#dc2626");
  assert.equal(picker.options.locale, "en-US"); assert.equal(picker.options.format, "d MMMM yyyy"); assert.equal(picker.options.weekNumbers, true); assert.equal(picker.options.accent, "#7c3aed"); assert.equal(picker.options.firstDay, 6);
  assert.deepEqual([picker.viewY, picker.viewM], [2027, 3]); assert.equal(picker.start, ""); assert.equal(picker.open, false);
  ok('dp-marques-effacer "Date"', { picker }); assert.equal(picker.marks.size, 0);
  const p2 = ok(['dp-ouvrir "Date"']).picker; assert.equal(p2.open, true);
  ok(['dp-style "Date" molette', 'dp-ouvrir "Date"'], { picker: mk() }); // sans effet hors style déroulant
});

test("script : erreurs claires — option, style, mode, plage en mode simple, dates invalides, absence d'hôte", () => {
  fails('dp-option "Date" couleur-de-fond rouge', /Option inconnue/);
  fails('dp-option "Date" semaines peut-etre', /vrai ou faux/);
  fails('dp-style "Date" cube', /Style inconnu/);
  fails('dp-mode "Date" triple', /Mode attendu/);
  fails('dp-mode "Date" plage', /pas pour les styles molette et listes|n'existe pas/, { picker: mk({ style: "wheel" }) });
  fails('dp-plage "Date" "2026-12-01" "2026-12-10"', /pas en mode plage/);
  fails(['dp-mode "Date" plage', 'dp-plage "Date" "2026-12-10" "2026-12-01"'], /précède/);
  fails('dp-definir "Date" "31/02/2026"', /n'est pas une date valide/);
  fails('dp-definir "Date" "bientôt"', /Date non reconnue/);
  fails('dp-marquer "Date" "2026-12-25" "x" fuchsia', /Couleur inconnue/);
  fails('dp-duree "Date" "$n" ans', /Unité attendue/, { picker: (() => { const p = mk(); p.set("2026-12-01"); return p; })() });
  fails('dp-deplacer "Date" 1 jour', /Aucune date à déplacer/);
  fails('dp-deplacer "Date" 1,5 jour', /entier/, { picker: (() => { const p = mk(); p.set("2026-12-01"); return p; })() });
  fails('dp-definir "Date"', /Arguments manquants. Syntaxe : dp-definir/);
  fails('dp-definir "Date" "2026-12-01"', /pas pris en charge/, { noHost: true });
});

test("une erreur n'interrompt pas les commandes précédentes ; l'aperçu garde l'état déjà acquis", () => {
  const r = run(['dp-definir "Date" "2026-12-01"', 'dp-definir "Date" "31/02/2026"', 'dp-definir "Date" "2026-12-09"']);
  assert.equal(r.result.ok, false); assert.equal(r.picker.start, "2026-12-01");
});
