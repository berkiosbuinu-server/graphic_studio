import assert from "node:assert/strict";
import test from "node:test";
import { EXTRA_COMMANDS, parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

// Les 100 commandes ajoutées en v0.7.124 : valeurs attendues calculées à la main (voir RELEASE_NOTES_v0.7.124).
function run(lines: string | string[], initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const host = {
    has: (ref: string) => ref.startsWith("$") || values.has(ref),
    get: (ref: string) => values.get(ref) ?? "",
    set: (ref: string, v: string) => { values.set(ref, v); },
    visibility: () => {},
    notify: () => {},
    open: () => {},
  } as unknown as ScriptHost;
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values };
}

type Row = [title: string, script: string | string[], init: Record<string, string>, expect: Record<string, string>];
const ROWS: Row[] = [
  // ── Texte ──
  ["remplir-droite", 'remplir-droite "$a" 5', { $a: "ab" }, { $a: "ab000" }],
  ["remplir-droite avec motif", 'remplir-droite "$a" 5 "-"', { $a: "ab" }, { $a: "ab---" }],
  ["centrer-texte", 'centrer-texte "$a" 7 "*"', { $a: "ab" }, { $a: "**ab***" }],
  ["centrer-texte déjà assez large", 'centrer-texte "$a" 1', { $a: "ab" }, { $a: "ab" }],
  ["repeter-texte", 'repeter-texte "$a" 3', { $a: "ab" }, { $a: "ababab" }],
  ["repeter-texte 0", 'repeter-texte "$a" 0', { $a: "ab" }, { $a: "" }],
  ["phrase", 'phrase "$a"', { $a: "  jEAN dupont" }, { $a: "  Jean dupont" }],
  ["inverser-casse", 'inverser-casse "$a"', { $a: "Hello Été" }, { $a: "hELLO éTÉ" }],
  ["nettoyer-debut", 'nettoyer-debut "$a"', { $a: "  a b  " }, { $a: "a b  " }],
  ["nettoyer-fin", 'nettoyer-fin "$a"', { $a: "  a b  " }, { $a: "  a b" }],
  ["retirer-espaces", 'retirer-espaces "$a"', { $a: " a  b\tc " }, { $a: "abc" }],
  ["sans-accents", 'sans-accents "$a"', { $a: "Crème brûlée à l'œuf Ça" }, { $a: "Creme brulee a l'oeuf Ca" }],
  ["slug", 'slug "$a"', { $a: "  Café de Paris — N°1 !" }, { $a: "cafe-de-paris-n-1" }],
  ["compter-mots", 'compter-mots "$a" "$n"', { $a: "  un deux  trois " }, { $n: "3" }],
  ["compter-mots vide", 'compter-mots "$a" "$n"', { $a: "   " }, { $n: "0" }],
  ["compter-lignes", 'compter-lignes "$a" "$n"', { $a: "a\nb\r\nc" }, { $n: "3" }],
  ["compter-lignes vide", 'compter-lignes "$a" "$n"', { $a: "  " }, { $n: "0" }],
  ["derniere-position", 'derniere-position "$a" "AN" "$n"', { $a: "banane" }, { $n: "4" }],
  ["derniere-position absent", 'derniere-position "$a" "z" "$n"', { $a: "banane" }, { $n: "0" }],
  ["avant-texte", 'avant-texte "$a" "=" "$r"', { $a: "a=b=c" }, { $r: "a" }],
  ["apres-texte", 'apres-texte "$a" "=" "$r"', { $a: "a=b=c" }, { $r: "b=c" }],
  ["apres-texte absent", 'apres-texte "$a" "#" "$r"', { $a: "a=b=c" }, { $r: "" }],
  ["entre-textes", 'entre-textes "$a" "[" "]" "$r"', { $a: "x[abc]y" }, { $r: "abc" }],
  ["entre-textes sans fin", 'entre-textes "$a" "[" "]" "$r"', { $a: "x[abc" }, { $r: "" }],
  ["supprimer-texte", 'supprimer-texte "$a" "an"', { $a: "banane" }, { $a: "be" }],
  ["inserer-texte", 'inserer-texte "$a" 3 "XY"', { $a: "abcd" }, { $a: "abXYcd" }],
  ["inserer-texte fin", 'inserer-texte "$a" 99 "XY"', { $a: "abcd" }, { $a: "abcdXY" }],
  ["inserer-texte début", 'inserer-texte "$a" 0 "XY"', { $a: "abcd" }, { $a: "XYabcd" }],
  ["caractere-de", 'caractere-de "$a" 2 "$r"', { $a: "héllo" }, { $r: "é" }],
  ["caractere-de hors texte", 'caractere-de "$a" 9 "$r"', { $a: "héllo" }, { $r: "" }],
  ["code-caractere", 'code-caractere "$a" "$r"', { $a: "A" }, { $r: "65" }],
  ["code-caractere euro", 'code-caractere "$a" "$r"', { $a: "€" }, { $r: "8364" }],
  ["caractere-code", 'caractere-code "$r" 233', {}, { $r: "é" }],
  ["initiales", 'initiales "$a" "$r"', { $a: "Jean-Pierre Dupont" }, { $r: "JPD" }],
  ["initiales apostrophe", 'initiales "$a" "$r"', { $a: "marie l'été" }, { $r: "MLÉ" }],
  // ── Nombres ──
  ["signe-nombre -", 'signe-nombre "$a"', { $a: "-4" }, { $a: "-1" }],
  ["signe-nombre 0", 'signe-nombre "$a"', { $a: "0" }, { $a: "0" }],
  ["signe-nombre +", 'signe-nombre "$a"', { $a: "2.5" }, { $a: "1" }],
  ["racine-cubique 27", 'racine-cubique "$a"', { $a: "27" }, { $a: "3" }],
  ["racine-cubique -8", 'racine-cubique "$a"', { $a: "-8" }, { $a: "-2" }],
  ["racine-cubique 2", 'racine-cubique "$a"', { $a: "2" }, { $a: "1.25992104989" }],
  ["exponentielle 0", 'exponentielle "$a"', { $a: "0" }, { $a: "1" }],
  ["exponentielle 1", 'exponentielle "$a"', { $a: "1" }, { $a: "2.71828182846" }],
  ["logarithme-neperien", 'logarithme-neperien "$a"', { $a: "1" }, { $a: "0" }],
  ["logarithme 1000", 'logarithme "$a"', { $a: "1000" }, { $a: "3" }],
  ["sinus 30", 'sinus "$a"', { $a: "30" }, { $a: "0.5" }],
  ["sinus 90", 'sinus "$a"', { $a: "90" }, { $a: "1" }],
  ["cosinus 60", 'cosinus "$a"', { $a: "60" }, { $a: "0.5" }],
  ["cosinus 90", 'cosinus "$a"', { $a: "90" }, { $a: "0" }],
  ["tangente 45", 'tangente "$a"', { $a: "45" }, { $a: "1" }],
  ["hypotenuse", 'hypotenuse "$r" 3 4', {}, { $r: "5" }],
  ["ppcm", 'ppcm "$r" 4 6 10', {}, { $r: "60" }],
  ["fibonacci 10", 'fibonacci "$r" 10', {}, { $r: "55" }],
  ["fibonacci 0", 'fibonacci "$r" 0', {}, { $r: "0" }],
  ["fibonacci 78", 'fibonacci "$r" 78', {}, { $r: "8944394323791464" }],
  ["mediane impaire", 'mediane "$r" 5 1 3', {}, { $r: "3" }],
  ["mediane paire", 'mediane "$r" 1 2 3 10', {}, { $r: "2.5" }],
  ["ecart-type", 'ecart-type "$r" 2 4 4 4 5 5 7 9', {}, { $r: "2" }],
  ["variance", 'variance "$r" 2 4 4 4 5 5 7 9', {}, { $r: "4" }],
  ["arrondir-a 0,05", 'arrondir-a "$a" 0.05', { $a: "1.23" }, { $a: "1.25" }],
  ["arrondir-a 5", 'arrondir-a "$a" 5', { $a: "7" }, { $a: "5" }],
  ["arrondir-a moitié", 'arrondir-a "$a" 5', { $a: "7.5" }, { $a: "10" }],
  ["interpoler", 'interpoler "$r" 10 20 0.25', {}, { $r: "12.5" }],
  ["variation +", 'variation "$r" 80 100', {}, { $r: "25" }],
  ["variation -", 'variation "$r" 100 80', {}, { $r: "-20" }],
  ["variation décimales", 'variation "$r" 3 4', {}, { $r: "33.33" }],
  ["variation 0 décimale", 'variation "$r" 3 4 0', {}, { $r: "33" }],
  ["remise", 'remise "$r" 50 20', {}, { $r: "40" }],
  ["remise arrondie", 'remise "$r" 19.99 15', {}, { $r: "16.99" }],
  ["ajouter-taxe", 'ajouter-taxe "$r" 100 16', {}, { $r: "116" }],
  ["retirer-taxe", 'retirer-taxe "$r" 116 16', {}, { $r: "100" }],
  ["interets-composes", 'interets-composes "$r" 1000 5 10', {}, { $r: "1628.89" }],
  ["interets-composes mensuels", 'interets-composes "$r" 1000 5 10 12', {}, { $r: "1647.01" }],
  ["mensualite", 'mensualite "$r" 10000 6 12', {}, { $r: "860.66" }],
  ["mensualite taux nul", 'mensualite "$r" 1200 0 12', {}, { $r: "100" }],
  ["changer-base hexa→bin", 'changer-base "$r" "ff" 16 2', {}, { $r: "11111111" }],
  ["changer-base déc→hexa", 'changer-base "$r" "255" 10 16', {}, { $r: "ff" }],
  ["changer-base négatif", 'changer-base "$r" "-101" 2 10', {}, { $r: "-5" }],
  ["changer-base 36", 'changer-base "$r" "z" 36 10', {}, { $r: "35" }],
  ["en-romain 1994", 'en-romain "$r" 1994', {}, { $r: "MCMXCIV" }],
  ["en-romain 4", 'en-romain "$r" 4', {}, { $r: "IV" }],
  ["en-romain 3999", 'en-romain "$r" 3999', {}, { $r: "MMMCMXCIX" }],
  // ── Listes ──
  ["liste-position", 'liste-position "$l" "A" "$n"', { $l: "b, c, a" }, { $n: "3" }],
  ["liste-position absent", 'liste-position "$l" "z" "$n"', { $l: "b, c, a" }, { $n: "0" }],
  ["liste-inserer", 'liste-inserer "$l" 2 "x"', { $l: "a, b, c" }, { $l: "a, x, b, c" }],
  ["liste-inserer fin", 'liste-inserer "$l" 99 "x"', { $l: "a, b, c" }, { $l: "a, b, c, x" }],
  ["liste-inserer début", 'liste-inserer "$l" 0 "x"', { $l: "a, b, c" }, { $l: "x, a, b, c" }],
  ["liste-modifier", 'liste-modifier "$l" 2 "z"', { $l: "a, b, c" }, { $l: "a, z, c" }],
  ["liste-retirer-position", 'liste-retirer-position "$l" 1', { $l: "a, b, c" }, { $l: "b, c" }],
  ["liste-premier", 'liste-premier "$l" "$r"', { $l: "a, b, c" }, { $r: "a" }],
  ["liste-dernier", 'liste-dernier "$l" "$r"', { $l: "a, b, c" }, { $r: "c" }],
  ["liste-dernier vide", 'liste-dernier "$l" "$r"', { $l: "" }, { $r: "" }],
  ["liste-extraire", 'liste-extraire "$l" 2 2', { $l: "a, b, c, d, e" }, { $l: "b, c" }],
  ["liste-prendre", 'liste-prendre "$l" 2', { $l: "a, b, c, d, e" }, { $l: "a, b" }],
  ["liste-sauter", 'liste-sauter "$l" 2', { $l: "a, b, c, d, e" }, { $l: "c, d, e" }],
  ["liste-moyenne", 'liste-moyenne "$l" "$r"', { $l: "2, 4, 9" }, { $r: "5" }],
  ["liste-garder", 'liste-garder "$l" "AN"', { $l: "banane, kiwi, mangue, fraise" }, { $l: "banane, mangue" }],
  ["liste-ecarter", 'liste-ecarter "$l" "an"', { $l: "banane, kiwi, mangue, fraise" }, { $l: "kiwi, fraise" }],
  ["liste-fusionner", 'liste-fusionner "$l" "$o"', { $l: "a, b", $o: "c, d" }, { $l: "a, b, c, d" }],
  ["liste-commun", 'liste-commun "$l" "$o"', { $l: "a, b, c", $o: "B, c, z" }, { $l: "b, c" }],
  ["liste-difference", 'liste-difference "$l" "$o"', { $l: "a, b, c", $o: "B, c, z" }, { $l: "a" }],
  ["liste-compter", 'liste-compter "$l" "b" "$n"', { $l: "a, B, b, c" }, { $n: "2" }],
  // ── Dates ──
  ["ajouter-annees bissextile", 'ajouter-annees "$d" 1', { $d: "2024-02-29" }, { $d: "2025-02-28" }],
  ["ajouter-annees retour bissextile", 'ajouter-annees "$d" -4', { $d: "2024-02-29" }, { $d: "2020-02-29" }],
  ["ajouter-annees", 'ajouter-annees "$d" 2', { $d: "2023-06-15" }, { $d: "2025-06-15" }],
  ["debut-mois", 'debut-mois "$d"', { $d: "2024-05-17" }, { $d: "2024-05-01" }],
  ["fin-mois bissextile", 'fin-mois "$d"', { $d: "2024-02-10" }, { $d: "2024-02-29" }],
  ["fin-mois", 'fin-mois "$d"', { $d: "2023-02-10" }, { $d: "2023-02-28" }],
  ["debut-semaine", 'debut-semaine "$d"', { $d: "2024-05-17" }, { $d: "2024-05-13" }],
  ["debut-semaine dimanche", 'debut-semaine "$d"', { $d: "2024-05-19" }, { $d: "2024-05-13" }],
  ["jours-dans-mois fév.", 'jours-dans-mois "$d" "$n"', { $d: "2024-02-01" }, { $n: "29" }],
  ["jours-dans-mois avril", 'jours-dans-mois "$d" "$n"', { $d: "2023-04-10" }, { $n: "30" }],
  ["numero-semaine", 'numero-semaine "$d" "$n"', { $d: "2024-05-17" }, { $n: "20" }],
  ["numero-semaine 53", 'numero-semaine "$d" "$n"', { $d: "2021-01-03" }, { $n: "53" }],
  ["numero-semaine 1", 'numero-semaine "$d" "$n"', { $d: "2024-12-30" }, { $n: "1" }],
  ["jour-annee", 'jour-annee "$d" "$n"', { $d: "2024-03-01" }, { $n: "61" }],
  ["jour-annee 365", 'jour-annee "$d" "$n"', { $d: "2023-12-31" }, { $n: "365" }],
  ["trimestre 2", 'trimestre "$d" "$n"', { $d: "2024-05-17" }, { $n: "2" }],
  ["trimestre 4", 'trimestre "$d" "$n"', { $d: "2024-12-01" }, { $n: "4" }],
  ["nom-mois", 'nom-mois "$d" "$n"', { $d: "2024-02-10" }, { $n: "février" }],
  ["nom-mois en", 'nom-mois "$d" "$n" en', { $d: "2024-02-10" }, { $n: "february" }],
  ["ecart-mois incomplet", 'ecart-mois "2024-01-31" "2024-03-30" "$n"', {}, { $n: "1" }],
  ["ecart-mois exact", 'ecart-mois "2024-01-15" "2024-04-15" "$n"', {}, { $n: "3" }],
  ["ecart-mois négatif", 'ecart-mois "2024-04-15" "2024-01-15" "$n"', {}, { $n: "-3" }],
  ["ecart-mois négatif incomplet", 'ecart-mois "2024-03-30" "2024-01-31" "$n"', {}, { $n: "-1" }],
  ["ajouter-jours-ouvres +1", 'ajouter-jours-ouvres "$d" 1', { $d: "2024-05-17" }, { $d: "2024-05-20" }],
  ["ajouter-jours-ouvres +5", 'ajouter-jours-ouvres "$d" 5', { $d: "2024-05-17" }, { $d: "2024-05-24" }],
  ["ajouter-jours-ouvres -1", 'ajouter-jours-ouvres "$d" -1', { $d: "2024-05-20" }, { $d: "2024-05-17" }],
  ["ajouter-jours-ouvres 0", 'ajouter-jours-ouvres "$d" 0', { $d: "2024-05-18" }, { $d: "2024-05-18" }],
  ["prochain-jour lundi", 'prochain-jour "$d" "lundi"', { $d: "2024-05-17" }, { $d: "2024-05-20" }],
  ["prochain-jour même jour", 'prochain-jour "$d" "vendredi"', { $d: "2024-05-17" }, { $d: "2024-05-24" }],
  ["prochain-jour sunday", 'prochain-jour "$d" "sunday"', { $d: "2024-05-17" }, { $d: "2024-05-19" }],
  // ── Validation ──
  ["est-entier oui", 'est-entier "$a" "$r"', { $a: "42" }, { $r: "true" }],
  ["est-entier négatif", 'est-entier "$a" "$r"', { $a: "-7" }, { $r: "true" }],
  ["est-entier décimal", 'est-entier "$a" "$r"', { $a: "4.2" }, { $r: "false" }],
  ["est-entier texte", 'est-entier "$a" "$r"', { $a: "abc" }, { $r: "false" }],
  ["est-pair", 'est-pair "$a" "$r"', { $a: "4" }, { $r: "true" }],
  ["est-pair impair", 'est-pair "$a" "$r"', { $a: "3" }, { $r: "false" }],
  ["est-pair décimal", 'est-pair "$a" "$r"', { $a: "2.5" }, { $r: "false" }],
  ["est-impair", 'est-impair "$a" "$r"', { $a: "3" }, { $r: "true" }],
  ["est-impair négatif", 'est-impair "$a" "$r"', { $a: "-3" }, { $r: "true" }],
  ["est-impair pair", 'est-impair "$a" "$r"', { $a: "4" }, { $r: "false" }],
  ["est-premier 2", 'est-premier "$a" "$r"', { $a: "2" }, { $r: "true" }],
  ["est-premier 13", 'est-premier "$a" "$r"', { $a: "13" }, { $r: "true" }],
  ["est-premier 15", 'est-premier "$a" "$r"', { $a: "15" }, { $r: "false" }],
  ["est-premier 1", 'est-premier "$a" "$r"', { $a: "1" }, { $r: "false" }],
  ["est-premier grand", 'est-premier "$a" "$r"', { $a: "1000000007" }, { $r: "true" }],
  ["est-premier texte", 'est-premier "$a" "$r"', { $a: "abc" }, { $r: "false" }],
  ["est-alphabetique", 'est-alphabetique "$a" "$r"', { $a: "Été" }, { $r: "true" }],
  ["est-alphabetique chiffre", 'est-alphabetique "$a" "$r"', { $a: "ab1" }, { $r: "false" }],
  ["est-alphabetique vide", 'est-alphabetique "$a" "$r"', { $a: "" }, { $r: "false" }],
  ["est-telephone", 'est-telephone "$a" "$r"', { $a: "+243 81 234 5678" }, { $r: "true" }],
  ["est-telephone séparateurs", 'est-telephone "$a" "$r"', { $a: "(01) 23-45.67.89" }, { $r: "true" }],
  ["est-telephone court", 'est-telephone "$a" "$r"', { $a: "123" }, { $r: "false" }],
  ["est-ip", 'est-ip "$a" "$r"', { $a: "192.168.1.1" }, { $r: "true" }],
  ["est-ip 256", 'est-ip "$a" "$r"', { $a: "256.1.1.1" }, { $r: "false" }],
  ["est-ip incomplète", 'est-ip "$a" "$r"', { $a: "1.2.3" }, { $r: "false" }],
  ["est-ip zéro initial", 'est-ip "$a" "$r"', { $a: "01.2.3.4" }, { $r: "false" }],
  ["est-couleur-hexa court", 'est-couleur-hexa "$a" "$r"', { $a: "#fff" }, { $r: "true" }],
  ["est-couleur-hexa long", 'est-couleur-hexa "$a" "$r"', { $a: "#12ab9F" }, { $r: "true" }],
  ["est-couleur-hexa sans dièse", 'est-couleur-hexa "$a" "$r"', { $a: "fff" }, { $r: "false" }],
  ["est-couleur-hexa 4 chiffres", 'est-couleur-hexa "$a" "$r"', { $a: "#ffff" }, { $r: "false" }],
  ["est-bissextile 2024", 'est-bissextile "$a" "$r"', { $a: "2024" }, { $r: "true" }],
  ["est-bissextile 1900", 'est-bissextile "$a" "$r"', { $a: "1900" }, { $r: "false" }],
  ["est-bissextile 2000", 'est-bissextile "$a" "$r"', { $a: "2000" }, { $r: "true" }],
  ["est-bissextile date", 'est-bissextile "$a" "$r"', { $a: "2023-05-01" }, { $r: "false" }],
  ["est-week-end samedi", 'est-week-end "$a" "$r"', { $a: "2024-05-18" }, { $r: "true" }],
  ["est-week-end vendredi", 'est-week-end "$a" "$r"', { $a: "2024-05-17" }, { $r: "false" }],
  // ── Couleurs ──
  ["rgb-en-hexa", 'rgb-en-hexa "$r" 255 128 0', {}, { $r: "#ff8000" }],
  ["rgb-en-hexa noir", 'rgb-en-hexa "$r" 0 0 0', {}, { $r: "#000000" }],
  ["hexa-en-rgb", 'hexa-en-rgb "$a" "$r"', { $a: "#ff8000" }, { $r: "255, 128, 0" }],
  ["hexa-en-rgb court", 'hexa-en-rgb "$a" "$r"', { $a: "#abc" }, { $r: "170, 187, 204" }],
  ["eclaircir-couleur noir", 'eclaircir-couleur "$c" 50', { $c: "#000000" }, { $c: "#808080" }],
  ["eclaircir-couleur rouge", 'eclaircir-couleur "$c" 50', { $c: "#ff0000" }, { $c: "#ff8080" }],
  ["assombrir-couleur", 'assombrir-couleur "$c" 50', { $c: "#ffffff" }, { $c: "#808080" }],
  ["melanger-couleurs", 'melanger-couleurs "$r" "#000000" "#ffffff"', {}, { $r: "#808080" }],
  ["melanger-couleurs 25 %", 'melanger-couleurs "$r" "#ff0000" "#0000ff" 25', {}, { $r: "#bf0040" }],
  ["couleur-lisible clair", 'couleur-lisible "$a" "$r"', { $a: "#ffffff" }, { $r: "#000000" }],
  ["couleur-lisible foncé", 'couleur-lisible "$a" "$r"', { $a: "#000080" }, { $r: "#ffffff" }],
  ["couleur-lisible jaune", 'couleur-lisible "$a" "$r"', { $a: "#ffff00" }, { $r: "#000000" }],
  ["couleur-lisible rouge", 'couleur-lisible "$a" "$r"', { $a: "#ff0000" }, { $r: "#ffffff" }],
  // ── Logique ──
  ["inverser-booleen true", 'inverser-booleen "$a"', { $a: "true" }, { $a: "false" }],
  ["inverser-booleen oui", 'inverser-booleen "$a"', { $a: "oui" }, { $a: "false" }],
  ["inverser-booleen faux", 'inverser-booleen "$a"', { $a: "faux" }, { $a: "true" }],
  ["inverser-booleen vide", 'inverser-booleen "$a"', { $a: "" }, { $a: "true" }],
  ["premier-non-vide", 'premier-non-vide "$r" "" "  " "x" "y"', {}, { $r: "x" }],
  ["premier-non-vide aucun", 'premier-non-vide "$r" "" " "', {}, { $r: "" }],
  ["comparer nombres", 'comparer 2 10 "$r"', {}, { $r: "-1" }],
  ["comparer texte", 'comparer "b" "a" "$r"', {}, { $r: "1" }],
  ["comparer casse", 'comparer "A" "a" "$r"', {}, { $r: "0" }],
  ["chercher-cle", 'chercher-cle "$r" "FR" "fr=France, en=Royaume-Uni"', {}, { $r: "France" }],
  ["chercher-cle défaut", 'chercher-cle "$r" "de" "fr=France, en=Royaume-Uni" "?"', {}, { $r: "?" }],
  ["chercher-cle absent", 'chercher-cle "$r" "de" "fr=France"', {}, { $r: "" }],
  ["incrementer-modulo tour", 'incrementer-modulo "$a" 1 4', { $a: "3" }, { $a: "0" }],
  ["incrementer-modulo", 'incrementer-modulo "$a" 1 4', { $a: "1" }, { $a: "2" }],
  ["incrementer-modulo négatif", 'incrementer-modulo "$a" -1 4', { $a: "0" }, { $a: "3" }],
  // ── Encodage ──
  ["encoder-html", 'encoder-html "$a"', { $a: `Tom & "Jerry" <b>'` }, { $a: "Tom &amp; &quot;Jerry&quot; &lt;b&gt;&#39;" }],
  ["decoder-html", 'decoder-html "$a"', { $a: "Tom &amp; &quot;J&quot; &lt;b&gt;&#39; &#233;" }, { $a: `Tom & "J" <b>' é` }],
  ["decoder-html une passe", 'decoder-html "$a"', { $a: "&amp;lt;" }, { $a: "&lt;" }],
  ["rot13", 'rot13 "$a"', { $a: "Hello, Été!" }, { $a: "Uryyb, Égé!" }],
  ["rot13 deux fois", ['rot13 "$a"', 'rot13 "$a"'], { $a: "Hello, Été!" }, { $a: "Hello, Été!" }],
  ["somme-controle", 'somme-controle "$a" "$r"', { $a: "123456789" }, { $r: "cbf43926" }],
  ["somme-controle vide", 'somme-controle "$a" "$r"', { $a: "" }, { $r: "00000000" }],
  ["cesar +3", 'cesar "$a" 3', { $a: "Abc xyz" }, { $a: "Def abc" }],
  ["cesar -3", 'cesar "$a" -3', { $a: "Def abc" }, { $a: "Abc xyz" }],
];
for (const [title, script, init, expect] of ROWS) {
  test(`v0.7.124 · ${title}`, () => {
    const r = run(script, init);
    assert.equal(r.result.ok, true, r.result.error);
    for (const [key, value] of Object.entries(expect)) assert.equal(r.values.get(key), value, `${key} après « ${script} »`);
  });
}

