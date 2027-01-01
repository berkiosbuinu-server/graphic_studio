// Code des composants : récursion, méthodes par défaut d'interface, propriétés statiques et d'interface (v0.7.304).
import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

function makeHost() {
  const values = new Map<string, string>();
  const messages: { message: string; kind?: string }[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$"), get: (ref) => values.get(ref) ?? "", set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: (message, kind) => { messages.push({ message, kind }); }, open: () => {}, toggleSidebar: () => {},
  };
  return { host, values, messages };
}
const run = (source: string) => { const h = makeHost(); const result = runComponentScriptSource(source, "click", h.host); return { ...h, result }; };
const failsWith = (source: string, pattern: RegExp) => { const r = run(source); assert.equal(r.result.ok, false); assert.match(r.result.error ?? "", pattern); };
const diagnostics = (source: string) => parseComponentScript(source).diagnostics.map((d) => d.message).join("|");

test("récursion d'une fonction : factorielle et suite de Fibonacci", () => {
  const r = run(`
fonction fact n
  si "$n" <= 1 alors renvoyer 1
  calculer "$m" "$n" - "$un"
  $sous = fact $m
  calculer "$p" "$n" * "$sous"
  renvoyer "{$p}"
fonction fib n
  local a
  local b
  local x
  local y
  local s
  si "$n" < 2 alors renvoyer "{$n}"
  calculer "$a" "$n" - "$un"
  $x = fib $a
  calculer "$b" "$n" - "$deux"
  $y = fib $b
  calculer "$s" "$x" + "$y"
  renvoyer "{$s}"
quand clic
  $un = 1
  $deux = 2
  $f = fact 10
  $g = fib 15
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$f"), "3628800");
  assert.equal(r.values.get("$g"), "610");
});

test("récursion d'une méthode (profondeur 50) ; les paramètres de chaque niveau sont préservés", () => {
  const r = run(`
classe Somme
  methode jusqua n
    si "$n" <= 0 alors renvoyer 0
    calculer "$m" "$n" - "$un"
    $reste = $self.jusqua $m
    calculer "$t" "$n" + "$reste"
    renvoyer "{$t}"
quand clic
  $un = 1
  nouveau Somme "$s"
  $r = $s.jusqua 50
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$r"), "1275");
});

test("récursion infinie : arrêtée par le garde-fou (profondeur) ; trop d'appels : arrêtée aussi", () => {
  failsWith(`
fonction boucle
  boucle
quand clic
  boucle
`, /trop imbriqués \(100 maximum\)/);
  failsWith(`
fonction large n
  local m
  si "$n" <= 0 alors renvoyer 0
  calculer "$m" "$n" - "$un"
  large $m
  large $m
quand clic
  $un = 1
  large 20
`, /Trop d'appels/);
});

const IFACE = `
interface Salueur
  methode nom
  methode saluer
    $n = $self.nom
    renvoyer "Bonjour {$n}"
  methode crier
    $s = $self.saluer
    renvoyer "{$s} !"

classe Awa implemente Salueur
  methode nom
    renvoyer "Awa"

classe Koffi implemente Salueur
  methode nom
    renvoyer "Koffi"
  methode saluer
    $n = $self.nom
    renvoyer "Salut {$n}"
`;

test("interface : méthode par défaut, redéfinition possible, appel d'une méthode abstraite depuis le défaut", () => {
  const r = run(IFACE + `
quand clic
  nouveau Awa "$a"
  nouveau Koffi "$k"
  $x = $a.saluer
  $y = $k.saluer
  $z = $a.crier
  $w = $k.crier
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.deepEqual(["$x", "$y", "$z", "$w"].map((k) => r.values.get(k)), ["Bonjour Awa", "Salut Koffi", "Bonjour Awa !", "Salut Koffi !"]);
});

test("interface : le défaut ne dispense pas d'implémenter la signature ; arité d'une redéfinition vérifiée", () => {
  assert.match(diagnostics(IFACE.replace(/classe Awa implemente Salueur\n  methode nom\n    renvoyer "Awa"/, 'classe Awa implemente Salueur\n  champ x 1') + 'quand clic\n  message "ok"'), /doit implémenter la méthode « nom »/);
  assert.match(diagnostics(IFACE + `
classe Mauvais implemente Salueur
  methode nom
    renvoyer "x"
  methode saluer fort
    renvoyer "y"
quand clic
  message "ok"
`), /doit avoir 0 paramètre/);
});

test("interface : un défaut hérité d'une interface étendue ; la classe mère l'emporte sur le défaut", () => {
  const r = run(`
interface A
  methode qui
    renvoyer "defaut"
interface B herite A
  methode autre
classe Base
  methode qui
    renvoyer "base"
classe C extends Base implements B
  methode autre
    renvoyer "c"
classe D implemente B
  methode autre
    renvoyer "d"
quand clic
  nouveau C "$c"
  nouveau D "$d"
  $x = $c.qui
  $y = $d.qui
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$x"), "base"); assert.equal(r.values.get("$y"), "defaut");
});

test("interface : propriétés exigées (champ ou propriété, accesseurs demandés)", () => {
  const base = `
interface Nommable
  propriete nom
  propriete code lire ecrire
`;
  const ok = run(base + `
classe P implemente Nommable
  champ nom "Awa"
  champ _c ""
  propriete code
    lire
      renvoyer "{$self._c}"
    ecrire v
      $self._c = $v
quand clic
  nouveau P "$p"
  $p.code = "X1"
  $r = $p.code
  $e = $p.est Nommable
`);
  assert.equal(ok.result.ok, true, ok.result.error);
  assert.equal(ok.values.get("$r"), "X1"); assert.equal(ok.values.get("$e"), "1");
  assert.match(diagnostics(base + 'classe Q implemente Nommable\n  champ nom "x"\nquand clic\n  message "ok"'), /doit avoir un champ ou une propriété « code »/);
  assert.match(diagnostics(base + 'classe Q implemente Nommable\n  champ nom "x"\n  propriete code\n    lire\n      renvoyer "1"\nquand clic\n  message "ok"'), /accesseur « ecrire »/);
  assert.match(diagnostics('interface I\n  propriete p\n    lire\n      renvoyer "1"\nquand clic\n  message "ok"'), /Dans la classe|signatures/);
});

test("propriété statique : lecture / écriture par la classe, partagée, héritée, privée en interne", () => {
  const r = run(`
classe Compteur
  prive statique champ _n 0
  statique propriete total
    lire
      renvoyer "{$Compteur._n}"
    ecrire v
      si "$v" >= 0 alors set "$Compteur._n" "{$v}"
  constructeur
    calculer "$n2" "$Compteur._n" + "$un"
    $Compteur._n = $n2
classe Sous herite Compteur
  champ x 1
quand clic
  $un = 1
  nouveau Compteur "$a"
  nouveau Sous "$b"
  $t = $Compteur.total
  $Compteur.total = 10
  $u = $Sous.total
`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$t"), "2"); assert.equal(r.values.get("$u"), "10");
  failsWith(`
classe C
  prive statique champ _n 0
  statique propriete n
    lire
      renvoyer "{$C._n}"
quand clic
  $a = $C._n
`, /privé/);
  failsWith(`
classe C
  statique propriete n
    lire
      renvoyer "1"
quand clic
  $C.n = 3
`, /lecture seule/);
});

test("exemple 18 (récursion, défaut d'interface, propriété statique)", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../../examples/berkios-code/1.3/code-composants/18-recursion-defauts-statiques.berkios-code.txt", import.meta.url), "utf8");
  const r = run(source);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.messages.at(-1)?.message, "6! = 720 — Bonjour Awa — total 3");
});
