// Code des composants : interfaces, propriétés (lire / ecrire), est / nomclasse (v0.7.303).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

function makeHost() {
  const values = new Map<string, string>();
  const messages: { message: string; kind?: string }[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$"),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: (message, kind) => { messages.push({ message, kind }); }, open: () => {}, toggleSidebar: () => {},
  };
  return { host, values, messages };
}
const run = (source: string) => { const h = makeHost(); const result = runComponentScriptSource(source, "click", h.host); return { ...h, result }; };
const failsWith = (source: string, pattern: RegExp) => { const r = run(source); assert.equal(r.result.ok, false); assert.match(r.result.error ?? "", pattern); };
const diagnostics = (source: string) => parseComponentScript(source).diagnostics.map((d) => d.message);

const FORMES = `
interface Forme
  methode aire
  methode nommer prefixe

interface Dessinable herite Forme
  methode dessiner

classe Carre implemente Dessinable
  champ cote 2
  methode aire
    calculer "$r" "$self.cote" * "$self.cote"
    renvoyer "{$r}"
  methode nommer prefixe
    renvoyer "{$prefixe}-carre"
  methode dessiner
    renvoyer "[]"

classe Cercle implemente Forme
  methode aire
    renvoyer "3"
  methode nommer prefixe
    renvoyer "{$prefixe}-cercle"

classe CarreColore herite Carre
  champ couleur "rouge"
`;