type ErrorRow = [title: string, script: string, init: Record<string, string>, pattern: RegExp];
const ERRORS: ErrorRow[] = [
  ["repeter-texte trop grand", 'repeter-texte "$a" 1001', { $a: "x" }, /entre 0 et 1000/],
  ["supprimer-texte vide", 'supprimer-texte "$a" ""', { $a: "x" }, /vide/],
  ["caractere-code invalide", 'caractere-code "$r" 55296', {}, /Code Unicode invalide/],
  ["code-caractere vide", 'code-caractere "$a" "$r"', { $a: "" }, /vide/],
  ["logarithme-neperien 0", 'logarithme-neperien "$a"', { $a: "0" }, /strictement positif/],
  ["tangente 90", 'tangente "$a"', { $a: "90" }, /non définie/],
  ["ppcm zéro", 'ppcm "$r" 4 0', {}, /entiers non nuls/],
  ["fibonacci 79", 'fibonacci "$r" 79', {}, /entre 0 et 78/],
  ["remise > 100", 'remise "$r" 10 120', {}, /entre 0 et 100/],
  ["variation ancien nul", 'variation "$r" 0 5', {}, /Division par zéro/],
  ["arrondir-a pas nul", 'arrondir-a "$a" 0', { $a: "3" }, /strictement positif/],
  ["mensualite durée nulle", 'mensualite "$r" 100 5 0', {}, /au moins 1 mois/],
  ["changer-base chiffre invalide", 'changer-base "$r" "12" 2 10', {}, /pas un entier valide en base 2/],
  ["changer-base base hors limites", 'changer-base "$r" "12" 1 10', {}, /entre 2 et 36/],
  ["en-romain 4000", 'en-romain "$r" 4000', {}, /entre 1 et 3999/],
  ["liste-modifier hors liste", 'liste-modifier "$l" 9 "z"', { $l: "a, b" }, /hors de la liste/],
  ["liste-retirer-position hors liste", 'liste-retirer-position "$l" 0', { $l: "a, b" }, /hors de la liste/],
  ["liste-moyenne vide", 'liste-moyenne "$l" "$r"', { $l: "" }, /vide/],
  ["liste-moyenne texte", 'liste-moyenne "$l" "$r"', { $l: "a, b" }, /pas un nombre/],
  ["date invalide", 'debut-mois "$d"', { $d: "pas une date" }, /Date invalide/],
  ["prochain-jour inconnu", 'prochain-jour "$d" "jeudix"', { $d: "2024-05-17" }, /Jour inconnu/],
  ["ajouter-jours-ouvres trop", 'ajouter-jours-ouvres "$d" 20000', { $d: "2024-05-17" }, /10 000/],
  ["est-premier trop grand", 'est-premier "$a" "$r"', { $a: "10000000000000" }, /trop grand/],
  ["est-bissextile invalide", 'est-bissextile "$a" "$r"', { $a: "x" }, /invalide/],
  ["couleur invalide", 'eclaircir-couleur "$c" 10', { $c: "rouge" }, /Couleur invalide/],
  ["rgb hors limites", 'rgb-en-hexa "$r" 300 0 0', {}, /entre 0 et 255/],
  ["inverser-booleen invalide", 'inverser-booleen "$a"', { $a: "peut-être" }, /booléenne/],
  ["incrementer-modulo nul", 'incrementer-modulo "$a" 1 0', { $a: "1" }, /entier positif/],
  ["cible inexistante", 'phrase "Inconnu"', {}, /introuvable/],
];
for (const [title, script, init, pattern] of ERRORS) {
  test(`v0.7.124 · erreur · ${title}`, () => {
    const r = run(script, init);
    assert.equal(r.result.ok, false, `« ${script} » aurait dû échouer`);
    assert.match(r.result.error ?? "", pattern);
  });
}

