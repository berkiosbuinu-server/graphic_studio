import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, SCRIPT_COMMAND_ALIASES, parseComponentScript, resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { createWorkbookHost } from "../../excel_engine/src/excel-script-host.mjs";
import { convertUnits, formatDateTokens, parseDateParts, parseNumber } from "../src/model/component-script-commands.ts";

/** Hôte factice : toutes les cibles sont des variables « $nom » ou des clés fournies. */
function makeHost(initial: Record<string, string> = {}, extra: Partial<ScriptHost> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const messages: { message: string; kind?: string }[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (message, kind) => { messages.push({ message, kind }); },
    open: () => {},
    ...extra,
  };
  return { host, values, messages };
}
function run(lines: string | string[], initial: Record<string, string> = {}, extra: Partial<ScriptHost> = {}) {
  const { host, values, messages } = makeHost(initial, extra);
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values, messages };
}
const out = (name: string, r: ReturnType<typeof run>) => r.values.get(name);

// ───────────────────────── catalogue ─────────────────────────
test("le catalogue contient exactement 849 commandes, sans doublon ni collision", () => {
  assert.equal(EXTRA_COMMANDS.length, 849);
  const ids = new Set(EXTRA_COMMANDS.map((c) => c.id));
  assert.equal(ids.size, 849, "identifiants uniques");
  const seen = new Map<string, string>();
  for (const cmd of EXTRA_COMMANDS) {
    assert.ok(cmd.names.length >= 2, `${cmd.id} : alias français et anglais attendus`);
    assert.ok(cmd.usage && cmd.summary && cmd.category, `${cmd.id} : usage, résumé et catégorie`);
    assert.ok(cmd.names.includes(cmd.usage.split(/\s+/)[0]), `${cmd.id} : la syntaxe commence par un de ses noms (${cmd.usage})`);
    for (const name of cmd.names) {
      assert.equal(name, name.toLocaleLowerCase(), `${name} en minuscules`);
      assert.ok(!seen.has(name), `alias « ${name} » déjà utilisé par ${seen.get(name)}`);
      seen.set(name, cmd.id);
      assert.ok(!Object.hasOwn(SCRIPT_COMMAND_ALIASES, name), `alias « ${name} » en collision avec une commande historique`);
      assert.equal(resolveScriptCommand(name), cmd.id);
    }
  }
  assert.deepEqual([...new Set(EXTRA_COMMANDS.map((c) => c.category))].sort(), ["API REST", "Agriculture & environnement", "Appareil natif", "Audio", "Base de données SQL", "Canevas de jeu", "Chemins", "Classeur Excel", "Commerce & logistique", "Composants par code", "Conversion", "Couleurs", "Dates", "Documents & publication", "Encodage", "Entrées / Sorties", "Fichiers sur disque", "Finance & comptabilité", "Génération aléatoire", "Géographie & cartographie", "Interface", "Interface avancée", "Listes", "Logique", "Matrices & vecteurs", "Nombres", "Réseau & API", "Santé & laboratoire", "Sciences & statistiques", "Système", "Sécurité & identité", "Sélecteur de date", "Tableau de données", "Tableaux numériques", "Texte", "Validation", "Éducation & pédagogie"]);
});

test("le parseur accepte chacune des 849 commandes (FR et EN) et refuse les noms inconnus", () => {
  const SYNTAX: Record<string, string> = { unless: '"$a" = "x" alors copier "1" "$b"', repeat: '2 increment "$b"', cards: '"g" pour "$i" de 1 a 3\n    panneau "p" 0 0 10 10' }; // commandes de contrôle : syntaxe imposée
  for (const cmd of EXTRA_COMMANDS) for (const name of cmd.names) {
    if (cmd.id === "end-transaction") continue; // marqueur de fin : vérifié avec « transaction » juste en dessous
    const parsed = parseComponentScript(cmd.id === "transaction" ? `quand clic\n  ${name}\n  fin-transaction` : `quand clic\n  ${name} ${SYNTAX[cmd.id] ?? '"$a" "$b"'}`);
    assert.equal(parsed.diagnostics.length, 0, `${name} : ${parsed.diagnostics[0]?.message}`);
    assert.equal(parsed.handlers.click?.[0].command, cmd.id);
  }
  assert.match(parseComponentScript('quand clic\n  detruire "$a"').diagnostics[0].message, /Commande inconnue/);
  assert.match(parseComponentScript('quand clic\n  constructor "$a"').diagnostics[0].message, /Commande inconnue/);
  assert.equal(resolveScriptCommand("toString"), undefined);
});

