// Code des composants : classes, objets, méthodes, héritage, visibilité, statique, abstrait (v0.7.295).
import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

function makeHost() {
  const values = new Map<string, string>();
  const messages: { message: string; kind?: string }[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$"),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (message, kind) => { messages.push({ message, kind }); },
    open: () => {},
    toggleSidebar: () => {},
  };
  return { host, values, messages };
}
const run = (source: string) => { const h = makeHost(); const result = runComponentScriptSource(source, "click", h.host); return { ...h, result }; };
const failsWith = (source: string, pattern: RegExp) => { const r = run(source); assert.equal(r.result.ok, false); assert.match(r.result.error ?? "", pattern); };

const COMPTE = `
classe Compte
  champ titulaire ""
  champ solde 0
  prive champ code "0000"
  statique champ total 0
  constructeur titulaire solde
    $self.titulaire = $titulaire
    $self.solde = $solde
    $Compte.total = 1
  methode deposer montant
    calculer "$self.solde" "$self.solde" + "$montant"
    renvoyer "{$self.solde}"
  methode verifier code
    si "$self.code" = $code alors renvoyer "ok"
    renvoyer "non"
`;

test("classe : nouveau, constructeur, champs, méthode avec valeur de retour", () => {
  const r = run(COMPTE + `
quand clic
  nouveau Compte "$c" "Alice" 100
  $c.deposer 50
  $r = $c.deposer 25
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$r"), "175");
  assert.equal(r.values.get("$c")?.startsWith("obj:Compte#"), true);
  assert.equal(r.values.get(`$${r.values.get("$c")}.titulaire`), "Alice");
});

test("deux objets ont des champs indépendants ; une référence copiée désigne le même objet", () => {
  const r = run(COMPTE + `
quand clic
  nouveau Compte "$a" "A" 10
  nouveau Compte "$b" "B" 20
  $a.deposer 5
  $c = $a
  $c.deposer 1
  $ra = $a.solde
  $rb = $b.solde
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$ra"), "16");
  assert.equal(r.values.get("$rb"), "20");
});

test("l'interpolation {$objet.champ} et la lecture/écriture directe fonctionnent", () => {
  const r = run(COMPTE + `
quand clic
  nouveau Compte "$c" "Awa" 3
  $c.solde = 9
  set "$texte" "{$c.titulaire} : {$c.solde}"
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$texte"), "Awa : 9");
});

test("champs prive : accessibles dans la classe seulement ; champ inconnu signalé", () => {
  failsWith(COMPTE + `
quand clic
  nouveau Compte "$c" "A" 1
  $x = $c.code
`, /privé/);
  const ok = run(COMPTE + `
quand clic
  nouveau Compte "$c" "A" 1
  $r = $c.verifier "0000"
`);
  assert.equal(ok.values.get("$r"), "ok");
  failsWith(COMPTE + `
quand clic
  nouveau Compte "$c" "A" 1
  $c.inexistant = 1
`, /n'a pas de champ/);
});

test("héritage : champs et méthodes hérités, redéfinition, parent.methode et parent.constructeur", () => {
  const r = run(COMPTE + `
classe Epargne herite Compte
  champ taux 2
  constructeur titulaire solde taux
    parent.constructeur $titulaire $solde
    $self.taux = $taux
  methode deposer montant
    parent.deposer $montant
    renvoyer "epargne:{$self.solde}"
  methode interets
    calculer "$self.solde" "$self.solde" + "$self.taux"
quand clic
  nouveau Epargne "$e" "Eve" 100 5
  $r = $e.deposer 10
  $e.interets
  $s = $e.solde
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$r"), "epargne:110");
  assert.equal(r.values.get("$s"), "115");
});

test("polymorphisme : la méthode de la classe réelle est appelée, même via une méthode du parent", () => {
  const r = run(`
classe Animal
  methode crier
    renvoyer "..."
  methode presenter
    $v = $self.crier
    renvoyer "je dis {$v}"
classe Chien herite Animal
  methode crier
    renvoyer "Wouf"
quand clic
  nouveau Animal "$a"
  nouveau Chien "$c"
  $ra = $a.presenter
  $rc = $c.presenter
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$ra"), "je dis ...");
  assert.equal(r.values.get("$rc"), "je dis Wouf");
});

test("classes abstraites : instanciation refusée, méthodes à implémenter", () => {
  const base = `
abstraite classe Forme
  abstraite methode aire
  methode decrire
    $a = $self.aire
    renvoyer "aire {$a}"
classe Carre herite Forme
  champ cote 3
  methode aire
    calculer "$r" "$self.cote" * "$self.cote"
    renvoyer "{$r}"
`;
  const ok = run(base + `
quand clic
  nouveau Carre "$c"
  $d = $c.decrire
`);
  assert.equal(ok.values.get("$d"), "aire 9");
  failsWith(base + `quand clic\n  nouveau Forme "$f"\n`, /abstraite/);
  const bad = parseComponentScript(`abstraite classe F\n  abstraite methode a\nclasse G herite F\n  champ x 1\nquand clic\n  nouveau G "$g"\n`);
  assert.match(bad.diagnostics[0].message, /doit implémenter la méthode abstraite/);
  assert.match(parseComponentScript(`classe F\n  abstraite methode a\nquand clic\n  message "x"\n`).diagnostics[0].message, /exige une classe abstraite/);
});

test("membres statiques : champ partagé et méthode appelée sur la classe", () => {
  const r = run(`
classe Compteur
  statique champ total 10
  champ id 0
  statique methode incrementer pas
    calculer "$Compteur.total" "$Compteur.total" + "$pas"
    renvoyer "{$Compteur.total}"
quand clic
  Compteur.incrementer 5
  $a = Compteur.incrementer 1
  $b = $Compteur.total
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$a"), "16");
  assert.equal(r.values.get("$b"), "16");
});

test("méthode privée / protégée, arité et erreurs d'analyse", () => {
  failsWith(`
classe A
  prive methode secret
    renvoyer "s"
  methode ouvert
    renvoyer "{$self.secret}"
quand clic
  nouveau A "$a"
  $x = $a.secret
`, /privé/);
  failsWith(COMPTE + `quand clic\n  nouveau Compte "$c" "A"\n`, /attend 2 valeur/);
  failsWith(COMPTE + `quand clic\n  nouveau Compte "$c" "A" 1\n  $c.deposer\n`, /attend 1 valeur/);
  failsWith(COMPTE + `quand clic\n  $z = 5\n  $z.deposer 1\n`, /ne contient pas d'objet/);
  assert.match(parseComponentScript(`classe A herite B\nquand clic\n  message "x"\n`).diagnostics[0].message, /n'existe pas/);
  assert.match(parseComponentScript(`classe A herite B\nclasse B herite A\nquand clic\n  message "x"\n`).diagnostics[0].message, /Cycle|n'existe/);
  assert.match(parseComponentScript(`classe A\n  champ x 1\n  champ x 2\nquand clic\n  message "x"\n`).diagnostics[0].message, /deux fois/);
  assert.match(parseComponentScript(`classe A\n  message "oups"\nquand clic\n  message "x"\n`).diagnostics[0].message, /champ nom/);
});

test("anglais : class / field / method / constructor / new / extends", () => {
  const r = run(`
class Base
  field n 1
  method get
    give "{$self.n}"
class Child extends Base
  constructor v
    $self.n = $v
new Child "$c" 7
quand clic
  new Child "$c" 7
  $r = $c.get
`.replace("new Child \"$c\" 7\nquand", "quand"));
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$r"), "7");
});

test("sans classe, le comportement des fonctions existantes ne change pas", () => {
  const r = run(`
fonction double x
  set "$k" "2"
  calculer "$r" "$x" * "$k"
  renvoyer "{$r}"
quand clic
  $a = double 4
`);
  assert.equal(r.values.get("$a"), "8");
});