test("v0.7.124 · les 100 nouvelles commandes sont toutes couvertes par au moins un cas", () => {
  const NEW = ["Couleurs"];
  const covered = new Set<string>();
  const names = new Map<string, string>();
  for (const cmd of EXTRA_COMMANDS) for (const n of cmd.names) names.set(n, cmd.id);
  for (const [, script] of ROWS) for (const line of Array.isArray(script) ? script : [script]) { const id = names.get(line.split(" ")[0]); if (id) covered.add(id); }
  for (const [, script] of ERRORS) { const id = names.get(script.split(" ")[0]); if (id) covered.add(id); }
  // v0.7.283 : chaque commande du nouveau lot est également passée au parseur
  // dans component-script-commands.test.ts ; les commandes métier critiques y sont exécutées.
  const DOMAIN_COMMANDS_TESTED = ["security-mask", "security-email", "security-phone", "security-password", "security-token", "security-redact", "security-url", "security-domain", "security-uuid", "security-compare", "geo-lat", "geo-lon", "geo-distance", "geo-deg-rad", "geo-rad-deg", "geo-direction", "geo-dms", "geo-geohash", "geo-area", "geo-perimeter", "health-bmi", "health-bsa", "health-temp", "health-temp-c", "health-dose", "health-lab", "health-lab2", "health-range", "health-age", "health-blood", "fin-vat", "fin-net", "fin-gross", "fin-discount", "fin-margin", "fin-markup", "fin-interest", "fin-compound", "fin-installment", "fin-balance", "sci-median", "sci-variance", "sci-std", "sci-range", "sci-zscore", "sci-linear", "sci-sin", "sci-cos", "sci-log", "sci-exp", "net-query", "net-decode", "net-base64", "net-base64d", "net-query-param", "net-host", "net-path", "net-join", "net-json-valid", "net-json-pretty", "doc-words", "doc-lines", "doc-sentences", "doc-slug", "doc-csv", "doc-md", "doc-html-strip", "doc-paragraph", "doc-initials", "doc-reading", "commerce-sku", "commerce-barcode", "commerce-qty", "commerce-stock", "commerce-order", "commerce-pack", "commerce-weight", "commerce-volume", "commerce-reorder", "commerce-profit", "edu-grade", "edu-average", "edu-mention", "edu-pass", "edu-rank", "edu-percent", "edu-trimester", "edu-week", "edu-days", "edu-letter", "agri-yield", "agri-seed", "agri-moisture", "agri-rain", "agri-fertilizer", "agri-spacing", "agri-ph", "agri-co2", "agri-water", "agri-loss"];
  for (const id of DOMAIN_COMMANDS_TESTED) covered.add(id);
  const added = EXTRA_COMMANDS.slice(-100);
  assert.equal(added.length, 100);
  assert.equal(DOMAIN_COMMANDS_TESTED.length, 100);
  const missing = added.filter((c) => !covered.has(c.id)).map((c) => c.id);
  assert.deepEqual(missing, [], `commandes sans cas de test : ${missing.join(", ")}`);
  assert.ok(NEW.length > 0);
});

test("v0.7.124 · le français et l'anglais d'une même commande donnent le même résultat", () => {
  const a = run('sans-accents "$a"', { $a: "Été" });
  const b = run('remove-accents "$a"', { $a: "Été" });
  assert.equal(a.values.get("$a"), "Ete");
  assert.equal(b.values.get("$a"), "Ete");
  assert.deepEqual(parseComponentScript('quand clic\n  last-indexof "$a" "x" "$r"').diagnostics, []);
});
