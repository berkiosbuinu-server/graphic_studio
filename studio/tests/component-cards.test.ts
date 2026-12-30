import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runComponentScriptSource, type BuiltWidget, type ScriptHost } from "../src/model/component-script.ts";
import { cardPosition, freezeToken, handlerSource, parseCardsHeader, parseOptions, serializeToken } from "../src/model/component-builder.ts";

/** Hôte factice : variables « $x », composants créés par code dans `spawned`, un composant du projet « titre ». */
function makeHost(initial: Record<string, string> = {}, extra: Partial<ScriptHost> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const spawned = new Map<string, BuiltWidget>();
  const messages: string[] = [];
  const log: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref) || spawned.has(ref) || ref === "titre",
    get: (ref) => values.get(ref) ?? spawned.get(ref)?.text ?? "",
    set: (ref, v) => { const w = spawned.get(ref); if (w) w.text = v; else values.set(ref, v); },
    visibility: () => {},
    notify: (message) => { messages.push(message); },
    open: () => {},
    spawn: (w) => { if (w.name === "titre") throw new Error("Un composant « titre » existe déjà dans le projet."); spawned.set(w.name, w); },
    despawn: ({ group, name }) => { let n = 0; for (const [k, w] of [...spawned]) if ((group !== undefined && w.dynamicGroup === group) || (name !== undefined && k === name)) { spawned.delete(k); n++; } return n; },
    spawnCommit: () => { log.push("commit"); },
    ...extra,
  };
  return { host, values, spawned, messages, log };
}
function run(code: string, initial: Record<string, string> = {}, extra: Partial<ScriptHost> = {}, interfaceSource?: string) {
  const ctx = makeHost(initial, extra);
  const result = runComponentScriptSource(`quand clic\n${code.split("\n").map((l) => `  ${l}`).join("\n")}`, "click", ctx.host, interfaceSource);
  return { ...ctx, result };
}

// ───────────────────────── analyse ─────────────────────────
test("le corps indenté d'une boucle de cartes est rattaché à son en-tête", () => {
  const parsed = parseComponentScript('quand clic\n  cartes "usr" pour "$i" de 1 a 3 colonnes 2\n    panneau "fond" 0 0 100 50\n    label "nom" 5 5 90 20 "N{$i}"\n  message "fin"');
  assert.deepEqual(parsed.diagnostics, []);
  const list = parsed.handlers.click!;
  assert.equal(list.length, 2, "cartes + message");
  assert.equal(list[0].command, "cards");
  assert.equal(list[0].body!.length, 2);
  assert.equal(list[1].command, "message", "la ligne moins indentée sort du bloc");
});

test("une boucle de cartes dans une fonction : le bloc se ferme au retour de l'indentation", () => {
  const parsed = parseComponentScript('fonction afficher_liste\n  cartes "g" pour "$i" de 1 a 2\n    panneau "p" 0 0 10 10\n  message "après"\n\nquand clic\n  afficher_liste');
  assert.deepEqual(parsed.diagnostics, []);
  const fn = parsed.functions.byName.get("afficher_liste")!;
  assert.equal(fn.statements.length, 2);
  assert.equal(fn.statements[0].body!.length, 1);
  assert.equal(fn.statements[0].body![0].functions, parsed.functions, "les instructions du corps sont liées à la table des fonctions");
});

test("diagnostics : corps vide, boucle imbriquée, en-tête invalide, cartes après « si … alors »", () => {
  assert.match(parseComponentScript('quand clic\n  cartes "g" pour "$i" de 1 a 3').diagnostics[0].message, /vide/);
  assert.match(parseComponentScript('quand clic\n  cartes "g" pour "$i" de 1 a 3\n    cartes "h" pour "$j" de 1 a 2\n      panneau "p" 0 0 1 1').diagnostics[0].message, /autre boucle/);
  assert.match(parseComponentScript('quand clic\n  cartes "g" "$i" de 1 a 3\n    panneau "p" 0 0 1 1').diagnostics[0].message, /Syntaxe/);
  assert.match(parseComponentScript('quand clic\n  cartes "g" pour "i" de 1 a 3\n    panneau "p" 0 0 1 1').diagnostics[0].message, /commencer par \$/);
  assert.match(parseComponentScript('quand clic\n  cartes "g" pour "$i" de 1 a 3 colonnes\n    panneau "p" 0 0 1 1').diagnostics[0].message, /attend une valeur/);
  assert.match(parseComponentScript('quand clic\n  cartes "g" pour "$i" de 1 a 3 couleur 2\n    panneau "p" 0 0 1 1').diagnostics[0].message, /Option inconnue/);
  assert.ok(parseComponentScript('quand clic\n  si "$a" = 1 alors cartes "g" pour "$i" de 1 a 3').diagnostics.length > 0);
});

