import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runScriptStatements, type ScriptHost } from "../src/model/component-script.ts";
import { substituteBerkiosVariables } from "../src/model/python-inline.ts";
import { executePython } from "../../bridge/python-engine.mjs";

const parse = (src: string) => parseComponentScript(src);
const kinds = (src: string) => (parse(src).handlers.click || []).map((s) => s.command);

test("le Python s'écrit parmi les commandes BERKIOS sans « python: »", () => {
  const parsed = parse(`quand clic:
    import pandas as pd
    $fichier = "ventes.csv"
    df = pd.read_csv($fichier)
    total = df["montant"].sum()
    message "Total fini"
    print(total)`);
  assert.deepEqual(parsed.diagnostics, []);
  const list = parsed.handlers.click || [];
  assert.deepEqual(list.map((s) => s.command), ["python", "set", "python", "message", "python"]);
  assert.equal(list[0].args[0], "import pandas as pd");
  assert.equal(list[2].args[0], 'df = pd.read_csv($fichier)\ntotal = df["montant"].sum()');
  assert.equal(list[4].args[0], "print(total)");
});

test("les blocs Python indentés (def, for, if) restent entiers et dé-indentés", () => {
  const parsed = parse(`quand clic:
    def carre(n):
        return n * n
    liste = [carre(i) for i in range(4)]
    for v in liste:
        if v > 3:
            print(v)
        else:
            print("petit")
    message "ok"`);
  assert.deepEqual(parsed.diagnostics, []);
  const list = parsed.handlers.click || [];
  assert.deepEqual(list.map((s) => s.command), ["python", "message"]);
  assert.match(list[0].args[0], /^def carre\(n\):\n    return n \* n\nliste = /);
  assert.match(list[0].args[0], /else:\n        print\("petit"\)$/);
});

test("un appel sur plusieurs lignes n'est pas coupé", () => {
  const parsed = parse(`quand clic:
    data = {
        "a": 1,
        "b": 2,
    }
    message "fin"`);
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual(kinds(`quand clic:\n    data = {\n        "a": 1,\n    }\n    message "fin"`), ["python", "message"]);
});

test("les commandes BERKIOS existantes ne sont jamais prises pour du Python", () => {
  const src = `quand clic:
    $x = 3
    x = 4
    message "bonjour"
    message.info("Salut")
    set "$a" "1"
    si $x = 3 alors message "trois"`;
  const parsed = parse(src);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok((parsed.handlers.click || []).every((s) => s.command !== "python"));
});

test("l'ancien bloc « python: » explicite fonctionne toujours", () => {
  const parsed = parse(`quand clic:\n    python:\n        print("x")\n    message "ok"`);
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual((parsed.handlers.click || []).map((s) => s.command), ["python", "message"]);
});

test("le Python fonctionne aussi dans une fonction BERKIOS et dans une boucle", () => {
  const parsed = parse(`fonction analyse:
    import math
    racine = math.sqrt(16)
    message "ok"
quand clic:
    analyse`);
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual(parsed.functions.byName.get("analyse")!.statements.map((s) => s.command), ["python", "message"]);
});

test("$variable est remplacée par un littéral Python sûr (jamais dans une chaîne ni un commentaire)", () => {
  const values: Record<string, string> = { $n: "12", $nom: 'Ali "le" grand', $ok: "true", $zip: "01234" };
  const read = (k: string) => values[k];
  assert.equal(substituteBerkiosVariables('a = $n + 1  # $n\nb = "$n"\nc = $nom\nd = $ok\ne = $zip\nf = $absent', read),
    'a = 12 + 1  # $n\nb = "$n"\nc = "Ali \\"le\\" grand"\nd = True\ne = "01234"\nf = None');
});

test("exécution réelle : variables Python partagées entre segments, $variables dans les deux sens", async () => {
  const parsed = parse(`quand clic:
    $base = 10
    import math
    racine = math.sqrt($base * 1.6)
    set "$info" "racine calculée"
    resultat = int(racine) + $base
    texte = f"{resultat} ({$info})"
    berkios_set("$final", texte)
    message "Terminé : {$final}"`);
  assert.deepEqual(parsed.diagnostics, []);
  const values = new Map<string, string>(); const messages: string[] = [];
  const sessionId = "test" + Date.now().toString(36);
  const host: ScriptHost = {
    has: (n) => n.startsWith("$") || values.has(n), get: (n) => values.get(n) ?? "", set: (n, v) => { values.set(n, v); },
    notify: (m) => { messages.push(m); }, open: () => {},
    python: (code) => executePython({ code, sessionId }),
  };
  const run = runScriptStatements(parsed.handlers.click || [], host);
  const done = run.pending ? await run.pending : run;
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(values.get("$resultat"), "14");
  assert.equal(values.get("$final"), "14 (racine calculée)");
  assert.ok(messages.some((m) => m.includes("Terminé : 14 (racine calculée)")), messages.join("|"));
});