// ───────────────────────── tables de cas ─────────────────────────
type Row = [title: string, script: string | string[], init: Record<string, string>, expect: Record<string, string>];
const ROWS: Row[] = [
  // Texte
  ["majuscules", 'majuscules "$a"', { $a: "été" }, { $a: "ÉTÉ" }],
  ["minuscules", 'minuscules "$a"', { $a: "ABC Dé" }, { $a: "abc dé" }],
  ["capitaliser", 'capitaliser "$a"', { $a: "jean-pierre o'neil dUPONT" }, { $a: "Jean-Pierre O'Neil Dupont" }],
  ["nettoyer", 'nettoyer "$a"', { $a: "  a   b  " }, { $a: "a b" }],
  ["longueur", 'longueur "$a" "$n"', { $a: "héllo" }, { $n: "5" }],
  ["remplacer", 'remplacer "$a" "a" "o"', { $a: "banane" }, { $a: "bonone" }],
  ["concatener avec interpolation", 'concatener "$r" "A" "-" "{$x}!"', { $x: "B" }, { $r: "A-B!" }],
  ["sous-texte avec longueur", 'sous-texte "$a" 2 3 "$r"', { $a: "abcdef" }, { $r: "bcd" }],
  ["sous-texte jusqu'à la fin", 'sous-texte "$a" 4 "$r"', { $a: "abcdef" }, { $r: "def" }],
  ["tronquer", 'tronquer "$a" 5', { $a: "Bonjour tout" }, { $a: "Bonjo…" }],
  ["tronquer (assez court)", 'tronquer "$a" 50', { $a: "court" }, { $a: "court" }],
  ["remplir-gauche", 'remplir-gauche "$a" 3', { $a: "7" }, { $a: "007" }],
  ["remplir-gauche personnalisé", 'remplir-gauche "$a" 5 "*"', { $a: "ab" }, { $a: "***ab" }],
  ["inverser", 'inverser "$a"', { $a: "abc" }, { $a: "cba" }],
  ["contient", 'contient "$a" "LO" "$r"', { $a: "Hello" }, { $r: "true" }],
  ["contient (absent)", 'contient "$a" "xyz" "$r"', { $a: "Hello" }, { $r: "false" }],
  ["commence-par", 'commence-par "$a" "he" "$r"', { $a: "Hello" }, { $r: "true" }],
  ["finit-par", 'finit-par "$a" "LO" "$r"', { $a: "Hello" }, { $r: "true" }],
  ["position-de", 'position-de "$a" "l" "$r"', { $a: "Hello" }, { $r: "3" }],
  ["position-de (absent)", 'position-de "$a" "z" "$r"', { $a: "Hello" }, { $r: "0" }],
  ["partie", 'partie "$a" ";" 2 "$r"', { $a: "x; y ;z" }, { $r: "y" }],
  ["compter-texte", 'compter-texte "$a" "a" "$r"', { $a: "banane" }, { $r: "2" }],
  // Nombres
  ["arrondir 2 décimales", 'arrondir "$a" 2', { $a: "3,14159" }, { $a: "3.14" }],
  ["arrondir 1.005", 'arrondir "$a" 2', { $a: "1.005" }, { $a: "1.01" }],
  ["arrondir entier", 'arrondir "$a"', { $a: "2.5" }, { $a: "3" }],
  ["plancher", 'plancher "$a"', { $a: "2.9" }, { $a: "2" }],
  ["plafond", 'plafond "$a"', { $a: "2.1" }, { $a: "3" }],
  ["absolu", 'absolu "$a"', { $a: "-4,5" }, { $a: "4.5" }],
  ["racine", 'racine "$a"', { $a: "81" }, { $a: "9" }],
  ["puissance", 'puissance "$a" 3', { $a: "2" }, { $a: "8" }],
  ["modulo", 'modulo "$a" 3', { $a: "10" }, { $a: "1" }],
  ["minimum", 'minimum "$r" "4" 2 9', {}, { $r: "2" }],
  ["maximum", 'maximum "$r" 4 2 9', {}, { $r: "9" }],
  ["somme", 'somme "$r" 1 2,5 3', {}, { $r: "6.5" }],
  ["moyenne", 'moyenne "$r" 2 4 9', {}, { $r: "5" }],
  ["produit", 'produit "$r" 2 3 4', {}, { $r: "24" }],
  ["pourcentage", 'pourcentage "$r" 25 200', {}, { $r: "12.5" }],
  ["pourcentage 1 décimale", 'pourcentage "$r" 1 3 1', {}, { $r: "33.3" }],
  ["pourcent-de", 'pourcent-de "$r" 200 18', {}, { $r: "36" }],
  ["borner (haut)", 'borner "$a" 0 100', { $a: "150" }, { $a: "100" }],
  ["borner (bas)", 'borner "$a" 0 100', { $a: "-5" }, { $a: "0" }],
  ["aleatoire borné", 'aleatoire "$r" 5 5', {}, { $r: "5" }],
  ["separer-milliers", 'separer-milliers "$a"', { $a: "1234567,89" }, { $a: "1 234 567,89" }],
  ["separer-milliers séparateur", 'separer-milliers "$a" "."', { $a: "1234567" }, { $a: "1.234.567" }],
  ["entier", 'entier "$a"', { $a: "-3.9" }, { $a: "-3" }],
  ["pgcd", 'pgcd "$r" 12 18', {}, { $r: "6" }],
  ["factorielle", 'factorielle "$a"', { $a: "5" }, { $a: "120" }],
  ["formater-nombre", 'formater-nombre "$a" 2', { $a: "12.5" }, { $a: "12,50" }],
  // Logique
  ["copier", 'copier "$a" "$b"', { $a: "x" }, { $b: "x" }],
  ["echanger", 'echanger "$a" "$b"', { $a: "1", $b: "2" }, { $a: "2", $b: "1" }],
  ["par-defaut (vide)", 'par-defaut "$a" "N/A"', { $a: "  " }, { $a: "N/A" }],
  ["par-defaut (rempli)", 'par-defaut "$a" "N/A"', { $a: "ok" }, { $a: "ok" }],
  ["est-vide", 'est-vide "$a" "$r"', { $a: "" }, { $r: "true" }],
  ["est-nombre", 'est-nombre "$a" "$r"', { $a: "1 234,5" }, { $r: "true" }],
  ["est-nombre (texte)", 'est-nombre "$a" "$r"', { $a: "abc" }, { $r: "false" }],
  ["choisir (vrai)", 'choisir "$r" "$a" > 10 "grand" "petit"', { $a: "15" }, { $r: "grand" }],
  ["choisir (faux)", 'choisir "$r" "$a" > 10 "grand" "petit"', { $a: "5" }, { $r: "petit" }],
  ["repeter", 'repeter 3 increment "$c"', {}, { $c: "3" }],
  ["repeter … fois", 'repeter 3 fois ajouter "$a" "x"', { $a: "" }, { $a: "xxx" }],
  ["si avec commande ajoutée", 'si "$a" = "x" alors majuscules "$b"', { $a: "x", $b: "oui" }, { $b: "OUI" }],
  ["sauf-si (condition fausse → exécute)", 'sauf-si "$a" = "ok" alors copier "non" "$r"', { $a: "x" }, { $r: "non" }],
  ["sauf-si (condition vraie → ignore)", 'sauf-si "$a" = "ok" alors copier "non" "$r"', { $a: "ok", $r: "?" }, { $r: "?" }],
  ["verifier (ok)", ['verifier "$a" > 0 "Quantité invalide"', 'copier "suite" "$r"'], { $a: "1" }, { $r: "suite" }],
  // Dates
  ["ajouter-jours", 'ajouter-jours "$d" 30', { $d: "2024-01-31" }, { $d: "2024-03-01" }],
  ["ajouter-jours négatif", 'ajouter-jours "$d" -31', { $d: "2024-01-31" }, { $d: "2023-12-31" }],
  ["ajouter-mois (fin de mois)", 'ajouter-mois "$d" 1', { $d: "2024-01-31" }, { $d: "2024-02-29" }],
  ["ajouter-mois (année bissextile)", 'ajouter-mois "$d" 12', { $d: "2024-02-29" }, { $d: "2025-02-28" }],
  ["ajouter-mois négatif", 'ajouter-mois "$d" -2', { $d: "2024-01-15" }, { $d: "2023-11-15" }],
  ["ecart-jours", 'ecart-jours "2024-01-01" "2024-03-01" "$r"', {}, { $r: "60" }],
  ["ecart-jours négatif", 'ecart-jours "2024-03-01" "2024-01-01" "$r"', {}, { $r: "-60" }],
  ["ecart-jours JJ/MM/AAAA", 'ecart-jours "01/01/2024" "02/01/2024" "$r"', {}, { $r: "1" }],
  ["jour-semaine", 'jour-semaine "2024-03-01" "$r"', {}, { $r: "vendredi" }],
  ["jour-semaine en anglais", 'jour-semaine "2024-03-01" "$r" en', {}, { $r: "friday" }],
  ["formater-date", 'formater-date "$d" "JJ/MM/AAAA"', { $d: "2024-03-01" }, { $d: "01/03/2024" }],
  ["formater-date heure", 'formater-date "$d" "HH:mm"', { $d: "2024-03-01 14:05:09" }, { $d: "14:05" }],
  // Listes
  ["liste-ajouter", 'liste-ajouter "$l" "kiwi"', { $l: "pomme, poire" }, { $l: "pomme, poire, kiwi" }],
  ["liste-ajouter décimal à virgule", 'liste-ajouter "$l" "49,5"', { $l: "10" }, { $l: "10, 49.5" }],
  ["liste-ajouter virgule dans un texte", 'liste-ajouter "$l" "a,b"', { $l: "" }, { $l: "a b" }],
  ["liste-retirer décimal à virgule", 'liste-retirer "$l" "49,5"', { $l: "10, 49.5" }, { $l: "10" }],
  ["liste-contient décimal à virgule", 'liste-contient "$l" "49,5" "$r"', { $l: "10, 49.5" }, { $r: "true" }],
  ["liste-ajouter (liste vide)", 'liste-ajouter "$l" "kiwi"', { $l: "" }, { $l: "kiwi" }],
  ["liste-retirer", 'liste-retirer "$l" "POIRE"', { $l: "pomme, poire, kiwi" }, { $l: "pomme, kiwi" }],
  ["liste-taille", 'liste-taille "$l" "$r"', { $l: "a, b, c" }, { $r: "3" }],
  ["liste-element", 'liste-element "$l" 2 "$r"', { $l: "pomme, poire" }, { $r: "poire" }],
  ["liste-element dernier", 'liste-element "$l" -1 "$r"', { $l: "a, b, c" }, { $r: "c" }],
  ["liste-element absent", 'liste-element "$l" 9 "$r"', { $l: "a, b" }, { $r: "" }],
  ["liste-trier texte", 'liste-trier "$l"', { $l: "b, é, a, c" }, { $l: "a, b, c, é" }],
  ["liste-trier nombres", 'liste-trier "$l"', { $l: "10, 9, 100" }, { $l: "9, 10, 100" }],
  ["liste-trier décroissant", 'liste-trier "$l" decroissant', { $l: "10, 9, 100" }, { $l: "100, 10, 9" }],
  ["liste-unique", 'liste-unique "$l"', { $l: "a, A, b, a" }, { $l: "a, b" }],
  ["liste-inverser", 'liste-inverser "$l"', { $l: "a, b, c" }, { $l: "c, b, a" }],
  ["liste-joindre", 'liste-joindre "$l" " - " "$r"', { $l: "a, b, c" }, { $r: "a - b - c" }],
  ["liste-contient", 'liste-contient "$l" "B" "$r"', { $l: "a, b" }, { $r: "true" }],
  ["liste-somme", 'liste-somme "$l" "$r"', { $l: "1, 2, 3" }, { $r: "6" }],
  ["liste-max", 'liste-max "$l" "$r"', { $l: "4, 9, 2" }, { $r: "9" }],
  ["liste-min", 'liste-min "$l" "$r"', { $l: "4, 9, 2" }, { $r: "2" }],
  // Validation
  ["est-email", 'est-email "$a" "$r"', { $a: "ana@exemple.cd" }, { $r: "true" }],
  ["est-email (sans domaine)", 'est-email "$a" "$r"', { $a: "ana@exemple" }, { $r: "false" }],
  ["est-email (espace)", 'est-email "$a" "$r"', { $a: "a na@exemple.cd" }, { $r: "false" }],
  ["est-url", 'est-url "$a" "$r"', { $a: "https://exemple.org/p?q=1" }, { $r: "true" }],
  ["est-url (ftp)", 'est-url "$a" "$r"', { $a: "ftp://exemple.org" }, { $r: "false" }],
  ["est-url (sans protocole)", 'est-url "$a" "$r"', { $a: "exemple.org" }, { $r: "false" }],
  ["est-date", 'est-date "$a" "$r"', { $a: "2024-02-29" }, { $r: "true" }],
  ["est-date (inexistante)", 'est-date "$a" "$r"', { $a: "2023-02-29" }, { $r: "false" }],
  ["est-date JJ/MM/AAAA", 'est-date "$a" "$r"', { $a: "31/12/2024" }, { $r: "true" }],
  ["correspond", 'correspond "$a" "^[A-Z]{2}-[0-9]{3}$" "$r"', { $a: "AB-123" }, { $r: "true" }],
  ["correspond (non)", 'correspond "$a" "^[A-Z]{2}-[0-9]{3}$" "$r"', { $a: "ab-12" }, { $r: "false" }],
  ["est-entre", 'est-entre "$a" 1 10 "$r"', { $a: "5" }, { $r: "true" }],
  ["est-entre (hors)", 'est-entre "$a" 1 10 "$r"', { $a: "11" }, { $r: "false" }],
  ["est-entre (texte)", 'est-entre "$a" 1 10 "$r"', { $a: "abc" }, { $r: "false" }],
  ["obligatoire (ok)", 'obligatoire "$a" "$b"', { $a: "x", $b: "y" }, {}],
  // Encodage et conversion
  ["encoder-base64", 'encoder-base64 "$a"', { $a: "héllo €" }, { $a: Buffer.from("héllo €").toString("base64") }],
  ["decoder-base64", 'decoder-base64 "$a"', { $a: Buffer.from("héllo €").toString("base64") }, { $a: "héllo €" }],
  ["encoder-url", 'encoder-url "$a"', { $a: "a b&é" }, { $a: "a%20b%26%C3%A9" }],
  ["decoder-url", 'decoder-url "$a"', { $a: "a%20b%26%C3%A9" }, { $a: "a b&é" }],
  ["convertir km → m", 'convertir 1 "km" "m" "$r"', {}, { $r: "1000" }],
  ["convertir mi → km", 'convertir 1 "mi" "km" "$r"', {}, { $r: "1.609344" }],
  ["convertir °C → °F", 'convertir 100 "c" "f" "$r"', {}, { $r: "212" }],
  ["convertir °C → K", 'convertir 0 "°C" "k" "$r"', {}, { $r: "273.15" }],
  ["convertir Go → Mo", 'convertir 1 "go" "mo" "$r"', {}, { $r: "1000" }],
  ["convertir kg → lb", 'convertir 1 "kg" "lb" "$r"', {}, { $r: "2.20462262185" }],
  ["convertir h → min", 'convertir 1.5 "h" "min" "$r"', {}, { $r: "90" }],
  ["cocher", 'cocher "$c"', { $c: "false" }, { $c: "true" }],
  ["decocher", 'decocher "$c"', { $c: "true" }, { $c: "false" }],
  // Alias anglais
  ["EN uppercase", 'uppercase "$a"', { $a: "ab" }, { $a: "AB" }],
  ["EN replace", 'replace "$a" "a" "b"', { $a: "aaa" }, { $a: "bbb" }],
  ["EN sum", 'sum "$r" 1 2 3', {}, { $r: "6" }],
  ["EN round", 'round "$a" 1', { $a: "2.26" }, { $a: "2.3" }],
  ["EN listjoin", 'listjoin "$l" "|" "$r"', { $l: "a, b" }, { $r: "a|b" }],
  ["EN adddays", 'adddays "$d" 1', { $d: "2024-02-28" }, { $d: "2024-02-29" }],
  ["EN repeat", 'repeat 2 times increment "$c"', {}, { $c: "2" }],
  ["EN convert", 'convert 2 "km" "m" "$r"', {}, { $r: "2000" }],
];
for (const [title, script, init, expect] of ROWS) {
  test(`commande : ${title}`, () => {
    const r = run(script, init);
    assert.equal(r.result.ok, true, r.result.error);
    for (const [key, value] of Object.entries(expect)) assert.equal(out(key, r), value, `${key} après « ${script} »`);
  });
}