test("interface : une classe qui l'implémente est utilisable (méthodes, héritage d'interface)", () => {
  const r = run(FORMES + `
quand clic
  nouveau Carre "$c"
  $a = $c.aire
  $n = $c.nommer "F"
  $d = $c.dessiner
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$a"), "4");
  assert.equal(r.values.get("$n"), "F-carre");
  assert.equal(r.values.get("$d"), "[]");
});

test("est : classe, parent, interface, interface héritée ; non pour un type étranger", () => {
  const r = run(FORMES + `
quand clic
  nouveau CarreColore "$c"
  nouveau Cercle "$o"
  $a = $c.est Carre
  $b = $c.est Dessinable
  $d = $c.est Forme
  $e = $c.est Cercle
  $f = $o.est Dessinable
  $g = $o.est Forme
  $h = $c.nomclasse
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.deepEqual(["$a", "$b", "$d", "$e", "$f", "$g", "$h"].map((k) => r.values.get(k)), ["1", "1", "1", "0", "0", "1", "CarreColore"]);
});

test("est : classe inconnue refusée ; usage dans une condition", () => {
  failsWith(FORMES + `
quand clic
  nouveau Cercle "$o"
  $a = $o.est Fantome
`, /inconnue/);
  const r = run(FORMES + `
quand clic
  nouveau Cercle "$o"
  $a = $o.est Forme
  si "$a" = 1 alors message "forme"
`);
  assert.equal(r.messages.at(-1)?.message, "forme");
});

test("interface : méthode manquante, arité différente, instanciation, classe/interface confondues", () => {
  assert.match(diagnostics(`
interface Forme
  methode aire
classe Vide implemente Forme
  champ x 1
quand clic
  message "ok"
`).join("|"), /doit implémenter la méthode « aire » de l'interface « Forme »/);
  assert.match(diagnostics(`
interface Forme
  methode nommer prefixe
classe A implemente Forme
  methode nommer
    renvoyer "x"
quand clic
  message "ok"
`).join("|"), /doit avoir 1 paramètre/);
  failsWith(FORMES + `
quand clic
  nouveau Forme "$f"
`, /interface/);
  assert.match(diagnostics(`
classe Base
  champ x 1
classe A implemente Base
  champ y 1
quand clic
  message "ok"
`).join("|"), /est une classe/);
  assert.match(diagnostics(`
interface I
  methode f
classe A herite I
  champ y 1
quand clic
  message "ok"
`).join("|"), /est une interface/);
  assert.match(diagnostics(`
classe A implemente Absente
  champ y 1
quand clic
  message "ok"
`).join("|"), /n'existe pas/);
  assert.match(diagnostics(`
interface I herite J
  methode f
interface J herite I
  methode g
quand clic
  message "ok"
`).join("|"), /Cycle/);
  assert.match(diagnostics(`
interface I
  champ x 1
quand clic
  message "ok"
`).join("|"), /que des signatures/);
});

test("classe abstraite qui implémente une interface : la sous-classe concrète doit tout fournir", () => {
  const src = `
interface Forme
  methode aire
abstraite classe Base implemente Forme
  champ n 1
classe Disque herite Base
  methode aire
    renvoyer "3"
quand clic
  nouveau Disque "$d"
  $a = $d.aire
  $e = $d.est Forme
`;
  const r = run(src);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$a"), "3"); assert.equal(r.values.get("$e"), "1");
  assert.match(diagnostics(src.replace(/  methode aire\n    renvoyer "3"\n/, "  methode autre\n    renvoyer \"3\"\n")).join("|"), /doit implémenter la méthode « aire »/);
});

const PERSONNE = `
classe Personne
  champ _age 0
  champ prenom "Awa"
  propriete age
    lire
      renvoyer "{$self._age}"
    ecrire v
      si "$v" < 0 alors message erreur "Age negatif"
      si "$v" >= 0 alors set "$self._age" "{$v}"
  propriete majeur
    lire
      si "$self._age" >= 18 alors renvoyer "oui"
      renvoyer "non"
  propriete code
    ecrire valeur
      $self.prenom = $valeur
`;

test("propriété : lecture, écriture avec validation, interpolation, propriété calculée", () => {
  const r = run(PERSONNE + `
quand clic
  nouveau Personne "$p"
  $p.age = 20
  $a = $p.age
  $m = $p.majeur
  $p.age = 10
  $m2 = $p.majeur
  message "{$p.age} ans"
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.deepEqual([r.values.get("$a"), r.values.get("$m"), r.values.get("$m2")], ["20", "oui", "non"]);
  assert.equal(r.messages.at(-1)?.message, "10 ans");
});

test("propriété : lecture seule / écriture seule ; ne perturbe pas $resultat", () => {
  failsWith(PERSONNE + `
quand clic
  nouveau Personne "$p"
  $p.majeur = "oui"
`, /lecture seule/);
  failsWith(PERSONNE + `
quand clic
  nouveau Personne "$p"
  $x = $p.code
`, /écriture seule/);
  const r = run(PERSONNE + `
quand clic
  nouveau Personne "$p"
  $resultat = "garde"
  $a = $p.age
  $b = "{$resultat}"
  $p.code = "Zara"
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$b"), "garde");
  assert.equal(r.values.get(`$${r.values.get("$p")}.prenom`), "Zara");
});

test("propriété : héritée, privée, et objet en propriété (chemin $a.b.c)", () => {
  const r = run(PERSONNE + `
classe Eleve herite Personne
  champ ecole "X"
classe Classe
  champ chef ""
  propriete delegue
    lire
      renvoyer "{$self.chef}"
quand clic
  nouveau Eleve "$e"
  $e.age = 7
  $a = $e.age
  nouveau Classe "$k"
  $k.chef = $e
  $b = $k.delegue.age
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$a"), "7"); assert.equal(r.values.get("$b"), "7");
  failsWith(`
classe C
  champ _s 1
  prive propriete secret
    lire
      renvoyer "{$self._s}"
  methode lecture
    $x = $self.secret
    renvoyer "{$x}"
quand clic
  nouveau C "$c"
  $y = $c.lecture
  $z = $c.secret
`, /privé/);
});

test("propriété : diagnostics (doublon, accesseur en double, lire avec paramètre, champ homonyme)", () => {
  assert.match(diagnostics(`
classe C
  champ x 1
  propriete x
    lire
      renvoyer "1"
quand clic
  message "ok"
`).join("|"), /déjà/);
  assert.match(diagnostics(`
classe C
  propriete p
    lire
      renvoyer "1"
    lire
      renvoyer "2"
quand clic
  message "ok"
`).join("|"), /déjà un accesseur/);
  assert.match(diagnostics(`
classe C
  propriete p
    lire v
      renvoyer "1"
quand clic
  message "ok"
`).join("|"), /pas de paramètre/);
});

test("sans classe ni interface, rien ne change (« est » reste un nom ordinaire)", () => {
  const r = run(`
quand clic
  $est = 3
  $b = "{$est}"
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$b"), "3");
});

test("exemple 17 (interfaces + propriétés) s'exécute et donne le résultat attendu", () => {
  const source = readFileSync(new URL("../../examples/berkios-code/1.3/code-composants/17-interfaces-proprietes.berkios-code.txt", import.meta.url), "utf8");
  const r = run(source);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.messages.at(-1)?.message, "FACTURE n°7 : 2360 — taxe 360 — Facture taxable : 1 — Devis taxable : 0 (Devis)");
});
