import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeHtml, highlightCode, opensBlock, scanLine, toggleComment, type HighlightContext } from "../src/model/code-highlight.ts";

const commands = new Set(["message", "set", "increment", "afficher", "masquer", "calculer", "incrementer", "message.modal", "repeter", "pendant-que", "pour-chaque", "si", "appeler"]);
const script = (functions: string[] = []): HighlightContext => ({ mode: "script", isCommand: (w) => commands.has(w), functions: new Set(functions) });
const bk: HighlightContext = { mode: "bk", isCommand: () => false, functions: new Set() };
const classes = (line: string, ctx: HighlightContext) => scanLine(line, ctx).filter((s) => s.cls).map((s) => `${s.cls}:${s.text}`);

test("commentaires : # et //, mais pas une couleur #fff", () => {
  assert.deepEqual(classes("  # bonjour", script()), ["comment:# bonjour"]);
  assert.deepEqual(classes("// note", script()), ["comment:// note"]);
  assert.deepEqual(classes("fond #f8fafc", bk), ["kw:fond", "color:#f8fafc"]);
});

test("événement, commande, chaîne avec interpolation", () => {
  assert.deepEqual(classes("quand clic", script()), ["kw:quand", "event:clic"]);
  assert.deepEqual(classes('  message "Total : {$t}"', script()), ["cmd:message", "string:\"Total : ", "interp:{$t}", "string:\""]);
});

test("variables, nombres, opérateurs et affectation d'une fonction", () => {
  assert.deepEqual(classes("$total = 0", script()), ["var:$total", "op:=", "num:0"]);
  assert.deepEqual(classes("$prix = ttc 100", script(["ttc"])), ["var:$prix", "op:=", "fn:ttc", "num:100"]);
});

test("fonction : nom déclaré, paramètres en variables", () => {
  assert.deepEqual(classes("fonction ttc montant", script(["ttc"])), ["kw:fonction", "fn:ttc"]);
  assert.deepEqual(classes("local taux", script()), ["kw:local"]);
});

test("branches alors / sinon et répétition : la commande imbriquée est colorée", () => {
  assert.deepEqual(classes('si "$a" > 3 alors message "ok" sinon afficher "x"', script()), ["cmd:si", "string:\"$a\"", "op:>", "num:3", "kw:alors", "cmd:message", "string:\"ok\"", "kw:sinon", "cmd:afficher", "string:\"x\""]);
  assert.deepEqual(classes('repeter 5 fois message "Bonjour"', script()), ["cmd:repeter", "num:5", "kw:fois", "cmd:message", "string:\"Bonjour\""]);
});

test("un mot ordinaire dans les arguments n'est pas pris pour une commande", () => {
  assert.deepEqual(classes("message hello afficher", script()), ["cmd:message"]);
});

test("mode .bk : mots-clés, types et valeurs", () => {
  assert.ok(classes("application \"X\"", bk).includes("kw:application"));
  assert.ok(classes("bouton ok \"OK\"", bk).includes("type:bouton"));
  assert.ok(classes("gras vrai", bk).includes("const:vrai"));
});

test("échappement HTML et lignes vides", () => {
  assert.equal(escapeHtml("a<b>&"), "a&lt;b&gt;&amp;");
  const html = highlightCode("message \"<b>\"\n\nx", script(), [{ line: 3, message: "boom" }]);
  assert.match(html, /&lt;b&gt;/);
  assert.equal((html.match(/hl-line/g) || []).length, 3);
  assert.match(html, /hl-error">x/);
  assert.match(html, /hl-line">\u200b<\/span>/);
});

test("indentation automatique et commentaire", () => {
  assert.equal(opensBlock("quand clic", "script"), true);
  assert.equal(opensBlock("  message \"x\"", "script"), false);
  assert.equal(opensBlock("interface Accueil", "bk"), true);
  assert.equal(opensBlock("  bouton ok \"OK\"", "bk"), true);
  assert.equal(opensBlock("    quand on clique : afficher \"x\"", "bk"), false);
  assert.deepEqual(toggleComment(["  a", "", "    b"]), ["  # a", "", "  #   b"]);
  assert.deepEqual(toggleComment(["  # a", "  # b"]), ["  a", "  b"]);
});

test("POO : mots-clés, noms de classes et de méthodes colorés seulement sur une ligne de déclaration", () => {
  assert.deepEqual(classes("abstraite classe Compte", script()), ["kw:abstraite", "kw:classe", "type:Compte"]);
  assert.deepEqual(classes("classe Epargne herite Compte implemente Imprimable", script()), ["kw:classe", "type:Epargne", "kw:herite", "type:Compte", "kw:implemente", "type:Imprimable"]);
  assert.deepEqual(classes("interface Imprimable", script()), ["kw:interface", "type:Imprimable"]);
  assert.deepEqual(classes("  prive champ code \"0\"", script()), ["kw:prive", "kw:champ", "string:\"0\""]);
  assert.deepEqual(classes("  methode deposer montant", script()), ["kw:methode", "fn:deposer"]);
  assert.deepEqual(classes("  propriete age", script()), ["kw:propriete", "fn:age"]);
  // hors déclaration, « classe » ou « static » ne sont pas des mots-clés
  assert.deepEqual(classes('message "classe"', script()), ["cmd:message", "string:\"classe\""]);
});

test("Python intégré : mots-clés, fonctions natives, chaînes, nombres et commentaires", () => {
  assert.deepEqual(classes("import pandas as pd", script()), ["kw:import", "kw:as"]);
  assert.deepEqual(classes("total = sum([1, 2, 3])", script()), ["op:=", "fn:sum", "num:1", "num:2", "num:3"]);
  assert.deepEqual(classes("def calculer(valeur):", script()), ["kw:def"]);
  assert.deepEqual(classes("print('résultat', total) # terminé", script()), ["fn:print", "string:'résultat'", "comment:# terminé"]);
});