// ───────────────────────── erreurs ─────────────────────────
const ERRORS: [title: string, script: string | string[], init: Record<string, string>, pattern: RegExp][] = [
  ["racine négative", 'racine "$a"', { $a: "-1" }, /négatif/],
  ["modulo par zéro", 'modulo "$a" 0', { $a: "4" }, /Division par zéro/],
  ["pourcentage de zéro", 'pourcentage "$r" 5 0', {}, /Division par zéro/],
  ["nombre invalide", 'arrondir "$a"', { $a: "abc" }, /doit être un nombre/],
  ["factorielle trop grande", 'factorielle "$a"', { $a: "171" }, /0 à 170/],
  ["pgcd non entier", 'pgcd "$r" 1.5 2', {}, /deux entiers/],
  ["borner à l'envers", 'borner "$a" 10 0', { $a: "5" }, /dépasse/],
  ["devise inconnue", 'monnaie "$a" "XX1"', { $a: "5" }, /Devise ou langue inconnue/],
  ["séparateur de milliers sur du texte", 'separer-milliers "$a"', { $a: "abc" }, /nombre/],
  ["remplacer avec texte vide", 'remplacer "$a" "" "x"', { $a: "abc" }, /vide/],
  ["date invalide", 'ajouter-jours "$d" 1', { $d: "2023-02-30" }, /Date invalide/],
  ["écart avec date invalide", 'ecart-jours "n'+'importe" "2024-01-01" "$r"', {}, /Date invalide/],
  ["verifier échoue", ['verifier "$a" > 0 "Quantité invalide"', 'copier "suite" "$r"'], { $a: "-1" }, /ligne 2 — Quantité invalide/],
  ["obligatoire échoue", 'obligatoire "$a" "$b"', { $a: "x", $b: "  " }, /« \$b » est obligatoire/],
  ["repeter hors limites", 'repeter 0 increment "$c"', {}, /1 à 1000/],
  ["liste vide (max)", 'liste-max "$l" "$r"', { $l: "" }, /vide/],
  ["liste non numérique", 'liste-somme "$l" "$r"', { $l: "1, deux" }, /pas un nombre/],
  ["Base64 invalide", 'decoder-base64 "$a"', { $a: "%%%" }, /Base64 invalide/],
  ["URL encodée invalide", 'decoder-url "$a"', { $a: "%E0%A4%A" }, /invalide/],
  ["conversion incompatible", 'convertir 1 "kg" "m" "$r"', {}, /Conversion impossible/],
  ["motif trop complexe", 'correspond "$a" "(a+)+$" "$r"', { $a: "aaa" }, /trop complexe/],
  ["motif invalide", 'correspond "$a" "(" "$r"', { $a: "aaa" }, /invalide/],
  ["comparateur inconnu", 'verifier "$a" ~ 3', { $a: "1" }, /Comparateur inconnu/],
  ["attendre trop longtemps", "attendre 61 s", {}, /0 à 60 secondes/],
  ["nom de fichier invalide", 'telecharger "../secret.txt" "$a"', { $a: "x" }, /Nom de fichier invalide/],
  ["bip hors limites", "bip 10", {}, /Fréquence/],
  ["couleur invalide", 'couleur "$a" "rgb(1,2,3)"', { $a: "x" }, /Couleur invalide/],
  ["animation inconnue", 'animer "$a" tourbillon', { $a: "x" }, /Animation inconnue/],
  ["arguments manquants", 'remplacer "$a"', { $a: "x" }, /Syntaxe : remplacer/],
  ["cible introuvable", 'majuscules "Inconnu"', {}, /Composant introuvable/],
];
for (const [title, script, init, pattern] of ERRORS) {
  test(`erreur claire : ${title}`, () => {
    const r = run(script, init);
    assert.equal(r.result.ok, false);
    assert.match(r.result.error ?? "", pattern);
    assert.equal(r.messages.at(-1)?.kind, "error");
  });
}