test("une fonction appelée dans le corps d'une carte doit exister (vérifié à l'analyse)", () => {
  const parsed = parseComponentScript('quand clic\n  cartes "g" pour "$i" de 1 a 2\n    inconnue "$i"\n    panneau "p" 0 0 1 1');
  assert.match(parsed.diagnostics[0]?.message ?? "", /inconnue/i);
});

test("parseCardsHeader : bornes (de/a) et liste (dans) avec indice", () => {
  const range = parseCardsHeader(["g", "pour", "$i", "de", "1", "a", "$total", "colonnes", "4"], [true, false, true, false, false, false, true, false, false]);
  assert.ok(typeof range !== "string" && range.mode === "range" && range.options.get("columns") === 8);
  const list = parseCardsHeader(["g", "pour", "$nom", "dans", "$noms", "indice", "$i"], [true, false, true, false, true, false, true]);
  assert.ok(typeof list !== "string" && list.mode === "list" && list.options.get("index") === 6);
  assert.match(parseCardsHeader(["g", "pour", "$i", "de", "1", "a", "3", "indice", "$k"], Array(9).fill(false)) as string, /indice/);
});

// ───────────────────────── exécution ─────────────────────────
test("cartes : un jeu de composants par carte, nommés groupe_numéro_nom, rangés en grille", () => {
  const { spawned, result, log } = run([
    'cartes "usr" pour "$i" de 1 a 5 colonnes 2 largeur 100 hauteur 60 espace 10 x 40 y 200',
    '  panneau "fond" 0 0 100 60',
    '  label "nom" 8 6 84 20 "Carte {$i}" taille 16 gras',
  ].join("\n"));
  assert.equal(result.ok, true, result.error);
  assert.equal(spawned.size, 10);
  const f = (n: string) => spawned.get(n)!;
  assert.deepEqual([f("usr_1_fond").x, f("usr_1_fond").y], [40, 200]);
  assert.deepEqual([f("usr_2_fond").x, f("usr_2_fond").y], [150, 200], "2e colonne : 40 + 100 + 10");
  assert.deepEqual([f("usr_3_fond").x, f("usr_3_fond").y], [40, 270], "2e rangée : 200 + 60 + 10");
  assert.deepEqual([f("usr_5_nom").x, f("usr_5_nom").y], [48, 346], "coordonnées relatives à la carte");
  assert.equal(f("usr_4_nom").text, "Carte 4");
  assert.equal(f("usr_1_nom").style.fontSize, 16);
  assert.equal(f("usr_1_nom").style.fontWeight, "bold");
  assert.equal(f("usr_1_fond").dynamicGroup, "usr");
  assert.equal(f("usr_1_fond").type, "panel");
  assert.deepEqual(log, ["commit"], "un seul redessin pour toute la boucle");
});

test("cartes : relancer la boucle remplace les cartes (aucun reste quand la liste rétrécit)", () => {
  const { spawned, host, values } = run('cartes "g" pour "$i" de 1 a 4\n  panneau "p" 0 0 10 10');
  assert.equal(spawned.size, 4);
  const again = runComponentScriptSource('quand clic\n  cartes "g" pour "$i" de 1 a 2\n    panneau "p" 0 0 10 10', "click", host);
  assert.equal(again.ok, true, again.error);
  assert.deepEqual([...spawned.keys()], ["g_1_p", "g_2_p"]);
  void values;
  const empty = runComponentScriptSource('quand clic\n  cartes "g" pour "$i" de 1 a 0\n    panneau "p" 0 0 10 10', "click", host);
  assert.equal(empty.ok, true, empty.error);
  assert.equal(spawned.size, 0, "0 carte : le groupe est vidé");
});