test("repeter et sauf-si refusent une commande de contrôle imbriquée (au parseur)", () => {
  assert.match(parseComponentScript('quand clic\n  repeter 2 repeter 2 increment "$c"').diagnostics[0].message, /Syntaxe : repeter/);
  assert.match(parseComponentScript('quand clic\n  repeter 2 si "$a" = 1 alors increment "$c"').diagnostics[0].message, /Syntaxe : repeter/);
  assert.match(parseComponentScript('quand clic\n  sauf-si "$a" = 1 alors repeter 2 increment "$c"').diagnostics[0].message, /Syntaxe : sauf-si/);
  assert.match(parseComponentScript('quand clic\n  sauf-si "$a" = 1 alors inconnu "$c"').diagnostics[0].message, /Syntaxe : sauf-si/);
  assert.match(parseComponentScript('quand clic\n  si "$a" = 1 alors repeter 2 increment "$c"').diagnostics[0].message, /Syntaxe : si/);
});

// ───────────────────────── valeurs dépendantes de l'horloge ─────────────────────────
test("dates et heure du jour : formats et cohérence", () => {
  const r = run(['aujourdhui "$d"', 'maintenant "$n"', 'maintenant "$f" "JJ/MM/AAAA"', 'heure "$h"', 'horodatage "$t"']);
  assert.equal(r.result.ok, true, r.result.error);
  assert.match(out("$d", r)!, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(out("$n", r)!, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.match(out("$f", r)!, /^\d{2}\/\d{2}\/\d{4}$/);
  assert.match(out("$h", r)!, /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(Math.abs(Number(out("$t", r)) - Date.now() / 1000) < 5);
  const now = new Date();
  assert.equal(out("$d", r), `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
});
test("age : années complètes", () => {
  const now = new Date(); const y = now.getFullYear() - 20;
  const iso = (d: Date, year: number) => `${year}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  assert.equal(out("$r", run(`age "${iso(now, y)}" "$r"`)), "20");
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  assert.equal(out("$r", run(`age "${iso(tomorrow, tomorrow.getFullYear() - 20)}" "$r"`)), "19");
});
test("aleatoire reste dans l'intervalle, bornes inversées comprises", () => {
  for (let i = 0; i < 200; i++) {
    const n = Number(out("$r", run('aleatoire "$r" 6 1')));
    assert.ok(Number.isInteger(n) && n >= 1 && n <= 6);
  }
  const n = Number(out("$r", run('aleatoire "$r"'))); assert.ok(n >= 1 && n <= 100);
});
test("liste-melanger conserve les éléments", () => {
  const r = run('liste-melanger "$l"', { $l: "a, b, c, d, e, f" });
  assert.deepEqual(out("$l", r)!.split(", ").sort(), ["a", "b", "c", "d", "e", "f"]);
});
test("identifiant produit un UUID v4", () => {
  assert.match(out("$r", run('identifiant "$r"'))!, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
test("monnaie met un montant en forme (fr-FR)", () => {
  assert.match(out("$a", run('monnaie "$a" "EUR"', { $a: "1234.5" }))!, /^1[\u202f\u00a0 ]234,50[\u202f\u00a0 ]€$/);
  assert.match(out("$a", run('monnaie "$a" "USD" "en-US"', { $a: "1234.5" }))!, /^\$1,234\.50$/);
});

// ───────────────────────── commandes asynchrones et hôte ─────────────────────────
test("attendre suspend le script puis le reprend", async () => {
  const r = run(['attendre 20', 'copier "fait" "$r"']);
  assert.equal(r.result.ok, true);
  assert.equal(out("$r", r), undefined, "la commande suivante n'a pas encore tourné");
  await (r.result as { pending?: Promise<unknown> }).pending;
  assert.equal(out("$r", r), "fait");
});
test("repeter fonctionne avec une commande asynchrone", async () => {
  const r = run(['repeter 3 attendre 5 ms', 'copier "fini" "$r"']);
  await (r.result as { pending?: Promise<unknown> }).pending;
  assert.equal(out("$r", r), "fini");
});
test("empreinte calcule le SHA-256", async () => {
  const r = run('empreinte "abc" "$r"');
  await (r.result as { pending?: Promise<unknown> }).pending;
  assert.equal(out("$r", r), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("confirmer et demander passent par l'hôte", async () => {
  const asked: string[] = [];
  const extra: Partial<ScriptHost> = {
    confirm: async (q) => { asked.push(q); return true; },
    ask: async (q, d) => { asked.push(`${q}|${d}`); return "Ana"; },
  };
  const r = run(['confirmer "Supprimer {$x} ?" "$ok"', 'demander "Votre nom ?" "$nom" "Invité"'], { $x: "ce client" }, extra);
  await (r.result as { pending?: Promise<unknown> }).pending;
  assert.equal(out("$ok", r), "true"); assert.equal(out("$nom", r), "Ana");
  assert.deepEqual(asked, ["Supprimer ce client ?", "Votre nom ?|Invité"]);
  const cancelled = run('demander "Nom ?" "$nom"', {}, { ask: async () => null });
  await (cancelled.result as { pending?: Promise<unknown> }).pending;
  assert.equal(out("$nom", cancelled), "");
});
test("les douze animations FR/EN sont normalisées pour le moteur", () => {
  const cases: [string, string][] = [
    ["secousse", "shake"], ["shake", "shake"], ["secousse-verticale", "shake-y"],
    ["pulsation", "pulse"], ["pulse", "pulse"], ["fondu", "fade"], ["fondu-entree", "fade-in"], ["fade-in", "fade-in"],
    ["rebond", "bounce"], ["rotation", "spin"], ["rotate", "spin"], ["zoom", "zoom"],
    ["glisser-gauche", "slide-left"], ["slide-left", "slide-left"], ["glisser-droite", "slide-right"], ["slide-right", "slide-right"],
    ["glisser-haut", "slide-up"], ["slide-up", "slide-up"], ["glisser-bas", "slide-down"], ["slide-down", "slide-down"],
  ];
  for (const [word, expected] of cases) {
    const calls: unknown[][] = [];
    const result = run(`animer "brand_logo" "${word}"`, { brand_logo: "logo" }, { animate: (target, kind) => calls.push([target, kind]) });
    assert.equal(result.result.ok, true, `${word}: ${result.result.error ?? ""}`);
    assert.deepEqual(calls, [["brand_logo", expected]], word);
  }
});

test("les commandes d'interface appellent l'hôte avec les bons arguments", async () => {
  const calls: unknown[][] = [];
  const extra: Partial<ScriptHost> = {
    enable: (t, on) => calls.push(["enable", t, on]),
    focus: (t) => calls.push(["focus", t]),
    style: (t, p, v) => calls.push(["style", t, p, v]),
    animate: (t, k) => calls.push(["animate", t, k]),
    clipboard: async (text) => { calls.push(["clipboard", text]); },
    download: (n, c) => calls.push(["download", n, c]),
    print: () => calls.push(["print"]),
    beep: (f, ms) => calls.push(["beep", f, ms]),
    forget: (k) => calls.push(["forget", k]),
    log: (m) => calls.push(["log", m]),
  };
  const r = run([
    'activer "$a"', 'desactiver "$a"', 'focaliser "$a"', 'couleur "$a" "#d32f2f"', 'couleur "$a" "white" fond', 'animer "$a" secousse',
    'copier-presse-papiers "Total : {$a}"', 'telecharger "rapport.csv" "$a"', 'imprimer', 'bip', 'bip 440 100', 'oublier "panier-{$a}"', 'journal "x" "y"',
  ], { $a: "42" }, extra);
  await (r.result as { pending?: Promise<unknown> }).pending;
  assert.equal(r.result.ok, true, r.result.error);
  assert.deepEqual(calls, [
    ["enable", "$a", true], ["enable", "$a", false], ["focus", "$a"], ["style", "$a", "color", "#d32f2f"], ["style", "$a", "background", "white"], ["animate", "$a", "shake"],
    ["clipboard", "Total : 42"], ["download", "rapport.csv", "42"], ["print"], ["beep", 880, 150], ["beep", 440, 100], ["forget", "panier-42"], ["log", "x y"],
  ]);
});
test("sans l'hôte adapté, les commandes d'interface et système échouent proprement", () => {
  for (const script of ['activer "$a"', 'focaliser "$a"', 'couleur "$a" "red"', 'animer "$a" fondu', 'copier-presse-papiers "x"', 'telecharger "a.txt" "x"', "imprimer", "bip", 'oublier "k"']) {
    const r = run(script, { $a: "x" });
    assert.equal(r.result.ok, false, script);
    assert.match(r.result.error ?? "", /non pris(e)? en charge ici/, script);
  }
  assert.equal(run('journal "ok"').result.ok, true); // repli sur la console
});

// ───────────────────────── utilitaires exportés ─────────────────────────
test("utilitaires : nombres, dates et unités", () => {
  assert.equal(parseNumber("1 234,5"), 1234.5); assert.ok(Number.isNaN(parseNumber(""))); assert.ok(Number.isNaN(parseNumber("abc")));
  assert.deepEqual(parseDateParts("29/02/2024"), { y: 2024, m: 2, d: 29, h: 0, mi: 0, s: 0 });
  assert.equal(parseDateParts("2023-02-29"), null); assert.equal(parseDateParts("2024-01-01 25:00"), null);
  assert.equal(formatDateTokens({ y: 2024, m: 3, d: 1, h: 4, mi: 5, s: 6 }, "JJ/MM/AA HH:mm:ss"), "01/03/24 04:05:06");
  assert.equal(convertUnits(32, "f", "c"), 0); assert.equal(convertUnits(1, "t", "kg"), 1000);
  assert.throws(() => convertUnits(1, "m", "kg"), /Conversion impossible/);
});

// ───────────────────────── branchement dans le Studio ─────────────────────────
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
test("le Studio fournit toutes les méthodes d'hôte utilisées par les nouvelles commandes", () => {
  const main = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../src/main.ts"), "utf8");
  const host = main.slice(main.indexOf("function createScriptHost()"), main.indexOf("// Minuteries « toutes les N ms »"));
  for (const method of ["enable", "focus", "style", "animate", "clipboard", "download", "print", "beep", "confirm", "ask", "forget", "log"]) assert.match(host, new RegExp(`\\n    ${method}: `), `createScriptHost() doit définir ${method}`);
  assert.match(main, /askConfirm\(question, "Oui"\)/); // boîtes de dialogue intégrées, jamais window.confirm / window.prompt
  assert.match(main, /applyScriptUiState\(\);\s*\n\s*restoreSignaturePads\(\)/); // l'état activer/couleur survit au rafraîchissement
});

test("la leçon formation/08 documente chacune des 849 commandes avec sa syntaxe exacte", () => {
  const doc = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../formation/08-cent-nouvelles-commandes.md"), "utf8");
  for (const cmd of EXTRA_COMMANDS) assert.ok(doc.includes(`\`${cmd.usage.replaceAll("|", "\\|")}\``), `documentation manquante ou périmée : ${cmd.id} (régénérez avec node scripts/generate-commands-doc.mjs)`);
});


// ── v0.7.283 : commandes métier et exemples ───────────────────
test("les nouvelles commandes métier exécutent leurs calculs", () => {
  assert.equal(out("$r", run('calculer-tva 100 16 "$r"')).toString(), "16");
  assert.equal(out("$r", run('distance-haversine -4.325 15.322 -4.4 15.4 "$r"')) !== undefined, true);
  assert.equal(out("$r", run('stat-mediane "$r" 12 15 17 20 21')), "17");
  assert.equal(out("$r", run('document-compter-mots "Bonjour le monde" "$r"')), "3");
  assert.equal(out("$r", run('stock-apres-mouvement 120 25 10 "$r"')), "135");
  assert.equal(out("$r", run('rendement-hectare 2500 2 "$r"')), "1250");
  assert.equal(out("$r", run('admis-ou-echec 15 10 "$r"')), "admis");
  assert.equal(out("$r", run('valider-json "{\\"ok\\":true}" "$r"')), "true");
});

test("les dix nouveaux projets domaines-metier sont des JSON valides et leurs scripts sont reconnus", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { resolve, dirname } = await import("node:path");
  const dir = resolve(dirname(new URL(import.meta.url).pathname), "../../examples/berkios-code/1.3/domaines-metier");
  const files = readdirSync(dir).filter((f) => f.endsWith(".berkios.json"));
  assert.equal(files.length, 10);
  for (const file of files) {
    const project = JSON.parse(readFileSync(resolve(dir, file), "utf8"));
    assert.equal(project.mode, "standalone", file);
    const button = project.widgets.find((w: any) => w.id === "convert");
    assert.ok(button?.script?.source, `${file}: script du bouton absent`);
    const parsed = parseComponentScript(button.script.source, "click");
    assert.equal(parsed.diagnostics.length, 0, `${file}: ${parsed.diagnostics[0]?.message}`);
  }
});

// ── v0.7.286 : CRUD du classeur (enregistrement-*) ───────────────────
function usersWorkbook() {
  const c = (value: unknown) => ({ value, type: typeof value === "number" ? "n" : "s" });
  const sheet = { name: "Users", range: "A1:B3", cells: { A1: c("Login"), B1: c("Mot de passe"), A2: c("admin"), B2: c("1234"), A3: c("caisse"), B3: c("abc") } };
  const project = { excelWorkbook: { sheets: [sheet], definedNames: [] } };
  const wb = createWorkbookHost(project, {});
  return { sheet, wb, extra: { workbook: (action: string, args: string[]) => wb.workbook(action, args) } as Partial<ScriptHost> };
}

test("bouton Ajouter : vérifie le doublon puis écrit à la ligne suivante (enregistrement-chercher / -ajouter)", () => {
  const { sheet, extra } = usersWorkbook();
  const script = [
    'enregistrement-chercher "Users" "$deja" "Login" "{$login}"',
    'si "$deja" != "" alors message "Doublon : ce login existe déjà."',
    'si "$deja" != "" alors quitter',
    'enregistrement-ajouter "Users" "$ligne" "Login" "{$login}" "Mot de passe" "{$mdp}"',
    'enregistrement-prochaine-ligne "Users" "$suivante"',
    'message "Ajouté ligne {$ligne}, suivante : {$suivante}"',
  ];
  const dup = run(script, { $login: "ADMIN", $mdp: "x" }, extra);
  assert.equal(out("$deja", dup), "2");
  assert.deepEqual(dup.messages.map((m) => m.message), ["Doublon : ce login existe déjà."]);
  assert.equal(sheet.cells.A4, undefined, "rien n'est écrit sur un doublon");
  const ok = run(script, { $login: "marie", $mdp: "m1" }, extra);
  assert.equal(out("$ligne", ok), "4");
  assert.equal(out("$suivante", ok), "5");
  assert.equal(sheet.cells.A4.value, "marie");
  assert.equal(sheet.cells.B4.value, "m1");
  assert.deepEqual(ok.messages.map((m) => m.message), ["Ajouté ligne 4, suivante : 5"]);
});

test("enregistrement-ajouter-unique refuse le doublon, -modifier et -supprimer agissent sur la ligne", () => {
  const { sheet, extra } = usersWorkbook();
  const dup = run('enregistrement-ajouter-unique "Users" "$l" "Login" "caisse" "Mot de passe" "z"', {}, extra);
  assert.match(dup.result.errors?.[0]?.message ?? dup.messages.map((m) => m.message).join(" "), /Doublon : « Login » = « caisse » existe déjà \(ligne 3\)/);
  run('enregistrement-modifier "Users" 3 "Mot de passe" "nouveau"', {}, extra);
  assert.equal(sheet.cells.B3.value, "nouveau");
  run('enregistrement-supprimer "Users" 2', {}, extra);
  assert.equal(sheet.cells.A2.value, "caisse", "la ligne du dessous remonte");
  const count = run('enregistrement-compter "Users" "$n"', {}, extra);
  assert.equal(out("$n", count), "1");
});

test("les commandes enregistrement-* ont leurs alias anglais et sont dans la catégorie Classeur Excel", () => {
  for (const [fr, en] of [["enregistrement-ajouter", "record-add"], ["enregistrement-chercher", "record-find"], ["enregistrement-ajouter-unique", "record-add-unique"], ["enregistrement-modifier", "record-update"], ["enregistrement-supprimer", "record-delete"], ["enregistrement-compter", "record-count"], ["enregistrement-prochaine-ligne", "record-next"]]) {
    assert.equal(resolveScriptCommand(fr), resolveScriptCommand(en));
    assert.equal(EXTRA_COMMANDS.find((c) => c.names.includes(fr))?.category, "Classeur Excel");
  }
});

// ───────────────────────── commandes de fenêtre (v0.7.288) ─────────────────────────
function windowCalls(lines: string | string[]) {
  const calls: { action: string; args: string[] }[] = [];
  const r = run(lines, {}, { uiCommand: (action, args) => { calls.push({ action, args }); } });
  return { calls, r };
}
test("fermer « interface_1 » transmet le nom ; sans argument, ferme l'interface courante", () => {
  assert.deepEqual(windowCalls('fermer "interface_1"').calls, [{ action: "fermer", args: ["interface_1"] }]);
  assert.deepEqual(windowCalls("close").calls, [{ action: "fermer", args: [""] }]);
});
test("redimensionner / geometrie : interface optionnelle, largeur × hauteur, position facultative", () => {
  assert.deepEqual(windowCalls("redimensionner 800 600").calls, [{ action: "redimensionner", args: ["", "800", "600"] }]);
  assert.deepEqual(windowCalls('resize "Accueil" 1024 768').calls, [{ action: "redimensionner", args: ["Accueil", "1024", "768"] }]);
  assert.deepEqual(windowCalls("geometrie 900 500 20 30").calls, [{ action: "geometrie", args: ["", "900", "500", "20", "30"] }]);
  assert.deepEqual(windowCalls('geometrie "Fiche" 640 480').calls, [{ action: "geometrie", args: ["Fiche", "640", "480"] }]);
});
test("redimensionner / geometrie refusent les valeurs invalides", () => {
  assert.equal(windowCalls("redimensionner 100 600").r.result.ok, false);
  assert.equal(windowCalls("redimensionner 800").r.result.ok, false);
  assert.equal(windowCalls("redimensionner 800 abc").r.result.ok, false);
  assert.equal(windowCalls("geometrie 800 600 20").r.result.ok, false);
  assert.equal(windowCalls("redimensionner 800 600").calls.length, 1);
});
test("plein-ecran : activer par défaut, faux, basculer, interface nommée", () => {
  assert.deepEqual(windowCalls("plein-ecran").calls, [{ action: "plein-ecran", args: ["", "vrai"] }]);
  assert.deepEqual(windowCalls("fullscreen faux").calls, [{ action: "plein-ecran", args: ["", "faux"] }]);
  assert.deepEqual(windowCalls('plein-ecran "Jeu" basculer').calls, [{ action: "plein-ecran", args: ["Jeu", "basculer"] }]);
  assert.deepEqual(windowCalls('plein-ecran "Jeu"').calls, [{ action: "plein-ecran", args: ["Jeu", "vrai"] }]);
});
test("defilement : activer par défaut, faux, basculer, sens, interface nommée", () => {
  assert.deepEqual(windowCalls("defilement").calls, [{ action: "defilement", args: ["", "vrai", ""] }]);
  assert.deepEqual(windowCalls("défilement faux").calls, [{ action: "defilement", args: ["", "faux", ""] }]);
  assert.deepEqual(windowCalls("scrolling basculer").calls, [{ action: "defilement", args: ["", "basculer", ""] }]);
  assert.deepEqual(windowCalls("defilement vrai horizontal").calls, [{ action: "defilement", args: ["", "vrai", "horizontal"] }]);
  assert.deepEqual(windowCalls("defilement les-deux").calls, [{ action: "defilement", args: ["", "vrai", "both"] }]);
  assert.deepEqual(windowCalls('defilement "Fiche" faux').calls, [{ action: "defilement", args: ["Fiche", "faux", ""] }]);
  assert.deepEqual(windowCalls('defilement "Fiche" vertical vrai').calls, [{ action: "defilement", args: ["Fiche", "vrai", "vertical"] }]);
  assert.equal(windowCalls('defilement "A" "B"').r.result.ok, false);
});
test("defiler : haut/bas, position, relatif, vers un composant, interface nommée", () => {
  assert.deepEqual(windowCalls("defiler bas").calls, [{ action: "defiler", args: ["", "bas"] }]);
  assert.deepEqual(windowCalls("défiler haut").calls, [{ action: "defiler", args: ["", "haut"] }]);
  assert.deepEqual(windowCalls("scroll-to debut").calls, [{ action: "defiler", args: ["", "debut"] }]);
  assert.deepEqual(windowCalls("defiler position 300").calls, [{ action: "defiler", args: ["", "position", "300"] }]);
  assert.deepEqual(windowCalls("defiler position 300,5 40").calls, [{ action: "defiler", args: ["", "position", "300.5", "40"] }]);
  assert.deepEqual(windowCalls("defiler relatif -120").calls, [{ action: "defiler", args: ["", "relatif", "-120"] }]);
  assert.deepEqual(windowCalls("defiler relatif +200").calls, [{ action: "defiler", args: ["", "relatif", "200"] }]);
  assert.deepEqual(windowCalls('defiler vers "Bouton_envoyer"').calls, [{ action: "defiler", args: ["", "vers", "Bouton_envoyer"] }]);
  assert.deepEqual(windowCalls('defiler "Fiche" fin').calls, [{ action: "defiler", args: ["Fiche", "fin"] }]);
});
test("defiler refuse les syntaxes invalides sans appeler l'hôte", () => {
  for (const bad of ["defiler", "defiler bas 10", "defiler position", "defiler position abc", "defiler position 1 2 3", "defiler vers", "defiler vers a b", 'defiler "Fiche"', "defiler n'importe"]) {
    const w = windowCalls(bad);
    assert.equal(w.r.result.ok, false, bad);
    assert.equal(w.calls.length, 0, bad);
  }
});

// ───────────────────────── Entrées / Sorties (v0.7.292) ─────────────────────────
function ioRun(lines: string | string[], answers: (string | null)[], confirmAnswer = true, initial: Record<string, string> = {}) {
  const asked: string[] = [];
  const r = run(lines, initial, {
    ask: async (q) => { asked.push(q); return answers.shift() ?? null; },
    confirm: async () => confirmAnswer,
  });
  return { ...r, asked };
}
test("entree : saisie typée, redemandée tant qu'invalide, vide si annulée", async () => {
  const a = ioRun('entree-entier "Age ?" "$a"', ["abc", "3,5", " 42 "]);
  await a.result.pending; assert.equal(a.values.get("$a"), "42"); assert.equal(a.asked.length, 3); assert.match(a.asked[1], /entier/);
  const b = ioRun('input "Nom ?" "$n" texte', ["  Awa "]); await b.result.pending; assert.equal(b.values.get("$n"), "Awa");
  const c = ioRun('entree-nombre "Prix ?" "$p"', ["12,5"]); await c.result.pending; assert.equal(c.values.get("$p"), "12.5");
  const d = ioRun('entree-date "Date ?" "$d"', ["pas une date", "2026-3-7"]); await d.result.pending; assert.equal(d.values.get("$d"), "2026-03-07");
  const e = ioRun('entree-entier "Age ?" "$a"', [null]); await e.result.pending; assert.equal(e.values.get("$a"), "");
});
test("entree-oui-non et entree-choix", async () => {
  const a = ioRun('entree-oui-non "OK ?" "$r"', [], false); await a.result.pending; assert.equal(a.values.get("$r"), "false");
  const b = ioRun('entree-choix "Couleur" "$c" "Rouge|Vert"', ["bleu", "vert"]); await b.result.pending; assert.equal(b.values.get("$c"), "Vert");
});
test("sortie, sortie-erreur, sortie-ajouter, sortie-effacer, sortie-formater", async () => {
  const a = ioRun(['sortie "Bonjour"', 'sortie-erreur "Oups"', 'sortie-succes "Fait"'], []); await a.result.pending;
  assert.deepEqual(a.messages, [{ message: "Bonjour", kind: "info" }, { message: "Oups", kind: "error" }, { message: "Fait", kind: "success" }]);
  const b = ioRun(['sortie-ajouter "$log" "un"', 'sortie-ajouter "$log" "deux"'], []); await b.result.pending; assert.equal(b.values.get("$log"), "un\ndeux");
  const c = ioRun(['sortie-effacer "$log"'], [], true, { $log: "x" }); await c.result.pending; assert.equal(c.values.get("$log"), "");
  const d = ioRun('sortie-formater "%1 a %2 ans (100%%)" "$t" "Awa" 30', []); await d.result.pending; assert.equal(d.values.get("$t"), "Awa a 30 ans (100%)");
});