test("cartes : le corps lit des listes, calcule et choisit (toutes les commandes restent utilisables)", () => {
  const { spawned, result } = run([
    'liste-taille "$noms" "$total"',
    'cartes "u" pour "$i" de 1 a "$total" colonnes 3',
    '  liste-element "$noms" "$i" "$nom"',
    '  liste-element "$statuts" "$i" "$s"',
    '  choisir "$fond" "$s" = "Actif" "#e3f6ee" "#fff1d6"',
    '  label "nom" 0 0 100 20 "{$nom}" fond "$fond"',
  ].join("\n"), { "$noms": "Awa, Moussa, Léa", "$statuts": "Actif, Inactif, Actif" });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual([...spawned.values()].map((w) => [w.text, w.style.background]), [["Awa", "#e3f6ee"], ["Moussa", "#fff1d6"], ["Léa", "#e3f6ee"]]);
});

test("cartes : mode liste « pour $nom dans $liste indice $i » (nom de carte = position)", () => {
  const { spawned, result } = run('cartes "p" pour "$nom" dans "$noms" indice "$i"\n  label "n" 0 0 90 20 "{$i}. {$nom}"', { "$noms": "Awa, Moussa" });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual([...spawned.entries()].map(([k, w]) => [k, w.text]), [["p_1_n", "1. Awa"], ["p_2_n", "2. Moussa"]]);
});

test("bouton : « clic commande » devient le code du composant, {$i} est figé à la création", () => {
  const { spawned, result } = run([
    'cartes "u" pour "$i" de 1 a 2',
    '  bouton "sup" 0 0 80 30 "Supprimer" fond "#d92d20" couleur "#ffffff" clic u_supprimer "{$i}"',
    '  bouton "stat" 0 40 80 30 "Statut" clic u_statut $i',
    '  bouton "garde" 0 80 80 30 "Garde" clic incrementer "$compteur" 1',
  ].join("\n"));
  assert.equal(result.ok, false, "u_supprimer n'est pas une fonction connue de ce test");
  void spawned;
  const ok = run([
    'cartes "u" pour "$i" de 1 a 2',
    '  bouton "sup" 0 0 80 30 "Supprimer" fond "#d92d20" couleur "#ffffff" clic message "Supprimer {$i} ?"',
    '  bouton "stat" 0 40 80 30 "Statut" clic message $i',
    '  bouton "garde" 0 80 80 30 "Garde" clic incrementer "$compteur" 1',
  ].join("\n"));
  assert.equal(ok.result.ok, true, ok.result.error);
  assert.equal(ok.spawned.get("u_2_sup")!.script!.source, 'quand clic\n  message "Supprimer 2 ?"');
  assert.equal(ok.spawned.get("u_1_stat")!.script!.source, 'quand clic\n  message "1"', "$i seul est figé aussi");
  assert.equal(ok.spawned.get("u_1_garde")!.script!.source, 'quand clic\n  incrementer "$compteur" 1', "une variable ordinaire reste évaluée au clic");
  assert.equal(ok.spawned.get("u_2_sup")!.style.background, "#d92d20");
  assert.equal(ok.spawned.get("u_2_sup")!.script!.target, "u_2_sup");
  // Le code généré est un script valide, relu par l'interpréteur ordinaire.
  assert.deepEqual(parseComponentScript(ok.spawned.get("u_2_sup")!.script!.source).diagnostics, []);
});

test("le gestionnaire généré appelle une fonction de l'interface avec la valeur figée", () => {
  const iface = 'fonction u_editer idx\n  set "$edite" "{$idx}"';
  const { spawned, result, host, values } = run('cartes "u" pour "$i" de 1 a 3\n  bouton "mod" 0 0 80 30 "Modifier" clic u_editer "{$i}"', {}, {}, iface);
  assert.equal(result.ok, true, result.error);
  const click = runComponentScriptSource(spawned.get("u_3_mod")!.script!.source, "click", host, iface);
  assert.equal(click.ok, true, click.error);
  assert.equal(values.get("$edite"), "3");
});

test("composants hors boucle : coordonnées absolues, remplacement par le même nom, suppression", () => {
  const { spawned, host, result } = run('panneau "bandeau" 10 20 300 40 fond "#123456" rayon 4\nlabel "msg" 20 28 200 24 "Salut" couleur "red" alignement centre\nchamp "saisie" 20 60 200 30 "Nom…" bord "#999"\nliste-deroulante "role" 20 100 200 30 options "A, B, C"');
  assert.equal(result.ok, true, result.error);
  assert.deepEqual([spawned.get("bandeau")!.x, spawned.get("bandeau")!.y], [10, 20]);
  assert.equal(spawned.get("msg")!.style.align, "center");
  assert.equal(spawned.get("saisie")!.type, "input");
  assert.equal(spawned.get("saisie")!.style.borderWidth, 1);
  assert.deepEqual(spawned.get("role")!.options, ["A", "B", "C"]);
  const again = runComponentScriptSource('quand clic\n  label "msg" 0 0 50 20 "Nouveau"\n  composant-supprimer "bandeau"', "click", host);
  assert.equal(again.ok, true, again.error);
  assert.equal(spawned.get("msg")!.text, "Nouveau");
  assert.equal(spawned.has("bandeau"), false);
});

test("composant générique : type par nom français ou anglais, type inconnu refusé", () => {
  const { spawned, result } = run('composant "bouton" "b" 0 0 80 30 "OK"\ncomposant "slider" "s" 0 40 80 30');
  assert.equal(result.ok, true, result.error);
  assert.equal(spawned.get("b")!.type, "button");
  assert.equal(spawned.get("s")!.type, "slider");
  const bad = run('composant "table" "t" 0 0 80 30');
  assert.equal(bad.result.ok, false);
  assert.match(bad.messages[0], /Type de composant inconnu/);
});

test("erreurs claires : couleur, taille, nom, option, commande de clic, composant du projet, trop de cartes", () => {
  const msg = (code: string) => { const r = run(code); assert.equal(r.result.ok, false, code); return r.messages[0]; };
  assert.match(msg('panneau "p" 0 0 10 10 fond "pas une couleur"'), /couleur invalide/);
  assert.match(msg('panneau "p" 0 0 0 10'), /largeur/);
  assert.match(msg('panneau "mauvais nom" 0 0 10 10'), /Nom de composant invalide/);
  assert.match(msg('panneau "p" 0 0 10 10 brillance 3'), /Option inconnue/);
  assert.match(msg('bouton "b" 0 0 10 10 "x" clic detruire "1"'), /Commande inconnue/);
  assert.match(msg('bouton "b" 0 0 10 10 "x" clic'), /commande à exécuter/);
  assert.match(msg('panneau "titre" 0 0 10 10'), /existe déjà/);
  assert.match(msg('cartes "g" pour "$i" de 1 a 9999\n  panneau "p" 0 0 1 1'), /Trop de cartes/);
  assert.match(msg('composant-supprimer "inconnu"'), /Aucun composant créé par code/);
  const noHost = runComponentScriptSource('quand clic\n  panneau "p" 0 0 10 10', "click", { has: () => false, get: () => "", set: () => {}, visibility: () => {}, notify: (m) => { noHostMessages.push(m); }, open: () => {} });
  assert.equal(noHost.ok, false);
  assert.match(noHostMessages[0], /pas prise en charge/);
});
const noHostMessages: string[] = [];

test("une erreur dans le corps d'une carte arrête la boucle, signale la ligne et redessine quand même", () => {
  const { result, messages, log, spawned } = run('cartes "g" pour "$i" de 1 a 3\n  panneau "p" 0 0 10 10\n  panneau "q" 0 0 10 10 fond "zzz zzz"');
  assert.equal(result.ok, false);
  assert.equal(messages.length, 1, "erreur notifiée une seule fois");
  assert.match(messages[0], /ligne 4/);
  assert.deepEqual(log, ["commit"]);
  assert.equal(spawned.size, 1, "la 1re carte est partie avant l'erreur");
});

test("le corps peut attendre (commande asynchrone) : les cartes se créent dans l'ordre", async () => {
  const { host, spawned, log } = makeHost();
  const result = runComponentScriptSource('quand clic\n  cartes "g" pour "$i" de 1 a 3\n    attendre 1 ms\n    panneau "p" 0 0 10 10', "click", host);
  assert.equal(result.ok, true);
  assert.ok((result as { pending?: Promise<unknown> }).pending, "exécution asynchrone");
  assert.equal(spawned.size, 0);
  await (result as { pending: Promise<{ ok: boolean }> }).pending;
  assert.deepEqual([...spawned.keys()], ["g_1_p", "g_2_p", "g_3_p"]);
  assert.deepEqual(log, ["commit"]);
});

test("cartes-supprimer vide un groupe sans toucher aux autres", () => {
  const { spawned, result } = run('cartes "a" pour "$i" de 1 a 2\n  panneau "p" 0 0 10 10\ncartes "b" pour "$i" de 1 a 2\n  panneau "p" 0 0 10 10\ncartes-supprimer "a"');
  assert.equal(result.ok, true, result.error);
  assert.deepEqual([...spawned.keys()], ["b_1_p", "b_2_p"]);
});

test("quitter dans le corps ne termine que la carte en cours : les cartes suivantes sont créées", () => {
  const { spawned, result } = run('cartes "g" pour "$i" de 1 a 3\n  panneau "p" 0 0 10 10\n  quitter\n  panneau "q" 0 0 10 10\nmessage "suite"');
  assert.equal(result.ok, true, result.error);
  assert.deepEqual([...spawned.keys()], ["g_1_p", "g_2_p", "g_3_p"], "« quitter » saute la fin du corps, pas les cartes suivantes");
});

// ───────────────────────── briques ─────────────────────────
test("cardPosition : grille de colonnes avec espacements séparés", () => {
  const g = { x: 10, y: 20, width: 100, height: 50, columns: 3, gapX: 5, gapY: 7 };
  assert.deepEqual(cardPosition(0, g), { x: 10, y: 20 });
  assert.deepEqual(cardPosition(2, g), { x: 220, y: 20 });
  assert.deepEqual(cardPosition(3, g), { x: 10, y: 77 });
});

test("serializeToken / handlerSource : le code généré se relit à l'identique (guillemets, \\, retours à la ligne)", () => {
  const tricky = 'Dit "oui" \\ non\nligne 2';
  const source = handlerSource("click", [{ text: "message", quoted: false }, { text: tricky, quoted: true }]);
  const parsed = parseComponentScript(source);
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.handlers.click![0].args[0], tricky);
  assert.equal(serializeToken("a b", false), "a b");
  assert.deepEqual(freezeToken("{$i}-{$autre}", true, (v) => (v === "$i" ? "7" : null), new Set(["$i"])), { text: "7-{$autre}", quoted: true });
  assert.deepEqual(freezeToken("$i", false, () => "7", new Set(["$i"])), { text: "7", quoted: true });
  assert.deepEqual(freezeToken("$i", true, () => "7", new Set(["$i"])), { text: "$i", quoted: true }, "un mot entre guillemets reste une référence évaluée au clic");
});

test("parseOptions : mots-clés français et anglais, drapeau « gras », événement terminal", () => {
  const args = ["fond", "#fff", "bold", "radius", "8", "clic", "msg", "x"];
  const parsed = parseOptions(args, args.map(() => false), 0);
  assert.ok(typeof parsed !== "string");
  const p = parsed as Exclude<typeof parsed, string>;
  assert.equal(p.values.get("background"), 1);
  assert.equal(p.values.get("bold"), 2);
  assert.equal(p.values.get("radius"), 4);
  assert.deepEqual(p.event, { kind: "click", at: 6 });
  assert.match(parseOptions(["fond", "#fff", "fond", "#000"], [false, false, false, false], 0) as string, /deux fois/);
});
